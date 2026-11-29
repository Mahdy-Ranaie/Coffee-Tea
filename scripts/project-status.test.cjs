/**
 * Exercises the inventory and report rules without relying on GitHub or application data.
 * @module development-workflow
 */

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { renderProjectStatus, validateEvidence } = require("./project-status.cjs");
const { countUseCases, validateUseCases } = require("./use-case-inventory.cjs");

const index = require("../PROJECT-INDEX.json");
const evidence = require("../docs/PROJECT-STATUS-EVIDENCE.json");
const catalog = {
  id: "UC-004",
  title: "Browse the catalog",
  description: "Browse approved products.",
  module: "Catalog",
  milestone: "04",
  actors: ["Visitor"],
  requirements: { prompt01: [4] },
  status: {
    implementation: "IMPLEMENTED",
    persistence: "SYNTHETIC_JSON",
    verification: "LOCAL_CHECKS_RECORDED",
  },
  priority: "P2",
  dependencies: [],
  implementations: ["uc-004-product-catalog"],
  documents: ["docs/use-cases/UC-004-product-catalog.md"],
  remainingWork: [],
  blockers: [],
  verificationEvidence: "Local catalog browser test.",
};
const detail = {
  ...catalog,
  id: "UC-005",
  title: "View a published product detail",
  documents: [],
  dependencies: ["UC-004"],
  status: { implementation: "PLANNED", persistence: "DEFERRED", verification: "NO_EVIDENCE" },
};
const references = {
  promptSections: new Map([["prompt01", new Set([4])]]),
  implementationIds: new Set(catalog.implementations),
  isDocument: (file) => catalog.documents.includes(file),
  establishedDocuments: [[catalog.id, catalog.documents[0]]],
};
const proposed = {
  ...evidence,
  nextUseCases: [{ id: "UC-005", reason: "The catalog supplies the published products." }],
};

/** Builds independent records so a changed entry in one test cannot affect another. */
function inventory(changes = {}) {
  return structuredClone({
    schemaVersion: 1,
    technicalIndex: "PROJECT-INDEX.json",
    entries: [catalog, { ...detail, ...changes }],
  });
}

test("resolves documented use cases to valid requirements, implementations and prerequisites", () => {
  assert.deepEqual(validateEvidence(proposed), []);
  assert.deepEqual(validateUseCases(inventory(), proposed, references), []);
});

test("rejects duplicate IDs, invalid statuses, and unknown requirement, implementation and document references", () => {
  const errors = validateUseCases(
    inventory({
      id: "UC-004",
      status: { implementation: "DONE", persistence: "UNKNOWN", verification: "UNKNOWN" },
      requirements: { prompt01: [99] },
      implementations: ["uncatalogued"],
      documents: ["docs/missing.md"],
    }),
    proposed,
    references,
  ).join("\n");

  assert.match(errors, /duplicate use-case ID/);
  assert.match(errors, /invalid implementation, persistence or verification status/);
  assert.match(errors, /invalid canonical requirement reference/);
  assert.match(errors, /unknown technical implementation/);
  assert.match(errors, /missing or invalid use-case document/);
  assert.match(errors, /preserve the established use-case link/);
});

test("rejects a blocked workflow without a blocker and detects unknown or cyclic prerequisites", () => {
  const invalid = inventory({
    status: { ...detail.status, implementation: "BLOCKED" },
    dependencies: ["UC-004", "UC-009"],
  });
  invalid.entries[0].dependencies = ["UC-005"];
  const errors = validateUseCases(invalid, proposed, references).join("\n");

  assert.match(errors, /BLOCKED requires a documented blocker/);
  assert.match(errors, /invalid use-case dependency UC-009/);
  assert.match(errors, /dependency cycle/);
});

test("recalculates deterministic counts and completion when the business inventory changes", async () => {
  const source = inventory();
  const reportPath = path.join(__dirname, "../docs/PROJECT-STATUS.md");
  const first = await renderProjectStatus(index, source, proposed, reportPath);
  assert.equal(await renderProjectStatus(index, source, proposed, reportPath), first);
  assert.match(first, /\|\s*2\s*\|\s*1\s*\|\s*0\s*\|\s*1\s*\|\s*0\s*\|\s*0\s*\|\s*1\s*\|\s*50\.0%/);

  source.entries[1].status.implementation = "IN_PROGRESS";
  assert.equal(countUseCases(source.entries).IN_PROGRESS, 1);
  source.entries[1].status.implementation = "IMPLEMENTED";
  const updated = await renderProjectStatus(index, source, proposed, reportPath);
  assert.match(
    updated,
    /\|\s*2\s*\|\s*2\s*\|\s*0\s*\|\s*0\s*\|\s*0\s*\|\s*0\s*\|\s*0\s*\|\s*100\.0%/,
  );
});
