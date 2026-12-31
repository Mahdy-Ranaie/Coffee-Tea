import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isolatedSqlSelected, readIsolatedSqlConfig } from "@/server/config/isolated-sql-server";

const variable = "PRODUCT_FLOW_DB_RUNTIME_URL";
const fixture =
  "sqlserver://ProductFlow_App:test%40password@certificate-host:1433/ProductFlow_Dev_ADR26_Isolated";

afterEach(() => vi.unstubAllEnvs());
beforeEach(() => {
  vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev_ADR26_Isolated");
  vi.stubEnv("PRODUCT_FLOW_ML001_ISOLATED_ACCESS", undefined);
  vi.stubEnv("PRODUCT_FLOW_DB_APP_URL", undefined);
});

describe("isolated SQL Server configuration", () => {
  it("keeps SQL persistence selected when both restricted connection settings are missing", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PRODUCT_FLOW_PERSISTENCE", "sqlserver");
    vi.stubEnv(variable, undefined);
    vi.stubEnv("PRODUCT_FLOW_DB_GUARDED_WRITER_URL", undefined);
    expect(isolatedSqlSelected()).toBe(true);
    expect(() => readIsolatedSqlConfig("runtime")).toThrow(variable);
    expect(() => readIsolatedSqlConfig("guardedWriter")).toThrow(
      "PRODUCT_FLOW_DB_GUARDED_WRITER_URL",
    );
  });

  it("uses the restricted login and forces certificate validation", () => {
    vi.stubEnv(variable, fixture);
    expect(readIsolatedSqlConfig("runtime")).toMatchObject({
      server: "certificate-host",
      port: 1433,
      database: "ProductFlow_Dev_ADR26_Isolated",
      user: "ProductFlow_App",
      password: "test@password",
      options: { encrypt: true, trustServerCertificate: false },
    });
  });

  it("defaults normal execution to the primary target and rejects an isolated URL", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", undefined);
    vi.stubEnv(variable, fixture);
    expect(isolatedSqlSelected()).toBe(true);
    expect(() => readIsolatedSqlConfig("runtime")).toThrow(variable);
    vi.stubEnv(variable, fixture.replace("ProductFlow_Dev_ADR26_Isolated", "ProductFlow_Dev"));
    expect(readIsolatedSqlConfig("runtime")).toMatchObject({
      database: "ProductFlow_Dev",
      options: { encrypt: true, trustServerCertificate: false },
    });
    vi.stubEnv("NODE_ENV", "production");
    expect(isolatedSqlSelected()).toBe(true);
    expect(() => readIsolatedSqlConfig("runtime")).toThrow("requires development mode");
  });

  it("allows fixture composition only in an explicit test harness without SQL settings", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", undefined);
    vi.stubEnv("PRODUCT_FLOW_PERSISTENCE", undefined);
    vi.stubEnv(variable, undefined);
    vi.stubEnv("PRODUCT_FLOW_DB_GUARDED_WRITER_URL", undefined);
    vi.stubEnv("PRODUCT_FLOW_FIXTURE_TESTS", undefined);
    vi.stubEnv("VITEST", undefined);
    expect(isolatedSqlSelected()).toBe(true);
    expect(() => readIsolatedSqlConfig("runtime")).toThrow(variable);
    vi.stubEnv("PRODUCT_FLOW_FIXTURE_TESTS", "1");
    expect(isolatedSqlSelected()).toBe(false);
    vi.stubEnv(variable, fixture);
    expect(isolatedSqlSelected()).toBe(true);
  });

  it("fails closed when the explicit database target is invalid", () => {
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "OtherCatalog");
    expect(isolatedSqlSelected()).toBe(true);
    expect(() => readIsolatedSqlConfig("runtime")).toThrow("Invalid PRODUCT_FLOW_DB_TARGET");
  });

  it("supports Prisma JDBC strings for the named instance and brace-escaped passwords", () => {
    vi.stubEnv(
      variable,
      "sqlserver://certificate-host\\MYSQL;database=ProductFlow_Dev_ADR26_Isolated;schema=dbo;user=ProductFlow_App;password={test;a=b};encrypt=true;trustServerCertificate=false",
    );
    expect(readIsolatedSqlConfig("runtime")).toMatchObject({
      server: "certificate-host",
      password: "test;a=b",
      options: { instanceName: "MYSQL", encrypt: true, trustServerCertificate: false },
    });
  });

  it("keeps primary runtime and guarded executor identities independently restricted", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
    const primary = fixture.replace("_ADR26_Isolated", "");
    const writerVariable = "PRODUCT_FLOW_DB_GUARDED_WRITER_URL";
    vi.stubEnv(variable, primary);
    vi.stubEnv(writerVariable, primary.replace("ProductFlow_App", "ProductFlow_GuardedWriter"));
    expect(readIsolatedSqlConfig("runtime")).toMatchObject({
      database: "ProductFlow_Dev",
      user: "ProductFlow_App",
      options: { encrypt: true, trustServerCertificate: false },
    });
    expect(readIsolatedSqlConfig("guardedWriter")).toMatchObject({
      database: "ProductFlow_Dev",
      user: "ProductFlow_GuardedWriter",
      options: { encrypt: true, trustServerCertificate: false },
    });
    vi.stubEnv(writerVariable, undefined);
    expect(() => readIsolatedSqlConfig("guardedWriter")).toThrow(writerVariable);
  });

  it("rejects owner credentials and swapped application identities on primary development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
    const primary = fixture.replace("_ADR26_Isolated", "");
    const writerVariable = "PRODUCT_FLOW_DB_GUARDED_WRITER_URL";
    const appVariable = "PRODUCT_FLOW_DB_APP_URL";
    vi.stubEnv(variable, primary.replace("ProductFlow_App", "sa"));
    vi.stubEnv(writerVariable, primary.replace("ProductFlow_App", "sa"));
    expect(() => readIsolatedSqlConfig("runtime")).toThrow(variable);
    expect(() => readIsolatedSqlConfig("guardedWriter")).toThrow(writerVariable);
    vi.stubEnv(variable, primary);
    vi.stubEnv(appVariable, primary.replace("ProductFlow_App", "sa"));
    expect(() => readIsolatedSqlConfig("runtime")).toThrow(appVariable);
    vi.stubEnv(appVariable, primary.replace("ProductFlow_App", "ProductFlow_GuardedWriter"));
    expect(() => readIsolatedSqlConfig("runtime")).toThrow(appVariable);
    vi.stubEnv(appVariable, primary);
    expect(readIsolatedSqlConfig("runtime")).toMatchObject({ user: "ProductFlow_App" });
    vi.stubEnv(writerVariable, primary);
    expect(() => readIsolatedSqlConfig("guardedWriter")).toThrow(writerVariable);
    vi.stubEnv(writerVariable, primary.replace("ProductFlow_App", "ProductFlow_GuardedWriter"));
    expect(readIsolatedSqlConfig("guardedWriter")).toMatchObject({
      user: "ProductFlow_GuardedWriter",
    });
  });

  it("rejects the primary development catalog outside development mode", () => {
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => readIsolatedSqlConfig("runtime")).toThrow("requires development mode");
  });

  it("uses one temporary login and URL for both isolated application dependencies", () => {
    vi.stubEnv("NODE_ENV", "development");
    const appVariable = "PRODUCT_FLOW_DB_APP_URL";
    const temporary = fixture.replace("ProductFlow_App", "ProductFlow_ML001_Runtime");
    vi.stubEnv(appVariable, temporary);
    vi.stubEnv(variable, undefined);
    vi.stubEnv("PRODUCT_FLOW_DB_GUARDED_WRITER_URL", undefined);
    expect(() => readIsolatedSqlConfig("runtime")).toThrow(variable);
    vi.stubEnv("PRODUCT_FLOW_ML001_ISOLATED_ACCESS", "1");
    expect(readIsolatedSqlConfig("runtime")).toMatchObject({
      user: "ProductFlow_ML001_Runtime",
      options: { encrypt: true, trustServerCertificate: false },
    });
    expect(readIsolatedSqlConfig("guardedWriter")).toEqual(readIsolatedSqlConfig("runtime"));
    vi.stubEnv(appVariable, temporary.replace("ML001_Runtime", "ML001_GuardedWriter"));
    expect(() => readIsolatedSqlConfig("guardedWriter")).toThrow(appVariable);
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
    expect(() => readIsolatedSqlConfig("runtime")).toThrow("requires isolated");
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev_ADR26_Isolated");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => readIsolatedSqlConfig("runtime")).toThrow("requires isolated");
  });

  it.each([
    fixture.replace("ProductFlow_App:", "sa:"),
    fixture.replace("ProductFlow_Dev_ADR26_Isolated", "ProductFlow_Dev"),
    fixture + "?trustServerCertificate=true",
  ])("rejects a target, identity or TLS override with a sanitized error", (value) => {
    vi.stubEnv(variable, value);
    expect(() => readIsolatedSqlConfig("runtime")).toThrow(
      "Invalid isolated application target or identity in PRODUCT_FLOW_DB_RUNTIME_URL.",
    );
  });
});
