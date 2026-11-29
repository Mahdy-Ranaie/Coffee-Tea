/**
 * Verifies the project index and its references to source documentation.
 * @module development-workflow
 */

const { existsSync, readdirSync, readFileSync } = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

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

/** Resolves literal, repository-relative paths used by the index on every supported platform. */
function projectPath(file) {
  return (
    typeof file === "string" &&
    file !== "." &&
    file !== ".." &&
    path.posix.normalize(file) === file &&
    !file.startsWith("../") &&
    !/[:\\]/.test(file) &&
    !path.posix.isAbsolute(file) &&
    existsSync(path.join(root, file))
  );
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
  return errors;
}

const index = JSON.parse(read("PROJECT-INDEX.json"));
const errors = validate(index);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Project index verified (${index.entries.length} entries).`);
}
