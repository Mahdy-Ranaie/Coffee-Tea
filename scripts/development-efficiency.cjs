const { readFileSync, writeFileSync, existsSync, statSync } = require("node:fs");
const { join, relative, isAbsolute, sep } = require("node:path");
const { approvals } = require("../docs/APPROVAL-INDEX.json");
const { executions } = require("../docs/DEVELOPMENT-REPORT-INDEX.json");
const { entries: technical, databaseSynchronization } = require("../PROJECT-INDEX.json");
const { entries: checks } = require("../docs/TEST-INDEX.json");

const root = join(__dirname, "..");
const metrics = ["input", "output", "cachedInput"];
const unavailable = "Unavailable";
const synchronizationLayers = [
  "database",
  "domain",
  "repositories",
  "services",
  "dto",
  "api",
  "serverActions",
  "validation",
  "forms",
  "grids",
  "selectors",
  "navigation",
  "actionControls",
  "permissions",
  "localization",
  "tests",
  "ownerAcceptance",
];
const synchronizationMilestoneId = /^[A-Z][A-Z0-9]*-\d{3,}$/;

/** Validates decision references and reports whether all applicable layers have verified implementations. */
function synchronizationStatus({ requirement, records }) {
  const known = new Set(approvals.map(({ id }) => id));
  const db = approvals.find(({ id }) => id === "DB-001");
  const decisions = new Set([
    ...Array.from({ length: 13 }, (_, index) => "ADR-" + String(index + 1).padStart(2, "0")),
    ...Object.keys(db.decisions),
    ...[...known].filter((id) => /^ADR-\d+$/.test(id)),
  ]);
  const seen = new Set();
  const requirementIds = new Set();
  if (requirement !== "SYNC-001" || !known.has(requirement))
    throw new Error("Missing SYNC-001 approval.");
  const results = records.map(
    ({ id, technical: refs, design, verificationPlan, next, layers, requirements }) => {
      if (
        !decisions.has(id) ||
        seen.has(id) ||
        !refs.length ||
        refs.some((ref) => !technical.some((entry) => entry.id === ref)) ||
        ![design, verificationPlan].every((path) => path && existsSync(join(root, path))) ||
        Object.keys(layers).length !== synchronizationLayers.length ||
        !requirements?.length
      )
        throw new Error("Invalid synchronization record: " + id);
      seen.add(id);
      let remaining = 0;
      for (const layer of synchronizationLayers) {
        const { implementation, verification, evidence } = layers[layer] ?? {};
        if (
          !["DESIGN_ONLY", "DEFERRED", "PARTIAL", "IMPLEMENTED", "NOT_APPLICABLE"].includes(
            implementation,
          ) ||
          !["PENDING", "FAILED", "VERIFIED", "NOT_APPLICABLE"].includes(verification) ||
          (implementation === "NOT_APPLICABLE") !== (verification === "NOT_APPLICABLE") ||
          (verification === "VERIFIED" && (implementation !== "IMPLEMENTED" || !evidence))
        )
          throw new Error("Invalid synchronization status: " + id + " " + layer);
        if (verification !== "NOT_APPLICABLE" && verification !== "VERIFIED") remaining++;
      }
      for (const work of requirements) {
        if (
          !work.id ||
          requirementIds.has(work.id) ||
          !synchronizationMilestoneId.test(work.milestone) ||
          !work.impact ||
          !work.layers?.length ||
          work.layers.some(
            (layer) => !layers[layer] || layers[layer].implementation === "NOT_APPLICABLE",
          ) ||
          !work.dependsOn?.every(
            (dependency) => typeof dependency === "string" && dependency.trim(),
          ) ||
          !["DESIGN_ONLY", "DEFERRED", "PARTIAL", "IMPLEMENTED"].includes(work.implementation) ||
          !["PENDING", "FAILED", "VERIFIED"].includes(work.verification) ||
          (work.verification === "VERIFIED" &&
            (work.implementation !== "IMPLEMENTED" || !work.evidence))
        )
          throw new Error("Invalid milestone requirement: " + id);
        requirementIds.add(work.id);
      }
      const pending = requirements.filter(({ verification }) => verification !== "VERIFIED");
      if ((remaining || pending.length) && !next) throw new Error("Missing deferred action: " + id);
      return { id, remaining: remaining || pending.length, pending };
    },
  );
  if (seen.size !== decisions.size)
    throw new Error("Missing database decision synchronization record.");
  return results;
}

/** Checks a repository file reference and, for Markdown fragments, its heading anchor. */
function approvalSpecificationExists(specification) {
  const [file, fragment, extra] = specification.split("#");
  if (!file || extra !== undefined || isAbsolute(file)) return false;
  const path = join(root, file);
  const location = relative(root, path);
  if (location === ".." || location.startsWith(".." + sep)) return false;
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) return false;
  if (fragment === undefined) return true;
  if (!fragment || !/\.md$/i.test(file)) return false;

  const anchors = new Set();
  let fence;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (
        marker &&
        marker[1][0] === fence[0] &&
        marker[1].length >= fence.length &&
        !marker[2].trim()
      ) {
        fence = undefined;
      }
      continue;
    }
    if (marker) {
      fence = marker[1];
      continue;
    }
    const heading = /^ {0,3}#{1,6}[ \t]+(.+)$/.exec(line);
    if (!heading) continue;
    const slug = heading[1]
      .replace(/\s+#+\s*$/, "")
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\s-]/gu, "")
      .replace(/ /g, "-");
    let anchor = slug;
    for (let suffix = 1; anchors.has(anchor); suffix++) anchor = slug + "-" + suffix;
    if (anchor === fragment) return true;
    anchors.add(anchor);
  }
  return false;
}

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
    approvals.some(({ specification }) => !approvalSpecificationExists(specification)) ||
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
  const synchronized = synchronizationStatus(databaseSynchronization);
  const deferred = synchronized.filter(({ remaining }) => remaining);
  lines.push(
    "## Database synchronization",
    "",
    "- " +
      (synchronized.length - deferred.length) +
      "/" +
      synchronized.length +
      " decisions have all applicable layers implemented and verified.",
    "- Pending layers by decision: " +
      (deferred.map(({ id, remaining }) => id + " (" + remaining + ")").join(", ") || "none") +
      ".",
    "- Layer status, baseline evidence and deferred actions are recorded in [the project index](../PROJECT-INDEX.json).",
    "- Pending milestones: " +
      [
        ...new Set(deferred.flatMap(({ pending }) => pending.map(({ milestone }) => milestone))),
      ].join(", ") +
      ".",
    "",
  );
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

module.exports = { render, validate, synchronizationStatus, approvalSpecificationExists };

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
