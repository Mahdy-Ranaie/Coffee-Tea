import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Prisma } from "@prisma/client";
import { expect, it } from "vitest";
import inventory from "../../docs/database/ENTITY-INVENTORY.json";
import packageManifest from "../../package.json";

it("uses the pinned generated Prisma client with all approved optional title mappings", () => {
  expect(Prisma.prismaVersion.client).toBe(packageManifest.dependencies["@prisma/client"]);
  const titleModels = Prisma.dmmf.datamodel.models.filter(({ fields }) =>
    fields.some(({ name }) => name === "titleFa" || name === "titleEn"),
  );
  expect(titleModels.map(({ dbName }) => dbName).sort()).toEqual(
    [...inventory.multilingualTitles.tables].sort(),
  );
  const generatedSchemaPath = createRequire(import.meta.url).resolve(
    ".prisma/client/schema.prisma",
  );
  const generatedModels = readFileSync(generatedSchemaPath, "utf8").split(/^model /m);
  for (const { name, fields } of titleModels) {
    const model = generatedModels.find((block) => block.startsWith(`${name} `));
    for (const [field, column] of [
      ["titleFa", "title_fa"],
      ["titleEn", "title_en"],
    ] as const) {
      expect(fields.find(({ name }) => name === field)).toMatchObject({
        dbName: column,
        type: "String",
      });
      const declaration = model
        ?.split(/\r?\n/)
        .find((line) => line.trimStart().startsWith(`${field} `));
      expect(declaration).toMatch(/^\s*\w+\s+String\?\s/);
      expect(declaration).toContain("@db.NVarChar(160)");
      expect(declaration).toContain(`@map("${column}")`);
    }
  }
});

it("adds exactly the approved nullable title pair to each mapped table", () => {
  const path = `docs/database/migrations/${inventory.multilingualTitles.migration}/migration.sql`;
  const sql = readFileSync(path, "utf8");
  const schema = readFileSync("docs/database/schema.prisma", "utf8");
  const ddl = [
    ...sql.matchAll(
      /^    ALTER TABLE dbo\.\[([a-z_]+)\] ADD \[title_fa\] NVARCHAR\(160\) NULL, \[title_en\] NVARCHAR\(160\) NULL;$/gm,
    ),
  ];
  expect(ddl.map(([, table]) => table)).toEqual(inventory.multilingualTitles.tables);
  expect(inventory.multilingualTitles.tables).toHaveLength(12);
  expect(sql.match(/ALTER TABLE/g)).toHaveLength(12);
  for (const table of inventory.multilingualTitles.tables) {
    const model = schema.split(/^model /m).find((block) => block.includes(`@@map("${table}")`));
    expect(model).toContain('titleFa String? @db.NVarChar(160) @map("title_fa")');
    expect(model).toContain('titleEn String? @db.NVarChar(160) @map("title_en")');
  }
  expect(sql).toMatch(/BEGIN CATCH\s+IF XACT_STATE\(\) <> 0 ROLLBACK TRANSACTION;\s+THROW;/);
  const manifest: { files: { path: string; sha256: string }[] } = JSON.parse(
    readFileSync("docs/database/ssms/multilingual/CHECKSUMS.json", "utf8"),
  );
  expect(manifest.files.map(({ path }) => path)).toContain(path);
  for (const artifact of manifest.files) {
    expect(createHash("sha256").update(readFileSync(artifact.path)).digest("hex")).toBe(
      artifact.sha256,
    );
  }
});
