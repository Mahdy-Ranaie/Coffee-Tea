const { spawnSync } = require("node:child_process");
const { mkdirSync, readdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..");
const checks = {};
const tests = [];

/** Runs a repository command and records its actual exit status. */
function run(name, executable, args, env = process.env) {
  const command = spawnSync(executable, args, {
    cwd: root,
    env,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (command.stdout) process.stdout.write(command.stdout);
  if (command.stderr) process.stderr.write(command.stderr);
  const status = command.status === 0 ? "PASSED" : "FAILED";
  checks[name] = {
    status,
    evidence:
      name +
      (command.status === null
        ? " did not complete."
        : " exited with code " + command.status + "."),
  };
  return command;
}

/** Runs an existing npm script with the same Node installation. */
function npm(name, env = process.env) {
  const cli = process.env.npm_execpath;
  if (!cli) throw new Error("Run this command through npm.");
  return run(name, process.execPath, [cli, "run", name], env);
}

/** Verifies domain and application dependency direction without loading server adapters. */
function reviewArchitecture() {
  const boundary =
    /(?:from\s+|import\s*\()["'](?:@\/(?:infrastructure|server|app|features)|(?:\.\.\/)+(?:infrastructure|server|app|features))\//;
  let scanned = 0;
  const faults = [];
  for (const layer of ["domain", "application"]) {
    const directory = join(root, "src", layer);
    for (const file of readdirSync(directory, { recursive: true }).filter((file) =>
      file.endsWith(".ts"),
    )) {
      scanned++;
      if (boundary.test(readFileSync(join(directory, file), "utf8"))) faults.push(file);
    }
  }
  return {
    status: faults.length ? "FAILED" : "PASSED",
    evidence: faults.length
      ? "Layer-direction violations in " + faults.join(", ") + "."
      : "Checked " +
        scanned +
        " domain and application source files for inward dependency direction.",
  };
}

/** Publishes a local machine-readable check record for the consolidated report. */
function execute() {
  const branch =
    spawnSync("git", ["branch", "--show-current"], {
      cwd: root,
      encoding: "utf8",
    }).stdout.trim() ||
    process.env.GITHUB_HEAD_REF ||
    process.env.GITHUB_REF_NAME ||
    "detached HEAD";
  const commit = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).stdout.trim();
  const requestedBase = process.env.GITHUB_BASE_REF ?? process.env.GITHUB_REF_NAME;
  const base = requestedBase === "main" ? "origin/main" : "origin/develop";
  const ancestry = spawnSync("git", ["merge-base", "--is-ancestor", base, "HEAD"], {
    cwd: root,
  });
  checks.baseline = {
    status: ancestry.status === 0 ? "PASSED" : "NEEDS_REVIEW",
    evidence:
      ancestry.status === 0
        ? "The checkout contains the recorded " + base + " tip."
        : "Could not verify the recorded " + base + " tip is integrated.",
  };
  checks.architecture = reviewArchitecture();
  for (const name of [
    "format:check",
    "lint",
    "typecheck",
    "test:check",
    "docs:check",
    "docs:code:check",
  ])
    npm(name);
  checks.documents = checks["docs:check"];
  for (const path of ["scripts/project-status.test.cjs", "scripts/test-report.test.cjs"]) {
    const tooling = run("Node tooling " + path, process.execPath, ["--test", path]);
    for (const [, outcome, title] of (tooling.stdout ?? "").matchAll(
      /^(ok|not ok) \d+ - (.+)$/gm,
    )) {
      tests.push({ path, title, status: outcome === "ok" ? "PASSED" : "FAILED" });
    }
  }
  run("git diff --check", "git", ["diff", "--check"]);
  const build = npm("build", {
    ...process.env,
    PRODUCT_FLOW_QA_TOOL_COVERAGE: "0",
    PRODUCT_FLOW_STANDALONE: "1",
  });
  if (build.status === 0) {
    const artifacts = npm("auth:check-build");
    checks.build = {
      status: artifacts.status === 0 ? "PASSED" : "FAILED",
      evidence:
        artifacts.status === 0
          ? artifacts.stdout.trim().split(/\r?\n/).at(-1)
          : "Next.js compiled. Fixture isolation check failed.",
    };
  }
  mkdirSync(join(root, ".cache"), { recursive: true });
  writeFileSync(
    join(root, ".cache", "qa-quality-checks.json"),
    JSON.stringify({
      baseline: "Inspected branch `" + branch + "` at `" + commit + "`.",
      checks,
      tests,
    }),
  );
  if (Object.values(checks).some(({ status }) => status !== "PASSED")) process.exitCode = 1;
}

execute();
