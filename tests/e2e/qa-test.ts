import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { test as base, type BrowserContext } from "@playwright/test";

type Counters = Record<string, object>;
type BrowserCounters = { id: string; coverage?: Counters };
type CoverageWindow = Window & {
  __VITEST_COVERAGE__?: Counters;
  __productFlowSnapshot?: () => BrowserCounters;
  __productFlowSave?: (snapshot: BrowserCounters) => Promise<void>;
};

/** Saves the latest counters from each document, including ones navigated away from. */
async function collectBrowserCoverage(context: BrowserContext, directory: string) {
  const snapshots = new Map<string, Counters>();
  const save = ({ id, coverage }: BrowserCounters) => {
    if (coverage) snapshots.set(id, coverage);
  };
  await context.exposeBinding("__productFlowSave", (_source, snapshot: BrowserCounters) =>
    save(snapshot),
  );
  await context.addInitScript(() => {
    if (location.hostname !== "127.0.0.1" || window.top !== window) return;
    const target = window as CoverageWindow;
    const id = crypto.randomUUID();
    target.__productFlowSnapshot = () => ({ id, coverage: target.__VITEST_COVERAGE__ });
    const capture = () => {
      const current = target.__productFlowSnapshot?.();
      if (current?.coverage) void target.__productFlowSave?.(current).catch(() => undefined);
    };
    addEventListener("pagehide", capture);
    setInterval(capture, 500);
  });
  const close = context.close.bind(context);
  context.close = async (options) => {
    try {
      for (const page of context.pages()) {
        const snapshot = await page
          .evaluate(() => (window as CoverageWindow).__productFlowSnapshot?.())
          .catch(() => undefined);
        if (snapshot) save(snapshot);
      }
      if (snapshots.size) {
        await mkdir(directory, { recursive: true });
        await writeFile(
          join(directory, "browser-" + randomUUID() + ".json"),
          JSON.stringify([...snapshots.values()]),
        );
      }
    } finally {
      await close(options);
    }
  };
}

export const test = base.extend<object, object>({
  browser: [
    async ({ browser }, runFixture) => {
      const directory = process.env.PRODUCT_FLOW_QA_COVERAGE_DIRECTORY;
      if (!directory) {
        await runFixture(browser);
        return;
      }
      const original = browser.newContext;
      browser.newContext = async (options) => {
        const context = await original.call(browser, options);
        await collectBrowserCoverage(context, directory);
        return context;
      };
      try {
        await runFixture(browser);
      } finally {
        browser.newContext = original;
      }
    },
    { scope: "worker" },
  ],
});

export { expect } from "@playwright/test";
