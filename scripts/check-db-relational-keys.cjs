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

if (require.main === module) {
  const result = inspect(
    readFileSync(resolve(__dirname, "../docs/database/schema.prisma"), "utf8"),
  );
  if (result.models !== 41) throw new Error("Unexpected DB-001 model count.");
  console.log(
    result.models + " INT IDENTITY primary keys; " + result.relationships + " INT foreign keys.",
  );
}

module.exports = { inspect };
