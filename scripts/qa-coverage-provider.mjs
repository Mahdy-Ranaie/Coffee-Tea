import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import istanbul from "@vitest/coverage-istanbul";
import loader from "./qa-instrument-source.cjs";

/** Adds counters collected from the isolated Next.js and browser processes to the Vitest report. */
const combinedCoverageProvider = {
  ...istanbul,
  async getProvider() {
    const provider = await istanbul.getProvider();
    provider.onFileTransform = () => undefined;
    provider.generateCoverage = async ({ allTestsRun }) => {
      const coverage = provider.createCoverageMap();
      await provider.readCoverageFiles({
        onDebug: { enabled: false },
        onFileRead: (result) => coverage.merge(result),
        onFinished: () => undefined,
      });
      const directory = process.env.PRODUCT_FLOW_QA_COVERAGE_DIRECTORY;
      const files = (await readdir(directory)).filter((file) => file.endsWith(".json"));
      if (
        !files.some((file) => file.startsWith("browser-")) ||
        !files.some((file) => file.startsWith("node-"))
      )
        throw new Error("Combined coverage requires counters from both the browser and Node runs.");
      for (const file of files) {
        const snapshot = JSON.parse(await readFile(join(directory, file), "utf8"));
        for (const result of Array.isArray(snapshot) ? snapshot : [snapshot])
          coverage.merge(result);
      }
      if (allTestsRun) {
        for (const path of await provider.getUntestedFiles(coverage.files())) {
          const source = await readFile(path, "utf8");
          coverage.addFileCoverage(loader.instrument(source, path).coverage);
        }
      }
      coverage.filter((file) => provider.isIncluded(file));
      return coverage;
    };
    return provider;
  },
};

export default combinedCoverageProvider;
