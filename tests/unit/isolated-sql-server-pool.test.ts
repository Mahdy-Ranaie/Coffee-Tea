import { afterEach, expect, it, vi } from "vitest";

// A synthetic SQL adapter verifies the composition boundary without connecting to a database.
const { connections } = vi.hoisted(() => ({ connections: [] as string[] }));
vi.mock("@prisma/adapter-mssql", () => ({
  PrismaMssql: class {
    constructor(readonly config: { user: string; database: string }) {}
  },
}));
vi.mock("@prisma/client", () => ({
  PrismaClient: class {
    constructor(
      private readonly options: { adapter: { config: { user: string; database: string } } },
    ) {
      connections.push(options.adapter.config.user);
    }
    async $queryRaw() {
      const config = this.options.adapter.config;
      return [
        {
          instance_ok: 1,
          database_name: config.database,
          login_name: config.user,
          user_name: config.user,
          transport: "TCP",
        },
      ];
    }
    async $disconnect() {}
  },
}));

afterEach(() => vi.unstubAllEnvs());

it("reuses separate primary runtime and guarded executor pools without falling back to owner credentials", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
  vi.stubEnv("PRODUCT_FLOW_ML001_ISOLATED_ACCESS", undefined);
  vi.stubEnv("PRODUCT_FLOW_DB_APP_URL", undefined);
  vi.stubEnv("PRODUCT_FLOW_DB_CA_FILE", undefined);
  const runtime = "sqlserver://ProductFlow_App:synthetic@certificate-host:1433/ProductFlow_Dev";
  vi.stubEnv("PRODUCT_FLOW_DB_RUNTIME_URL", runtime);
  vi.stubEnv("PRODUCT_FLOW_DB_GUARDED_WRITER_URL", runtime.replace("ProductFlow_App", "sa"));
  const composition = await import("@/server/composition/isolated-sql-server");
  const reader = await composition.getIsolatedRuntimeSql();
  await expect(composition.getIsolatedGuardedSql()).rejects.toThrow(
    "PRODUCT_FLOW_DB_GUARDED_WRITER_URL",
  );
  expect(connections).toEqual(["ProductFlow_App"]);
  vi.stubEnv(
    "PRODUCT_FLOW_DB_GUARDED_WRITER_URL",
    runtime.replace("ProductFlow_App", "ProductFlow_GuardedWriter"),
  );
  const writer = await composition.getIsolatedGuardedSql();
  expect(writer).not.toBe(reader);
  expect(await composition.getIsolatedRuntimeSql()).toBe(reader);
  expect(await composition.getIsolatedGuardedSql()).toBe(writer);
  expect(connections).toEqual(["ProductFlow_App", "ProductFlow_GuardedWriter"]);
});
