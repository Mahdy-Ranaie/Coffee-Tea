const assert = require("node:assert/strict");
const test = require("node:test");
const {
  browserResults,
  coverageReview,
  evaluate,
  readResults,
  render,
  validateIndex,
} = require("./test-report.cjs");

const task = {
  id: "QA-076",
  title: "Test a grid",
  tests: [{ path: "tests/e2e/grid.spec.ts", executable: "loads records" }],
};
const result = (status) => ({ path: task.tests[0].path, title: "Loads records", status });

test("validates the complete task manifest and renders missing evidence without false passes", () => {
  assert.doesNotThrow(validateIndex);
  const report = render({ tests: [] });
  assert.match(report, /Coverage gate \*\*NOT_RUN/);
  assert.match(report, /QA-100 \|[^\n]+NOT_RUN/);
  assert.match(
    report,
    /Technical entries with at least one passing executable reference \*\*0\/15/,
  );
  assert.match(render(readResults()), /# QA-001 verification status/);
});

test("applies every coverage threshold and fails on a single shortfall", () => {
  const minimum = {
    lines: { pct: 85 },
    branches: { pct: 80 },
    functions: { pct: 85 },
    statements: { pct: 85 },
  };
  assert.equal(coverageReview(undefined).status, "NOT_RUN");
  assert.equal(coverageReview({ total: minimum }).status, "PASSED");
  for (const [field, { pct }] of Object.entries(minimum)) {
    const outcome = coverageReview({ total: { ...minimum, [field]: { pct: pct - 0.01 } } });
    assert.equal(outcome.status, "FAILED");
    assert.match(outcome.evidence, new RegExp(field));
  }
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
