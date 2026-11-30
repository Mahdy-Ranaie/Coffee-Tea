/**
 * Validates business inventory records against the canonical project references.
 * @module development-workflow
 */

const implementationStatuses = ["IMPLEMENTED", "PARTIAL", "PLANNED", "IN_PROGRESS", "BLOCKED"];
const persistenceStatuses = new Set([
  "NONE",
  "BROWSER_COOKIES",
  "SYNTHETIC_JSON",
  "SYNTHETIC_JSON_AND_MEMORY",
  "SYNTHETIC_JSON_SNAPSHOTS",
  "SYNTHETIC_JSON_AND_BROWSER_COOKIES",
  "DEFERRED",
  "SQL_SERVER",
]);
const verificationStatuses = new Set(["LOCAL_CHECKS_RECORDED", "PARTIAL_EVIDENCE", "NO_EVIDENCE"]);
const priorities = new Set(["P1", "P2", "P3"]);
const useCaseId = /^UC-\d{3,}$/;
const text = (value) => typeof value === "string" && value.trim().length > 0;
const textList = (value) => Array.isArray(value) && value.every(text);

/** Counts stored implementation states within the supplied business scope. */
function countUseCases(entries) {
  const counts = Object.fromEntries(implementationStatuses.map((status) => [status, 0]));
  for (const entry of entries) counts[entry.status.implementation]++;
  return counts;
}

/** Reports missing workflow references, self-dependencies and circular dependency chains. */
function dependencyErrors(entries) {
  const errors = [];
  const checking = new Set();
  const visited = new Set();

  function visit(id) {
    if (visited.has(id)) return;
    if (checking.has(id)) {
      errors.push(`Use-case dependency cycle: ${[...checking, id].join(" -> ")}`);
      return;
    }
    checking.add(id);
    const dependencies = entries.get(id).dependencies;
    for (const dependency of textList(dependencies) ? dependencies : []) {
      if (dependency === id || !entries.has(dependency)) {
        errors.push(`${id}: invalid use-case dependency ${dependency}`);
        continue;
      }
      visit(dependency);
    }
    checking.delete(id);
    visited.add(id);
  }

  for (const id of entries.keys()) visit(id);
  return errors;
}

/**
 * Checks a business inventory and its report inputs before rendering or writing.
 * The caller supplies validated canonical section, technical ID and document lookups.
 * Returns actionable errors for invalid records without changing either input.
 */
function validateUseCases(inventory, evidence, references) {
  if (
    inventory?.schemaVersion !== 1 ||
    inventory.technicalIndex !== "PROJECT-INDEX.json" ||
    !Array.isArray(inventory.entries) ||
    inventory.entries.length === 0
  ) {
    return ["Invalid or empty business use-case inventory"];
  }
  if (!Array.isArray(evidence?.milestones) || !Array.isArray(evidence.nextUseCases)) {
    return ["Project status evidence requires milestones and a proposed implementation sequence"];
  }

  const errors = [];
  const entries = new Map();
  const milestones = new Set(evidence.milestones.map((milestone) => milestone.id));
  for (const useCase of inventory.entries) {
    const { id, status, requirements } = useCase;
    if (typeof id !== "string" || !useCaseId.test(id) || entries.has(id)) {
      errors.push(`${id}: invalid or duplicate use-case ID`);
    }
    entries.set(id, useCase);
    if (
      ![useCase.title, useCase.description, useCase.module].every(text) ||
      !textList(useCase.actors) ||
      !useCase.actors.length ||
      !milestones.has(useCase.milestone) ||
      !priorities.has(useCase.priority) ||
      ![
        useCase.dependencies,
        useCase.implementations,
        useCase.remainingWork,
        useCase.blockers,
      ].every(textList)
    ) {
      errors.push(`${id}: missing or invalid use-case metadata`);
    }
    if (
      !implementationStatuses.includes(status?.implementation) ||
      !persistenceStatuses.has(status?.persistence) ||
      !verificationStatuses.has(status?.verification)
    ) {
      errors.push(`${id}: invalid implementation, persistence or verification status`);
    }
    if (status?.implementation === "BLOCKED" && !useCase.blockers?.length) {
      errors.push(`${id}: BLOCKED requires a documented blocker`);
    }
    if (status?.verification !== "NO_EVIDENCE" && !text(useCase.verificationEvidence)) {
      errors.push(`${id}: verification status requires recorded evidence`);
    }

    const requirementEntries = Object.entries(requirements ?? {});
    if (
      !requirementEntries.length ||
      requirementEntries.some(
        ([prompt, sections]) =>
          !Array.isArray(sections) ||
          !sections.length ||
          sections.some(
            (section) =>
              !Number.isInteger(section) || !references.promptSections.get(prompt)?.has(section),
          ),
      )
    ) {
      errors.push(`${id}: invalid canonical requirement reference`);
    }
    for (const implementation of textList(useCase.implementations) ? useCase.implementations : []) {
      if (!references.implementationIds.has(implementation)) {
        errors.push(`${id}: unknown technical implementation ${implementation}`);
      }
    }
    if (
      useCase.documents !== undefined &&
      (!textList(useCase.documents) ||
        useCase.documents.some((file) => !references.isDocument(file)))
    ) {
      errors.push(`${id}: missing or invalid use-case document`);
    }
  }

  for (const [id, file] of references.establishedDocuments) {
    if (!entries.get(id)?.documents?.includes(file)) {
      errors.push(`${id}: preserve the established use-case link to ${file}`);
    }
  }
  for (const { id, reason } of evidence.nextUseCases) {
    if (!entries.has(id) || !text(reason)) {
      errors.push(`${id}: invalid use case or rationale in the proposed sequence`);
    }
  }
  return [...errors, ...dependencyErrors(entries)];
}

module.exports = { countUseCases, implementationStatuses, validateUseCases };
