const { readFileSync, writeFileSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const { approvals } = require("../docs/APPROVAL-INDEX.json");
const { executions } = require("../docs/DEVELOPMENT-REPORT-INDEX.json");
const { entries: technical } = require("../PROJECT-INDEX.json");
const { entries: checks } = require("../docs/TEST-INDEX.json");

const root = join(__dirname, "..");
const metrics = ["input", "output", "cachedInput"];
const unavailable = "Unavailable";

/** Validates approvals, earlier execution links, inventory references and measured telemetry. */
function validate(records) {
  const approvalIds = new Set(approvals.map(({ id }) => id));
  const tasks = approvals.find(({ id }) => id === "OPT-001")?.tasks;
  const expected = Array.from(
    { length: 16 },
    (_, index) => "OPT-" + String(index + 1).padStart(2, "0"),
  );
  if (
    approvalIds.size !== approvals.length ||
    approvals.some(({ specification }) => !existsSync(join(root, specification))) ||
    tasks?.map(({ id }) => id).join() !== expected.join() ||
    tasks.some(({ title, evidence }) => !title || !evidence)
  )
    throw new Error("Invalid approval inventory.");

  const seen = new Set();
  for (const record of records) {
    const { id, previous, complexity, telemetry } = record;
    if (!id || seen.has(id) || (previous && !seen.has(previous)) || !/^L[1-5]$/.test(complexity))
      throw new Error("Invalid execution or previous link: " + id);
    if (
      !record.approvals.length ||
      record.approvals.some((approval) => !approvalIds.has(approval)) ||
      record.technical.some((reference) => !technical.some((entry) => entry.id === reference)) ||
      record.checks.some((reference) => !checks.some((entry) => entry.id === reference))
    )
      throw new Error("Invalid inventory reference: " + id);
    if (
      !record.changes.length ||
      !record.evidence.length ||
      record.next.some(({ action }) => !action)
    )
      throw new Error("Incomplete execution evidence: " + id);
    if (
      telemetry &&
      (!telemetry.source ||
        metrics.some(
          (metric) =>
            telemetry[metric] != null &&
            (!Number.isSafeInteger(telemetry[metric]) || telemetry[metric] < 0),
        ) ||
        (telemetry.cachedInput != null &&
          telemetry.input != null &&
          telemetry.cachedInput > telemetry.input) ||
        (telemetry.cost != null &&
          (!Number.isFinite(telemetry.cost.amount) ||
            telemetry.cost.amount < 0 ||
            !/^[A-Z]{3}$/.test(telemetry.cost.currency))))
    )
      throw new Error("Invalid telemetry: " + id);
    seen.add(id);
  }
}

/** Renders measured comparisons and selects the first unblocked next action. */
function render(records) {
  validate(records);
  const lines = [
    "# Development efficiency",
    "",
    "Generated from the development report and approval indexes.",
    "",
  ];
  for (const record of records) {
    const { id, previous, telemetry } = record;
    const prior = records.find((item) => item.id === previous);
    const old = prior?.telemetry;
    lines.push(
      "## " + id,
      "",
      "- Complexity " + record.complexity + ". Approvals " + record.approvals.join(", ") + ".",
      "- Compared with " + (previous ?? "no earlier recorded execution") + ".",
      "- Changes: " + record.changes.join(" "),
      "- Evidence: " + record.evidence.join(" "),
    );
    if (prior) lines.push("- Previous evidence: " + prior.evidence.join(" "));
    lines.push(
      "- Traceability: " + [...record.technical, ...record.checks].join(", "),
      "- Repeated work: " + (record.repetition.join(" ") || "None recorded."),
      "- Blockers: " + (record.blockers.join(" ") || "None recorded."),
      "- Next action: " +
        (record.next.find(({ blocked }) => !blocked)?.action ?? "No actionable item recorded."),
      "- Measurement source: " + (telemetry?.source ?? unavailable),
    );
    for (const metric of metrics) {
      const current = telemetry?.[metric];
      const delta = current != null && old?.[metric] != null ? current - old[metric] : null;
      lines.push(
        "- " +
          metric +
          " tokens: " +
          (current ?? unavailable) +
          (delta == null ? "" : " (change " + delta + ")"),
      );
    }
    const cost = telemetry?.cost;
    const oldCost = old?.cost;
    const comparableCost = cost && oldCost && cost.currency === oldCost.currency;
    lines.push(
      "- Actual cost: " +
        (cost ? cost.amount + " " + cost.currency : unavailable) +
        (comparableCost
          ? " (change " + Number((cost.amount - oldCost.amount).toPrecision(12)) + ")"
          : ""),
      "",
    );
  }
  return lines.join("\n");
}

module.exports = { render, validate };

if (require.main === module) {
  const report = render(executions);
  const path = join(root, "docs/DEVELOPMENT-EFFICIENCY.md");
  if (process.argv.includes("--write")) writeFileSync(path, report);
  else if (process.argv.includes("--check")) {
    if (readFileSync(path, "utf8").replaceAll("\r\n", "\n") !== report)
      throw new Error("Development efficiency report is out of date.");
    console.log("Validated all 16 OPT-001 tasks and the generated efficiency report.");
  } else process.stdout.write(report);
}
