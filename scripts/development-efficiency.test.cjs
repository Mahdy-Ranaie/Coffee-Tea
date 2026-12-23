const assert = require("node:assert/strict");
const test = require("node:test");
const { executions } = require("../docs/DEVELOPMENT-REPORT-INDEX.json");
const {
  render,
  validate,
  synchronizationStatus,
  approvalSpecificationExists,
} = require("./development-efficiency.cjs");
const { databaseSynchronization } = require("../PROJECT-INDEX.json");

const closurePath = "docs/database/DATABASE-CLOSURE-001.md";

test("accepts a plain approval file path", () => {
  assert.equal(approvalSpecificationExists(closurePath), true);
});

test("accepts a Markdown approval section reference", () => {
  assert.equal(approvalSpecificationExists(closurePath + "#formal-closure"), true);
});

test("rejects a missing approval specification file", () => {
  assert.equal(approvalSpecificationExists("docs/missing-specification.md"), false);
  assert.equal(approvalSpecificationExists("docs/missing-specification.md#formal-closure"), false);
});

test("rejects invalid approval section references", () => {
  assert.equal(approvalSpecificationExists(closurePath + "#unknown-section"), false);
  assert.equal(approvalSpecificationExists(closurePath + "#"), false);
  assert.equal(approvalSpecificationExists("PROJECT-INDEX.json#formal-closure"), false);
});

test("tracks all approved database decisions and rejects unverified completion", () => {
  const inventory = structuredClone(databaseSynchronization);
  const decisions = synchronizationStatus(inventory);
  assert.equal(decisions.length, 26);
  assert.ok(decisions.some(({ id }) => id === "ADR-25"));
  assert.ok(decisions.some(({ id }) => id === "ADR-26"));
  inventory.records[0].layers.database.verification = "VERIFIED";
  delete inventory.records[0].layers.database.evidence;
  assert.throws(() => synchronizationStatus(inventory), /Invalid synchronization status/);
  assert.throws(
    () => synchronizationStatus({ ...databaseSynchronization, records: [] }),
    /Missing database decision/,
  );
});

test("validates the approved tasks and resolves both execution records", () => {
  assert.doesNotThrow(() => validate(executions));
  assert.match(render(executions), /Previous evidence: 23 integration tests/);
  assert.throws(() => validate([{ ...executions[0], checks: ["UNKNOWN"] }]), /inventory reference/);
  assert.throws(() => validate([{ ...executions[0], previous: "missing" }]), /previous link/);
});

test("reports unavailable telemetry and compares measured usage and cost", () => {
  assert.match(render(executions), /Actual cost: Unavailable/);
  const measured = executions.slice(0, 2).map((record, index) => ({
    ...record,
    telemetry: {
      source: "Test meter",
      input: 20 - index,
      output: 9,
      cachedInput: 0,
      cost: { amount: index * 0.01, currency: "USD" },
    },
  }));
  assert.match(render(measured), /input tokens: 19 \(change -1\)/);
  assert.match(render(measured), /Actual cost: 0.01 USD \(change 0.01\)/);
  measured[1].telemetry.cost.currency = "EUR";
  assert.doesNotMatch(render(measured), /EUR \(change/);
  measured[1].telemetry.cachedInput = 100;
  assert.throws(() => render(measured), /Invalid telemetry/);
});

test("recommends the first actionable step", () => {
  const record = {
    ...executions[0],
    next: [{ action: "Blocked step", blocked: true }, { action: "Available step" }],
  };
  assert.match(render([record]), /Next action: Available step/);
});
