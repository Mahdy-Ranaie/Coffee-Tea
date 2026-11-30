const { createInstrumenter } = require("istanbul-lib-instrument");
const { resolve } = require("node:path");

/** Uses identical source locations in the Next.js loader and Vitest pre-transform. */
function instrument(source, path) {
  const instrumenter = createInstrumenter({
    parserPlugins: path.endsWith(".tsx")
      ? ["typescript", "jsx"]
      : /\.m?ts$/.test(path)
        ? ["typescript"]
        : ["importAttributes"],
    coverageVariable: "__VITEST_COVERAGE__",
    coverageGlobalScope: "globalThis",
    coverageGlobalScopeFunc: false,
    produceSourceMap: true,
    compact: false,
  });
  const code = instrumenter.instrumentSync(source, resolve(path).replaceAll("\\", "/"));
  return { code, map: instrumenter.lastSourceMap(), coverage: instrumenter.lastFileCoverage() };
}

/** Returns instrumented TypeScript for the normal Next.js compilation pipeline. */
module.exports = function qaInstrumentationLoader(source) {
  const { code, map } = instrument(source, this.resourcePath);
  this.callback(null, code, map);
};
module.exports.instrument = instrument;
