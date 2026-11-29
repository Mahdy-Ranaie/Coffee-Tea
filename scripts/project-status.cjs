/**
 * Renders the project status snapshot using the validated inventories and recorded evidence.
 * @module development-workflow
 */

const { format, resolveConfig } = require("prettier");
const { countUseCases, implementationStatuses } = require("./use-case-inventory.cjs");

const statusLabels = {
  IMPLEMENTED: "Implemented",
  PARTIAL: "Partial",
  PLANNED: "Planned",
  IN_PROGRESS: "In progress",
  BLOCKED: "Blocked",
};

const bullets = (items) => items.map((item) => `- ${item}`).join("\n");
const code = (value) => `\`${value}\``;

/** Builds a Markdown table from single-line labels and values. */
function table(headers, rows) {
  const row = (cells) => `| ${cells.join(" | ")} |`;
  return [row(headers), row(headers.map(() => "---")), ...rows.map(row)].join("\n");
}

/** Counts the selected status field for each entry and formats its distinct values. */
function distribution(entries, select) {
  const groups = Object.groupBy(entries, select);
  return Object.entries(groups).map(([label, rows]) => `${code(label)} ${rows.length}`);
}

/** Returns errors for incomplete report provenance or missing recorded evidence. */
function validateEvidence(evidence) {
  const text = (value) => typeof value === "string" && value.trim().length > 0;
  const records = (items, fields) =>
    Array.isArray(items) &&
    items.length > 0 &&
    items.every((item) => fields.every((field) => text(item?.[field])));
  const errors = [];

  if (
    ![evidence?.repository, evidence?.branch, evidence?.sourceBranch].every(text) ||
    !/^[a-f0-9]{40}$/.test(evidence?.commit) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(evidence?.generatedOn)
  ) {
    errors.push("Project status evidence requires repository, branch, commit and generation date");
  }
  if (evidence?.previousReport !== null && !text(evidence?.previousReport)) {
    errors.push("Provide the previous report reference or record null for the first report");
  }
  if (
    !records(evidence?.milestones, ["id", "title", "summary"]) ||
    new Set(evidence.milestones.map(({ id }) => id)).size !== evidence.milestones.length ||
    !records(evidence?.githubFindings, ["label", "url", "summary"]) ||
    !records(evidence?.qualityChecks, ["scope", "result"]) ||
    ![evidence?.changes, evidence?.limitations].every(
      (list) => Array.isArray(list) && list.length > 0 && list.every(text),
    )
  ) {
    errors.push(
      "Project status evidence requires distinct milestones, checks, GitHub findings, changes and limitations",
    );
  }
  return errors;
}

/** Formats the business completion ratio and totals from the current inventory. */
function businessProgress(entries) {
  const counts = countUseCases(entries);
  const total = entries.length;
  const remaining = total - counts.IMPLEMENTED;
  const percentage = total ? ((100 * counts.IMPLEMENTED) / total).toFixed(1) : "0.0";
  return table(
    [
      "Total",
      ...implementationStatuses.map((status) => statusLabels[status]),
      "Remaining",
      "Complete",
    ],
    [
      [
        total,
        ...implementationStatuses.map((status) => counts[status]),
        remaining,
        `${percentage}%`,
      ],
    ],
  );
}

/** Formats per-milestone business counts alongside the separately recorded roadmap assessment. */
function milestoneProgress(entries, milestones) {
  const byMilestone = Object.groupBy(entries, (entry) => entry.milestone);
  return table(
    [
      "Milestone",
      ...implementationStatuses.map((status) => statusLabels[status]),
      "Current evidence",
    ],
    milestones.map(({ id, title, summary }) => {
      const counts = countUseCases(byMilestone[id] ?? []);
      return [`${id} ${title}`, ...implementationStatuses.map((status) => counts[status]), summary];
    }),
  );
}

/** Collects open and resolved refactor IDs from the technical index. */
function refactorProgress(index) {
  const open = index.entries.flatMap(({ id, cleanCode }) =>
    cleanCode.openRefactors.map((refactor) => `${code(refactor)} in ${code(id)}`),
  );
  const resolved = [
    ...(index.cleanCodeBaseline.resolvedRefactors ?? []),
    ...(index.resolvedRefactors ?? []),
  ].map(({ id, entry, summary }) => `${code(id)} in ${code(entry)}. ${summary}`);
  return [
    `Open refactors ${open.length}.`,
    ...(open.length ? [bullets(open)] : []),
    `Resolved refactors ${resolved.length}.`,
    ...(resolved.length ? [bullets(resolved)] : []),
  ].join("\n\n");
}

/**
 * Returns canonical Markdown for a validated snapshot.
 * Uses only the supplied data and the project's Prettier settings. The caller owns file writes.
 */
async function renderProjectStatus(index, inventory, evidence, reportPath) {
  const entries = inventory.entries;
  const byModule = Object.groupBy(entries, (entry) => entry.module);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const modules = Object.entries(byModule).map(
    ([module, cases]) =>
      `### ${module}\n\n${bullets(
        cases.map(
          ({ id, title, status, priority }) =>
            `${code(id)} ${title} (${code(status.implementation)}, ${priority})`,
        ),
      )}`,
  );
  const sections = [
    "# Product Flow project status",
    "Generated from [USE-CASE-INDEX.json](USE-CASE-INDEX.json), [PROJECT-INDEX.json](../PROJECT-INDEX.json) and [recorded evidence](PROJECT-STATUS-EVIDENCE.json). Run `npm run docs:status` after updating these inputs.",
    "## Repository snapshot",
    bullets([
      `Repository ${code(evidence.repository)}.`,
      `Inspected branch ${code(evidence.branch)} from ${code(evidence.sourceBranch)} at ${code(evidence.commit)}. This report includes the current working-tree inventory and documentation.`,
      `Report generation date ${evidence.generatedOn}.`,
      `Technical index schema ${index.schemaVersion}. Business inventory schema ${inventory.schemaVersion}.`,
      `Canonical prompt versions ${Object.entries(index.canonicalPromptVersions)
        .map(([id, version]) => `${code(id)} v${version}`)
        .join(", ")}.`,
    ]),
    "## Business implementation",
    businessProgress(entries),
    "Completion is the implemented count divided by the registered total. Remaining includes partial, planned, in-progress and blocked use cases. An implemented local slice may depend on future production work.",
    "Proposed priorities use P1 for prerequisites or near-term workflow completion, P2 for dependent core workflows and P3 for later roadmap work.",
    ...modules,
    "## Milestone progress",
    milestoneProgress(entries, evidence.milestones),
    "Counts use each workflow's primary milestone. Foundation and hardening also have engineering deliverables that fall outside the business inventory.",
    "## Technical implementation and clean-code verification",
    `The technical index registers ${index.entries.length} entries. Implementation statuses ${distribution(index.entries, (entry) => entry.status.implementation).join(", ")}.`,
    `Clean-code statuses ${distribution(index.entries, (entry) => entry.cleanCode.status).join(", ")}. The initial review uses standard ${code(index.cleanCodeBaseline.standardVersion)}. See the [technical index](../PROJECT-INDEX.json) for per-entry evidence.`,
    refactorProgress(index),
    "## Persistence and production readiness",
    `Business persistence statuses ${distribution(entries, (entry) => entry.status.persistence).join(", ")}.`,
    `Business verification evidence ${distribution(entries, (entry) => entry.status.verification).join(", ")}.`,
    `The inventory records ${entries.filter((entry) => entry.status.persistence === "SQL_SERVER").length} SQL Server-backed use cases.`,
    "The [fake-data inventory](FAKE-DATA-TRACKING.md) tracks synthetic records, adapters and migration drafts. The database freeze applies to all milestones. Production readiness depends on verified authorized persistence and the relevant production checks.",
    "## Recorded quality checks",
    bullets(evidence.qualityChecks.map(({ scope, result }) => `**${scope}**. ${result}`)),
    "## GitHub findings",
    bullets(
      evidence.githubFindings.map(({ label, url, summary }) => `${summary} [${label}](${url})`),
    ),
    "## Changes since the previous report",
    ...(evidence.previousReport ? [`Previous report ${evidence.previousReport}.`] : []),
    bullets(evidence.changes),
    "## Recommended implementation sequence",
    "This order is a proposal. The master prompts govern approved requirements. Dependencies in the inventory describe workflow prerequisites. Existing local slices can use synthetic substitutes during the freeze.",
    evidence.nextUseCases
      .map(
        ({ id, reason }, position) =>
          `${position + 1}. ${code(id)} **${byId.get(id).title}**. ${reason}`,
      )
      .join("\n"),
    "## Dependencies, decisions and blockers",
    bullets(evidence.limitations),
    bullets(
      entries
        .filter(({ status }) => status.implementation === "BLOCKED")
        .map(({ id, blockers }) => `${code(id)} ${blockers.join(" ")}`),
    ),
  ];

  return format(sections.filter(Boolean).join("\n\n") + "\n", {
    ...(await resolveConfig(reportPath)),
    filepath: reportPath,
  });
}

module.exports = { renderProjectStatus, validateEvidence };
