import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { localizedTitleInputSchema } from "@/application/validation/localized-titles";
import mapping from "../../docs/database/MULTILINGUAL-DATA-001-MAPPING.json";
import inventory from "../../docs/database/ENTITY-INVENTORY.json";

it("keeps all proposed values normalized with unique stable identities and null preconditions", () => {
  const rows = mapping.rows;
  const baseline = readFileSync("docs/database/ssms/04-verify-physical-and-seed.sql", "utf8");
  const seedRows = new Map(
    baseline.split(/\r?\n/).flatMap((line) => {
      const key = /Seed row differs: ([a-z_]+)\.(\d+)\./.exec(line);
      return key ? [[`${key[1]}:${key[2]}`, line] as const] : [];
    }),
  );
  const bytes = readFileSync("docs/database/MULTILINGUAL-DATA-001-MAPPING.json");
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  expect(Buffer.from(decoded, "utf8")).toEqual(bytes);
  expect(JSON.parse(decoded)).toEqual(mapping);
  expect(rows).toHaveLength(132);
  expect(new Set(rows.map(({ table, id }) => `${table}:${id}`)).size).toBe(rows.length);
  expect(new Set([...rows.map(({ table }) => table), ...mapping.emptyTables])).toEqual(
    new Set(inventory.multilingualTitles.tables),
  );
  expect(rows.filter(({ ownerReview }) => ownerReview)).toHaveLength(15);
  for (const row of rows) {
    const { table, id, titleFa, titleEn, existingValue, expectedTitleFa, expectedTitleEn } = row;
    expect(Number.isInteger(id) && id > 0).toBe(true);
    expect(localizedTitleInputSchema.parse({ titleFa, titleEn })).toEqual({ titleFa, titleEn });
    expect(titleFa).toMatch(/\p{Script=Arabic}/u);
    expect(titleFa).not.toMatch(/[?\uFFFD]/u);
    expect(titleEn).toBe(titleEn.toLowerCase());
    expect(existingValue).toBeTruthy();
    const seedRow = seedRows.get(`${table}:${id}`);
    const labelColumn = ["products", "product_variants", "menu_types", "permission_types"].includes(
      table,
    )
      ? "name"
      : ["roles", "product_categories", "units", "permissions"].includes(table)
        ? "label"
        : "code";
    expect(seedRow).toContain(`[${labelColumn}]) = CONVERT(varbinary(max), N'${existingValue}')`);
    if ("code" in row) {
      const codeColumn = table === "product_variants" ? "sku" : "code";
      expect(seedRow).toContain(`[${codeColumn}]) = CONVERT(varbinary(max), N'${row.code}')`);
    }
    expect(expectedTitleFa).toBeNull();
    expect(expectedTitleEn).toBeNull();
  }
});
