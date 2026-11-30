/**
 * Verifies the project index and its references to source documentation.
 * @module development-workflow
 */

const { existsSync, readdirSync, readFileSync, statSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { validateUseCases } = require("./use-case-inventory.cjs");
const { renderProjectStatus, validateEvidence } = require("./project-status.cjs");

const root = path.join(__dirname, "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const statuses = new Set([
  "UNREVIEWED",
  "IN_PROGRESS",
  "NEEDS_REVIEW",
  "NEEDS_REFACTOR",
  "VERIFIED",
]);
const identity = /^[a-zA-Z0-9][a-zA-Z0-9-]*$/;
const refactorId = /^[A-Z][A-Z0-9]*-[0-9]+$/;
const standardVersion = /^\d+\.\d+\.\d+$/;

/** Accepts literal, normalized repository-relative paths on every supported platform. */
function relativeProjectPath(file) {
  return (
    typeof file === "string" &&
    file !== "." &&
    file !== ".." &&
    path.posix.normalize(file) === file &&
    !file.startsWith("../") &&
    !/[:\\]/.test(file) &&
    !path.posix.isAbsolute(file)
  );
}

/** Checks that a repository-relative path points to an existing file or directory. */
function projectPath(file) {
  return relativeProjectPath(file) && existsSync(path.join(root, file));
}

/** Checks that a repository-relative documentation reference points to a Markdown file. */
function isDocument(file) {
  return projectPath(file) && file.endsWith(".md") && statSync(path.join(root, file)).isFile();
}

/** Resolves source entries that point to either an individual file or a feature directory. */
function includesSource(paths, file) {
  return paths.some((sourcePath) => file === sourcePath || file.startsWith(`${sourcePath}/`));
}

/** Collects project tags only from documentation comments, ignoring strings and JSX text. */
function readTags(file) {
  const content = read(file);
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest);
  const comments = new Map();
  function visit(node) {
    for (const range of ts.getLeadingCommentRanges(content, node.getFullStart()) ?? []) {
      if (content.startsWith("/**", range.pos)) comments.set(range.pos, range.end);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);

  return Array.from(comments, ([start, end]) =>
    Array.from(
      content
        .slice(start + 3, end - 2)
        .matchAll(/^\s*\*?\s*@(module|serviceId|refactor|techDebt)\b([^\r\n]*)/gm),
      ([, tag, value]) => ({ tag, value: value.trim() }),
    ),
  ).flat();
}

/** Finds first-party script and application files that can carry tracking tags. */
function taggedSourcePaths(directory) {
  return readdirSync(path.join(root, directory), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:ts|tsx|cjs|mjs)$/.test(entry.name))
    .map((entry) =>
      path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"),
    );
}

/**
 * Reports inconsistent prompt, dependency, path, status and tag references for local and CI checks.
 * @serviceId development-workflow
 */
function validate(index) {
  const errors = [];
  const entries = new Map();
  const entryRefactors = new Map();
  const taggedEntries = new Set();
  const taggedRefactors = new Set();
  const resolvedRefactors = new Set();
  const promptSections = new Map();

  if (!standardVersion.test(index.cleanCodeBaseline?.standardVersion)) {
    errors.push("Invalid clean-code baseline standard version");
  }
  for (const [id, file] of Object.entries(index.canonicalPrompts)) {
    const version = index.canonicalPromptVersions[id];
    const prompt = projectPath(file) && file.endsWith(".md") ? read(file) : "";
    if (!version || !prompt.includes(`| Specification v${version} |`)) {
      errors.push(`${id}: invalid canonical prompt path or version (${file}, ${version})`);
      continue;
    }
    promptSections.set(
      id,
      new Set(Array.from(prompt.matchAll(/^## (\d+)\./gm), (match) => Number(match[1]))),
    );
  }

  for (const entry of index.entries) {
    const { id, module, cleanCode } = entry;
    if (!id || !identity.test(id) || entries.has(id))
      errors.push(`${id}: invalid or duplicate entry ID`);
    entries.set(id, entry);
    if (
      !module ||
      !identity.test(module) ||
      !statuses.has(cleanCode?.status) ||
      !standardVersion.test(cleanCode.standardVersion) ||
      !Array.isArray(cleanCode.openRefactors)
    ) {
      errors.push(`${id}: invalid module or clean-code tracking`);
      continue;
    }
    if (
      cleanCode.status === "VERIFIED" &&
      (cleanCode.openRefactors.length || cleanCode.limitations?.length)
    ) {
      errors.push(`${id}: VERIFIED requires completed verification and no outstanding refactors`);
    }
    if (cleanCode.status === "NEEDS_REFACTOR" && !cleanCode.openRefactors.length) {
      errors.push(`${id}: NEEDS_REFACTOR requires an outstanding refactor`);
    }
    for (const refactor of cleanCode.openRefactors) {
      if (!refactorId.test(refactor) || entryRefactors.has(refactor)) {
        errors.push(`${id}: invalid or duplicate refactor ID ${refactor}`);
      }
      entryRefactors.set(refactor, entry);
    }
    for (const field of ["sourcePaths", "contracts", "documents", "tests"]) {
      for (const file of entry[field] ?? []) {
        if (!projectPath(file)) errors.push(`${id}: invalid ${field} path ${file}`);
      }
    }
    for (const [prompt, sections] of Object.entries(entry.requirements ?? {})) {
      for (const section of sections) {
        if (!promptSections.get(prompt)?.has(section)) {
          errors.push(`${id}: unknown ${prompt} section ${section}`);
        }
      }
    }
  }

  for (const { id, dependencies = [] } of entries.values()) {
    for (const dependency of dependencies) {
      if (dependency === id || !entries.has(dependency))
        errors.push(`${id}: invalid dependency ${dependency}`);
    }
  }
  for (const { id, entry, summary } of [
    ...(index.cleanCodeBaseline?.resolvedRefactors ?? []),
    ...(index.resolvedRefactors ?? []),
  ]) {
    if (
      !refactorId.test(id) ||
      !entries.has(entry) ||
      !summary?.trim() ||
      entryRefactors.has(id) ||
      resolvedRefactors.has(id)
    ) {
      errors.push(`${id}: invalid, duplicate or still-open resolved refactor`);
    }
    resolvedRefactors.add(id);
  }

  for (const file of [...taggedSourcePaths("src"), ...taggedSourcePaths("scripts")]) {
    const tags = readTags(file);
    const modules = tags.filter(({ tag }) => tag === "module");
    if (
      modules.length > 1 ||
      modules.some(({ value }) => !index.entries.some((entry) => entry.module === value))
    ) {
      errors.push(`${file}: expected a single registered @module when declared`);
    }
    for (const { tag, value } of tags) {
      if (tag === "serviceId") {
        const entry = entries.get(value);
        if (
          !entry ||
          !includesSource(entry.sourcePaths, file) ||
          entry.module !== modules[0]?.value ||
          taggedEntries.has(value)
        ) {
          errors.push(`${file}: invalid, misplaced or duplicate @serviceId ${value}`);
        }
        taggedEntries.add(value);
      }
      if (tag === "refactor") {
        const entry = entryRefactors.get(value);
        if (
          !entry ||
          !includesSource([...entry.sourcePaths, ...(entry.contracts ?? [])], file) ||
          taggedRefactors.has(value)
        ) {
          errors.push(`${file}: invalid, misplaced or duplicate @refactor ${value}`);
        }
        taggedRefactors.add(value);
      }
      if (tag === "techDebt" && !value) errors.push(`${file}: @techDebt requires a description`);
    }
  }

  for (const id of entries.keys()) {
    if (!taggedEntries.has(id)) errors.push(`${id}: missing source @serviceId`);
  }
  for (const id of entryRefactors.keys()) {
    if (!taggedRefactors.has(id)) errors.push(`${id}: missing source @refactor`);
  }
  return { errors, promptSections, implementationIds: new Set(entries.keys()) };
}

/** Finds documented identifiers that must retain their use-case inventory links. */
function establishedUseCaseDocuments() {
  const directory = "docs/use-cases";
  return readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const id = /^(UC-\d{3,})(?=[-.])/.exec(entry.name)?.[1];
    return entry.isFile() && id && entry.name.endsWith(".md")
      ? [[id, `${directory}/${entry.name}`]]
      : [];
  });
}

/**
 * Validates both inventories and their evidence. In report mode, writes or checks the
 * deterministic Markdown snapshot. Throws on missing files, invalid references or stale output.
 */
async function run(reportMode) {
  const index = JSON.parse(read("PROJECT-INDEX.json"));
  const context = validate(index);
  const { useCaseInventory, statusEvidence, statusReport } = index.projectReporting ?? {};
  if (
    !projectPath(useCaseInventory) ||
    !projectPath(statusEvidence) ||
    !relativeProjectPath(statusReport) ||
    !statusReport.endsWith(".md") ||
    !projectPath(path.posix.dirname(statusReport))
  ) {
    throw new Error("Missing or invalid project reporting paths in PROJECT-INDEX.json");
  }
  const inventory = JSON.parse(read(useCaseInventory));
  const evidence = JSON.parse(read(statusEvidence));
  const errors = [
    ...context.errors,
    ...validateEvidence(evidence),
    ...validateUseCases(inventory, evidence, {
      promptSections: context.promptSections,
      implementationIds: context.implementationIds,
      isDocument,
      establishedDocuments: establishedUseCaseDocuments(),
    }),
  ];
  if (errors.length) throw new Error(errors.join("\n"));

  if (reportMode) {
    const reportPath = path.join(root, statusReport);
    const report = await renderProjectStatus(index, inventory, evidence, reportPath);
    if (reportMode === "--write-report") {
      writeFileSync(reportPath, report);
    } else if (
      !isDocument(statusReport) ||
      read(statusReport).replaceAll("\r\n", "\n") !== report
    ) {
      throw new Error(`Stale project status report: ${statusReport}. Run npm run docs:status.`);
    }
  }
  console.log(
    `Project indexes verified (${index.entries.length} technical entries, ${inventory.entries.length} business use cases).`,
  );
}

module.exports = { validate };

if (require.main === module) {
  run(process.argv[2]).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
