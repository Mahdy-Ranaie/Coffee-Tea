const { execFileSync } = require("node:child_process");
const { existsSync, readFileSync, readdirSync, writeFileSync } = require("node:fs");
const { isAbsolute, join, relative } = require("node:path");
const { version, entries, specification, findings } = require("../docs/TEST-INDEX.json");
const project = require("../PROJECT-INDEX.json");
const useCaseIndex = require("../docs/USE-CASE-INDEX.json");

const root = join(__dirname, "..");
const thresholds = { lines: 85, branches: 80, functions: 85, statements: 85 };
const reviewKeys = new Set([
  "baseline",
  "documents",
  "inventory",
  "coverageInventory",
  "architecture",
  "vitest",
  "playwright",
  "build",
  "coverage",
]);
const levels = new Set(["unit", "contract", "integration", "browser", "tooling"]);
const slash = (path) => path.replaceAll("\\", "/");
const local = (path) => slash(isAbsolute(path) ? relative(root, path) : path);
const normalized = (title) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ");
const expectedIds = [
  ...Array.from({ length: 100 }, (_, index) => "QA-" + String(index + 1).padStart(3, "0")),
  ...Array.from({ length: 20 }, (_, index) => "FIXAUTH-" + String(index + 1).padStart(2, "0")),
];

/** Validates review and executable references against the approved scope and current repository. */
function validateIndex() {
  const projectIds = new Set(project.entries.map(({ id }) => id));
  const useCases = new Set(useCaseIndex.entries.map(({ id }) => id));
  const errors = [];
  if (version !== 1 || !existsSync(join(root, specification)))
    errors.push("Invalid test index specification.");
  if (
    entries.length !== expectedIds.length ||
    entries.some(({ id }, index) => id !== expectedIds[index])
  )
    errors.push(
      "QA task IDs must include QA-001 through QA-100 and FIXAUTH-01 through FIXAUTH-20 once.",
    );
  if (findings.some(({ evidence }) => !expectedIds.includes(evidence)))
    errors.push("Finding evidence must reference an approved QA task.");
  for (const task of entries) {
    const {
      id,
      title,
      requirementReferences,
      acceptanceCriteria,
      businessUseCases,
      technicalEntries,
      category,
      criticality,
      tests,
      check,
    } = task;
    if (!title || !category || !["security", "standard"].includes(criticality))
      errors.push(id + " has incomplete scope metadata.");
    if (
      requirementReferences.join("|") !== "QA-001-COMPREHENSIVE-VERIFICATION|" + id ||
      acceptanceCriteria.join("|") !== id
    )
      errors.push(id + " has invalid requirement or acceptance references.");
    if (
      businessUseCases.some((reference) => !useCases.has(reference)) ||
      !technicalEntries.length ||
      technicalEntries.some((reference) => !projectIds.has(reference))
    )
      errors.push(id + " has unknown business or technical references.");
    if ((!tests.length && !check) || (check && !reviewKeys.has(check)))
      errors.push(id + " requires execution or review evidence.");
    for (const test of tests) {
      if (
        !levels.has(test.level) ||
        !test.executable ||
        !/^(?:tests|scripts)\//.test(test.path) ||
        !existsSync(join(root, test.path))
      ) {
        errors.push(id + " has an invalid executable reference to " + test.path);
        continue;
      }
      if (!normalized(readFileSync(join(root, test.path), "utf8")).includes(test.executable))
        errors.push(id + " cannot find " + test.executable + " in " + test.path);
    }
  }
  if (errors.length) throw new Error(errors.join("\n"));
}

/** Reads local machine-generated test evidence when available. */
function optionalJson(path) {
  return existsSync(join(root, path))
    ? JSON.parse(readFileSync(join(root, path), "utf8"))
    : undefined;
}

/** Walks Playwright's nested suites and retains only final test outcomes. */
function browserResults(suites) {
  return (suites ?? []).flatMap((suite) => [
    ...(suite.specs ?? []).flatMap((spec) =>
      spec.tests.map((test) => ({
        path: "tests/e2e/" + slash(spec.file),
        title: spec.title,
        status:
          test.status === "expected" && test.results.at(-1)?.status === "passed"
            ? "PASSED"
            : test.status === "skipped"
              ? "NOT_RUN"
              : "FAILED",
      })),
    ),
    ...browserResults(suite.suites),
  ]);
}

/** Groups detailed test output without including failure messages or credential values. */
function readResults() {
  const vitest = optionalJson("coverage/vitest-results.json");
  const browser = optionalJson("test-results/playwright-results.json");
  const tooling = optionalJson(".cache/qa-quality-checks.json");
  const coverage = optionalJson("coverage/coverage-summary.json");
  const tests = [
    ...(vitest?.testResults ?? []).flatMap((suite) =>
      suite.assertionResults.map((test) => ({
        path: local(suite.name),
        title: test.title,
        status:
          test.status === "passed" ? "PASSED" : test.status === "failed" ? "FAILED" : "NOT_RUN",
      })),
    ),
    ...browserResults(browser?.suites),
    ...(tooling?.tests ?? []),
  ];
  return { vitest, browser, tooling, coverage, tests };
}

/** Records a review outcome or flags missing run evidence. */
function review(status, evidence) {
  return { status, evidence };
}

/** Evaluates the applied coverage policy against current measured totals. */
function coverageReview(coverage) {
  if (!coverage?.total) return review("NOT_RUN", "The Vitest coverage summary is missing.");
  const shortfalls = Object.entries(thresholds).filter(
    ([metric, minimum]) => coverage.total[metric].pct < minimum,
  );
  return shortfalls.length
    ? review(
        "FAILED",
        "Below the approved minimum for " + shortfalls.map(([metric]) => metric).join(", ") + ".",
      )
    : review("PASSED", "All four global coverage minimums passed.");
}

/** Uses actual command evidence for reviews that are not individual test cases. */
function reviewChecks(results, inventory) {
  const { vitest, browser, tooling, coverage, tests } = results;
  const checked = (name) =>
    tooling?.checks?.[name] ?? review("NOT_RUN", "Current command evidence is missing.");
  const resultCheck = (matching, name) =>
    matching.length
      ? review(
          matching.every(({ status }) => status === "PASSED") ? "PASSED" : "FAILED",
          name +
            " ran " +
            matching.length +
            " cases, with " +
            matching.filter(({ status }) => status === "PASSED").length +
            " passed.",
        )
      : review("NOT_RUN", name + " results are missing.");
  return {
    baseline: checked("baseline"),
    documents: checked("documents"),
    inventory: review(
      "PASSED",
      inventory.reduce((sum, group) => sum + group.paths.length, 0) +
        " inventoried source paths. See the source inventory.",
    ),
    coverageInventory: coverage
      ? review(
          "PASSED",
          Object.keys(coverage).length - 1 + " files in the coverage summary. See module results.",
        )
      : review("NOT_RUN", "Coverage inventory is missing."),
    architecture: checked("architecture"),
    vitest: vitest
      ? resultCheck(
          tests.filter(({ path }) => /^tests\/(?:unit|integration)\//.test(path)),
          "Vitest",
        )
      : review("NOT_RUN", "Vitest results are missing."),
    playwright:
      browser && !browser.errors?.length
        ? resultCheck(
            tests.filter(({ path }) => /(?:^|\/)e2e\/|\.spec\.ts$/.test(path)),
            "Playwright",
          )
        : review(
            browser ? "FAILED" : "NOT_RUN",
            browser ? "Playwright reported a runner error." : "Playwright results are missing.",
          ),
    build: checked("build"),
    coverage: coverageReview(coverage),
  };
}

/** Maps exact source and title fragments to all matching executions and resolves the task outcome. */
function evaluate(task, results, checks) {
  const executions = task.tests.map((reference) => {
    const matches = results.filter(
      ({ path, title }) =>
        path === reference.path && normalized(title).includes(reference.executable),
    );
    const status = matches.some((item) => item.status === "FAILED")
      ? "FAILED"
      : matches.length && matches.every((item) => item.status === "PASSED")
        ? "PASSED"
        : "NOT_RUN";
    return {
      status,
      evidence:
        "`" +
        reference.path +
        "` · " +
        reference.executable +
        (matches.length ? " (" + matches.length + ")" : " (no run)"),
    };
  });
  if (task.check) executions.push(checks[task.check]);
  const status =
    ["FAILED", "BLOCKED", "NOT_RUN", "NEEDS_REVIEW"].find((outcome) =>
      executions.some((item) => item.status === outcome),
    ) ?? (task.limitations ? "NEEDS_REVIEW" : "PASSED");
  return { ...task, status, evidence: executions.map((item) => item.evidence).join("<br>") };
}

/** Lists concrete source and repository contracts for the QA baseline review. */
function sourceInventory() {
  const paths = readdirSync(join(root, "src"), { recursive: true })
    .map((path) => slash(String(path)))
    .filter((path) => /\.tsx?$/.test(path))
    .sort();
  return [
    {
      title: "Domain entities",
      paths: paths.filter((path) => path.startsWith("domain/entities/")),
    },
    {
      title: "Application services",
      paths: paths.filter((path) => path.startsWith("application/services/")),
    },
    {
      title: "Repository and unit of work contracts",
      paths: paths.filter(
        (path) => /^application\/interfaces\//.test(path) && /repository|unit-of-work/.test(path),
      ),
    },
    {
      title: "Repository and unit of work adapters",
      paths: paths.filter(
        (path) =>
          /^infrastructure\/persistence\//.test(path) ||
          path.includes("memory-authentication-repository"),
      ),
    },
    {
      title: "Application pages and REST routes",
      paths: paths.filter((path) => /^app\//.test(path) && /\/(?:page|route)\.tsx?$/.test(path)),
    },
    {
      title: "Server Actions and executable action registry",
      paths: paths.filter(
        (path) =>
          path.includes("authorization-actions") ||
          /^["']use server["']/m.test(readFileSync(join(root, "src", path), "utf8")),
      ),
    },
  ];
}

/** Aggregates executed and untested files into module and security-critical coverage groups. */
function coverageGroups(coverage) {
  const groups = new Map();
  for (const [source, counts] of Object.entries(coverage ?? {})) {
    if (source === "total") continue;
    const path = local(source);
    const segments = path.split("/");
    const modulePath = segments[0] === "src" ? segments.slice(0, 3).join("/") : segments[0];
    for (const key of [
      modulePath,
      ...(/auth|account|provisioning/.test(path)
        ? ["Security-critical account and access code"]
        : []),
    ]) {
      const current =
        groups.get(key) ??
        Object.fromEntries(
          Object.keys(thresholds).map((metric) => [metric, { covered: 0, total: 0 }]),
        );
      for (const metric of Object.keys(thresholds)) {
        current[metric].covered += counts[metric].covered;
        current[metric].total += counts[metric].total;
      }
      groups.set(key, current);
    }
  }
  return [...groups].sort(([left], [right]) => left.localeCompare(right));
}

/** Formats regression, traceability, source inventory and every approved task in one report. */
function render(results) {
  const inventory = sourceInventory();
  const checks = reviewChecks(results, inventory);
  const outcomes = entries.map((task) => evaluate(task, results.tests, checks));
  const security = outcomes.filter(({ criticality }) => criticality === "security");
  const pathPassed = (source) =>
    results.tests.some(({ path, status }) => source === path && status === "PASSED");
  const technical = project.entries
    .filter(({ status }) => ["implemented", "partial"].includes(status.implementation))
    .map(({ id, tests = [] }) => ({ id, evidence: tests.filter(pathPassed) }));
  const count = (rows, status) => rows.filter((entry) => entry.status === status).length;
  const percent = ({ total, covered, pct }) =>
    total ? (pct ?? (covered * 100) / total).toFixed(2) + "%" : "—";
  const enabled = results.coverage?.total;
  const testCounts = (pattern) => results.tests.filter(({ path }) => pattern.test(path));
  const coverageRow = (title, totals) =>
    "| " +
    [
      title,
      ...Object.keys(thresholds).map((metric) => (totals ? percent(totals[metric]) : "—")),
    ].join(" | ") +
    " |";
  const lines = [
    "# QA-001 verification status",
    "",
    "This report is generated from the [approved test index](TEST-INDEX.json) and local execution reports.",
    "",
    results.tooling?.baseline ?? "Current Git baseline evidence is pending.",
    "",
    "The 17-account synthetic inventory supports local verification. Manual owner acceptance is pending. Production persistence, key provisioning and SMS deployment remain blocked by the database freeze and deployment approval.",
    "",
    "## Execution results",
    "",
    "| Suite | Passed | Failed | Other |",
    "| --- | ---: | ---: | ---: |",
    ...[
      [
        "Unit",
        testCounts(/^tests\/unit\//).filter(({ path }) => !/contracts|classification/.test(path)),
      ],
      [
        "Contract and classification",
        testCounts(/^tests\/unit\//).filter(({ path }) => /contracts|classification/.test(path)),
      ],
      ["Integration", testCounts(/^tests\/integration\//)],
      ["Managed browser scenarios", testCounts(/^tests\/e2e\//)],
      ["Tooling", testCounts(/^scripts\//)],
    ].map(
      ([label, rows]) =>
        "| " +
        [
          label,
          count(rows, "PASSED"),
          count(rows, "FAILED"),
          rows.length - count(rows, "PASSED") - count(rows, "FAILED"),
        ].join(" | ") +
        " |",
    ),
    "",
    "## Coverage and acceptance gates",
    "",
    "| Scope | Lines | Branches | Functions | Statements |",
    "| --- | ---: | ---: | ---: | ---: |",
    "| Required | 85% | 80% | 85% | 85% |",
    coverageRow("Global", enabled),
    ...coverageGroups(results.coverage).map(([name, totals]) => coverageRow(name, totals)),
    "",
    "- Coverage gate **" + checks.coverage.status + "**. " + checks.coverage.evidence,
    "- Applicable security task evidence **" +
      count(security, "PASSED") +
      "/" +
      security.length +
      "**. Required 100%.",
    "- Technical entries with at least one passing executable reference **" +
      technical.filter(({ evidence }) => evidence.length).length +
      "/" +
      technical.length +
      "**. Required 100%. Individual behavior and coverage results are recorded below.",
    "",
    "The coverage gate combines source instrumentation from Vitest, Playwright browsers, Next.js servers and tooling. Untested first-party files remain in the totals.",
    "",
    "## Quality commands",
    "",
    ...Object.entries(results.tooling?.checks ?? {}).map(
      ([name, result]) => "- " + name + " **" + result.status + "**. " + result.evidence,
    ),
    "",
    "## Defects and retests",
    "",
    "| Finding | Correction | Retest |",
    "| --- | --- | --- |",
    ...findings.map(
      ({ finding, correction, evidence }) =>
        "| " +
        [
          finding,
          correction,
          evidence + " " + outcomes.find(({ id }) => id === evidence).status,
        ].join(" | ") +
        " |",
    ),
    "",
    "## Technical verification",
    "",
    "| Technical entry | Passing executable files |",
    "| --- | --- |",
    ...technical.map(
      ({ id, evidence }) =>
        "| " +
        id +
        " | " +
        (evidence.map((path) => "`" + path + "`").join("<br>") || "Pending") +
        " |",
    ),
    "",
    "## Approved task outcomes",
    "",
    ["PASSED", "FAILED", "BLOCKED", "NEEDS_REVIEW", "NOT_RUN", "NOT_APPLICABLE"]
      .map((status) => status + " " + count(outcomes, status))
      .join(" · "),
    "",
    "| ID | Verification | Outcome | Evidence | Remaining limitation |",
    "| --- | --- | --- | --- | --- |",
    ...outcomes.map(
      ({ id, title, status, evidence, limitations }) =>
        "| " + [id, title, status, evidence, limitations ?? "—"].join(" | ") + " |",
    ),
    "",
    "## Source inventory",
    "",
    ...inventory.flatMap(({ title, paths }) => [
      "### " + title,
      "",
      ...paths.map((path) => "- `src/" + path + "`"),
      "",
    ]),
  ];
  return lines.join("\n");
}

/** Renders with the repository formatter so regenerated Markdown satisfies the format gate. */
function writeReport() {
  const output = "docs/TEST-STATUS.md";
  writeFileSync(join(root, output), render(readResults()));
  execFileSync(process.execPath, ["node_modules/prettier/bin/prettier.cjs", "--write", output], {
    cwd: root,
    stdio: "ignore",
  });
  console.log("Generated " + output + " from local verification evidence.");
}

module.exports = { browserResults, coverageReview, evaluate, readResults, render, validateIndex };

if (require.main === module) {
  try {
    validateIndex();
    if (process.argv.includes("--write")) writeReport();
    else console.log("Validated all " + entries.length + " approved QA task references.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
