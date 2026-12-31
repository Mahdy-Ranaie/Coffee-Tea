const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

/** Checks physical keys in the checked-in, line-oriented Prisma SQL Server draft. */
function inspect(schema) {
  const models = new Map(
    [...schema.matchAll(/^model\s+(\w+)\s*\{\s*\r?\n([\s\S]*?)^\}/gm)].map(([, name, block]) => [
      name,
      block.split(/\r?\n/).map((line) => line.trim()),
    ]),
  );
  const keys = new Map();
  for (const [name, lines] of models) {
    const primary = lines.filter((line) => /(?:^@@id\(|\s@id\b)/.test(line));
    const key = primary[0]?.match(/^(\w+)\s+Int\s+.*@id\b.*@default\(autoincrement\(\)\)/);
    if (primary.length !== 1 || !key || /@db\.(?!Int\b)/.test(primary[0]))
      throw new Error(name + " must have one INT IDENTITY primary key.");
    keys.set(name, key[1]);
  }
  let relationships = 0;
  for (const [name, lines] of models) {
    for (const line of lines.filter(
      (value) => /\bfields\s*:/.test(value) && !value.startsWith("//"),
    )) {
      const relation = line.match(
        /^\w+\s+(\w+)(\?)?\s+@relation\(.*fields:\s*\[(\w+)\],\s*references:\s*\[(\w+)\]/,
      );
      if (!relation) throw new Error(name + " has an unsupported foreign key declaration.");
      const [, target, optional, local, reference] = relation;
      const scalar = lines.find((value) => value.startsWith(local + " "));
      const integer = new RegExp("^" + local + "\\s+Int" + (optional ? "\\?" : "") + "(?:\\s|$)");
      if (
        keys.get(target) !== reference ||
        !scalar ||
        !integer.test(scalar) ||
        /@db\.(?!Int\b)/.test(scalar)
      )
        throw new Error(name + "." + local + " must use INT and reference an integer primary key.");
      relationships++;
    }
  }
  return { models: models.size, relationships };
}

/**
 * Projects the current model onto the frozen DB-001 inventory for its generator.
 * @param {string} schema - The line-oriented checked-in Prisma model.
 * @returns {string} Schema containing only the original DB-001 model and fields.
 */
function initialSchema(schema) {
  return schema
    .replace(/^  title(?:Fa|En) String\? @db\.NVarChar\(160\) @map\("title_(?:fa|en)"\)\r?\n/gm, "")
    .replace(
      /^(  trustedAction_accountTypeRef .*)$/m,
      '$1\n  menu_accountTypeRef Menu[] @relation("Menu_accountTypeRef")',
    )
    .replace(
      /^(model Menu \{\r?\n)([\s\S]*?)(^\})/gm,
      (_, opening, body, closing) =>
        opening +
        body
          .replace(/^(  parentId .*)$/m, '$1\n  accountTypeId Int @map("account_type_id")')
          .replace(
            /^(  parentRef .*)$/m,
            '$1\n  accountTypeRef AccountType @relation("Menu_accountTypeRef", fields: [accountTypeId], references: [id], onDelete: NoAction, onUpdate: NoAction)',
          )
          .replace(/^(  @@index\(\[parentId\]\))$/m, "$1\n  @@index([accountTypeId])") +
        closing,
    )
    .replace(
      /^  statusId Int @default\(1\) @map\("status_id"\)$/m,
      "  active Boolean @default(true)",
    )
    .replace(/^model GuardedOperationReceipt \{\r?\n[\s\S]*?^\}\r?\n/gm, "")
    .replace(
      /^(model RecoveryGrant \{\r?\n)([\s\S]*?)(^\})/gm,
      (_, opening, body, closing) =>
        opening +
        body.replace(
          /^  (?:challengeId|challengeRef|bindingHash|bindingKeyVersion)\b[^\r\n]*\r?\n/gm,
          "",
        ) +
        closing,
    )
    .replace(/^  recoveryGrants RecoveryGrant\[\][^\r\n]*\r?\n/gm, "");
}

if (require.main === module) {
  const result = inspect(
    readFileSync(resolve(__dirname, "../docs/database/schema.prisma"), "utf8"),
  );
  if (result.models !== 42 || result.relationships !== 72)
    throw new Error("Unexpected post-0017 model or foreign key count.");
  console.log(
    result.models + " INT IDENTITY primary keys; " + result.relationships + " INT foreign keys.",
  );
}

module.exports = { inspect, initialSchema };
