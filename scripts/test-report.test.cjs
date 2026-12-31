const assert = require("node:assert/strict");
const test = require("node:test");
const {
  browserResults,
  evaluate,
  readResults,
  render,
  validateIndex,
} = require("./test-report.cjs");

const { entries: technicalEntries } = require("../PROJECT-INDEX.json");

const task = {
  id: "QA-076",
  title: "Test a grid",
  tests: [{ path: "tests/e2e/grid.spec.ts", executable: "loads records" }],
};
const result = (status) => ({ path: task.tests[0].path, title: "Loads records", status });

test("validates the complete task manifest and renders missing evidence without false passes", () => {
  assert.doesNotThrow(validateIndex);
  const report = render({ tests: [] });
  assert.match(report, /No coverage artifact was supplied/);
  assert.match(report, /QA-100 \|[^\n]+NOT_RUN/);
  assert.ok(
    report.includes(
      "Technical entries with at least one passing executable reference **0/" +
        technicalEntries.length +
        "**",
    ),
  );
  assert.match(render(readResults()), /# QA-001 verification status/);
});

test("records optional coverage without changing QA task outcomes", () => {
  const tests = [
    { path: "scripts/test-report.test.cjs", title: "records optional coverage", status: "PASSED" },
  ];
  const zero = { total: 1, covered: 0, pct: 0 };
  const noCoverage = render({ tests });
  const lowCoverage = render({
    tests,
    coverage: { total: { lines: zero, branches: zero, functions: zero, statements: zero } },
  });
  assert.match(noCoverage, /QA-100 \|[^\n]+PASSED/);
  assert.match(lowCoverage, /QA-100 \|[^\n]+PASSED/);
  assert.match(lowCoverage, /Global \| 0.00%/);
  assert.match(lowCoverage, /Applicable security task evidence \*\*0\/89/);
});

test("preserves passed tests and requires actual evidence for missing, skipped and failed tests", () => {
  assert.equal(evaluate(task, [result("PASSED")], {}).status, "PASSED");
  assert.equal(evaluate(task, [], {}).status, "NOT_RUN");
  assert.equal(evaluate(task, [result("NOT_RUN")], {}).status, "NOT_RUN");
  assert.equal(evaluate(task, [result("PASSED"), result("FAILED")], {}).status, "FAILED");
  assert.equal(
    evaluate({ ...task, limitations: "Review remains open" }, [result("PASSED")], {}).status,
    "NEEDS_REVIEW",
  );
  assert.equal(
    evaluate({ ...task, check: "service" }, [result("PASSED")], {
      service: { status: "BLOCKED", evidence: "Waiting for a prerequisite" },
    }).status,
    "BLOCKED",
  );
});

test("records retry outcomes from nested browser suites", () => {
  const resultSet = browserResults([
    {
      suites: [
        {
          specs: [
            {
              file: "grid.spec.ts",
              title: "Pass",
              tests: [{ status: "expected", results: [{ status: "passed" }] }],
            },
            { file: "grid.spec.ts", title: "Skip", tests: [{ status: "skipped", results: [] }] },
            {
              file: "grid.spec.ts",
              title: "Fail",
              tests: [{ status: "unexpected", results: [{ status: "failed" }] }],
            },
          ],
        },
      ],
    },
  ]);
  assert.deepEqual(
    resultSet.map(({ status }) => status),
    ["PASSED", "NOT_RUN", "FAILED"],
  );
});
