const { readFileSync, renameSync, writeFileSync } = require("node:fs");
const { join, relative } = require("node:path");

const directory = process.env.PRODUCT_FLOW_QA_COVERAGE_DIRECTORY;

if (directory) {
  if (process.env.PRODUCT_FLOW_QA_TOOL_COVERAGE === "1") {
    const Module = require("node:module");
    const { instrument } = require("./qa-instrument-source.cjs");
    const original = Module._extensions[".cjs"];
    Module._extensions[".cjs"] = (module, filename) => {
      const path = relative(process.cwd(), filename).replaceAll("\\", "/");
      if (!/^scripts\/[^/]+\.cjs$/.test(path) || path.endsWith(".test.cjs"))
        return (original ?? Module._extensions[".js"])(module, filename);
      module._compile(instrument(readFileSync(filename, "utf8"), filename).code, filename);
    };
  }
  const { threadId } = require("node:worker_threads");
  const output = join(directory, `node-${process.pid}-${threadId}.json`);
  /** Publishes only counters so interrupted test servers retain their latest complete sample. */
  function flush() {
    const coverage = globalThis.__VITEST_COVERAGE__;
    if (!coverage || !Object.keys(coverage).length) return;
    writeFileSync(output + ".tmp", JSON.stringify(coverage));
    renameSync(output + ".tmp", output);
  }
  setInterval(flush, 750).unref();
  process.on("exit", flush);
}
