const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { inspect, initialSchema } = require("./check-db-relational-keys.cjs");

const schema = readFileSync(join(__dirname, "../docs/database/schema.prisma"), "utf8");

test("validates the post-0017 and frozen DB-001 physical key inventories", () => {
  const baseline = initialSchema(schema);
  assert.deepEqual(inspect(schema), { models: 42, relationships: 72 });
  assert.deepEqual(inspect(baseline), { models: 41, relationships: 72 });
  assert.match(baseline, /model Menu \{[^}]*accountTypeId Int @map\("account_type_id"\)/);
  assert.match(baseline, /model Menu \{[^}]*@@index\(\[accountTypeId\]\)/);
  assert.match(baseline, /model User \{[^}]*status String @db\.NVarChar\(24\)/);
  assert.match(baseline, /model Customer \{[^}]*active Boolean @default\(true\)/);
});

test("rejects string foreign keys, alternate key references and nonidentity primary keys", () => {
  assert.throws(
    () => inspect(schema.replace("categoryId Int ", "categoryId String ")),
    /Product.categoryId/,
  );
  assert.throws(
    () =>
      inspect(
        schema.replace(
          "fields: [categoryId], references: [id]",
          "fields: [categoryId], references: [code]",
        ),
      ),
    /Product.categoryId/,
  );
  assert.throws(
    () => inspect(schema.replace("id Int @id @default(autoincrement())", "id Int @id")),
    /IDENTITY/,
  );
});
