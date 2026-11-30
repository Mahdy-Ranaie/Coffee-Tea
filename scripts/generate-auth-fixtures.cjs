const { randomBytes, randomUUID } = require("node:crypto");
const { mkdir, readFile, rename, rm, rmdir, writeFile } = require("node:fs/promises");
const { join, resolve } = require("node:path");
const { argon2id, hash, verify } = require("argon2");
const passwordPolicy = require("../src/infrastructure/authentication/password-policy.json");

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Reads a local JSON fixture without sending its contents to logs. */
async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

/** Writes private JSON through a temporary sibling and replaces the destination atomically. */
async function writePrivateJson(path, value) {
  const temporary = path + "." + randomUUID();
  try {
    await writeFile(temporary, JSON.stringify(value, null, 2) + "\n", {
      mode: 0o600,
      flag: "wx",
    });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

/** Confirms an existing inventory still matches the account seed and its stored hashes. */
async function matchesSeed(accounts, inventory, credentials) {
  if (
    inventory.generation !== credentials.generation ||
    inventory.accounts?.length !== accounts.length ||
    credentials.credentials?.length !==
      accounts.filter(({ status }) => status !== "PENDING_ACTIVATION").length
  )
    return false;
  const hashes = new Map(credentials.credentials.map((row) => [row.id, row]));
  for (const [index, account] of accounts.entries()) {
    const saved = inventory.accounts[index];
    const encoded = hashes.get(account.id);
    if (
      saved.id !== account.id ||
      saved.mobile !== account.mobile ||
      saved.status !== account.status
    )
      return false;
    if (account.status === "PENDING_ACTIVATION") {
      if (saved.password !== undefined || encoded) return false;
    } else if (
      !encoded ||
      encoded.mobile !== account.mobile ||
      typeof encoded.hash !== "string" ||
      !encoded.hash.startsWith("$argon2id$") ||
      !(await verify(encoded.hash, saved.password))
    ) {
      return false;
    }
  }
  return true;
}

/** Generates a private fixture pair once, or replaces it explicitly for the next app restart. */
async function generateAuthFixtures(root, profile = "manual", reset = false) {
  if (!["manual", "playwright"].includes(profile)) throw new Error("Invalid fixture profile.");
  const seed = join(root, "data", "mock");
  const inputs = ["users.json", "roles.json", "account-types.json", "seller-allocations.json"];
  const [accounts, roles, types, allocations] = await Promise.all(
    inputs.map((file) => readJson(join(seed, file))),
  );
  const local = join(root, "data", "local", ...(profile === "manual" ? [] : [profile]));
  await mkdir(local, { recursive: true, mode: 0o700 });
  const lock = join(local, ".initializing");
  try {
    await mkdir(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error("Local fixture initialization is already in progress.");
  }
  try {
    return await writeFixturePair(local, { accounts, roles, types, allocations }, reset);
  } finally {
    await rmdir(lock);
  }
}

/** Publishes a matched inventory and hash pair while the selected local profile is locked. */
async function writeFixturePair(local, { accounts, roles, types, allocations }, reset) {
  const inventoryPath = join(local, "manual-login-accounts.json");
  const hashesPath = join(local, "synthetic-password-hashes.json");
  if (!reset) {
    const existing = await Promise.allSettled([readJson(inventoryPath), readJson(hashesPath)]);
    if (!existing.every((entry) => entry.status === "rejected" && entry.reason.code === "ENOENT")) {
      try {
        if (
          existing.every(({ status }) => status === "fulfilled") &&
          (await matchesSeed(accounts, existing[0].value, existing[1].value))
        )
          return accounts.length;
      } catch {
        // A malformed local pair requires the same explicit reset as a stale pair.
      }
      throw new Error(
        "Local fixture files are incomplete or stale. Use --reset to regenerate them.",
      );
    }
  }
  const generation = randomUUID();
  const credentials = [];
  const inventory = [];
  for (const account of accounts) {
    const classification = types.find(({ id }) => id === account.accountTypeId).code;
    const password =
      account.status === "PENDING_ACTIVATION" ? undefined : randomBytes(18).toString("base64url");
    if (password) {
      credentials.push({
        id: account.id,
        mobile: account.mobile,
        hash: await hash(password, { ...passwordPolicy, type: argon2id }),
      });
    }
    inventory.push({
      id: account.id,
      name: account.name,
      mobile: account.mobile,
      classification,
      roles: account.roleIds.map((roleId) => roles.find(({ id }) => id === roleId).code),
      protectAsSuperAdmin: account.isSuperAdmin,
      status: account.status,
      password,
      expectedLogin: account.status === "ACTIVE" ? "allowed" : "denied",
      expectedArea:
        account.status === "ACTIVE" ? "/" + classification.toLowerCase() + "/dashboard" : null,
      customerId: account.customerId,
      initialAllocationIds: allocations
        .filter(({ sellerId }) => sellerId === account.id)
        .map(({ id }) => id),
    });
  }
  await writePrivateJson(inventoryPath, { generation, accounts: inventory });
  await writePrivateJson(hashesPath, { generation, credentials });
  return accounts.length;
}

module.exports = { generateAuthFixtures };

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.some((argument) => !["--reset", "--profile=playwright"].includes(argument))) {
    console.error("Usage: npm run auth:fixtures -- [--reset]");
    process.exitCode = 1;
  } else {
    const profile = args.includes("--profile=playwright") ? "playwright" : "manual";
    generateAuthFixtures(resolve(__dirname, ".."), profile, args.includes("--reset"))
      .then((count) =>
        console.log("Local synthetic account inventory ready (" + count + " accounts)."),
      )
      .catch((error) => {
        console.error(
          error.message.startsWith("Local fixture")
            ? error.message
            : "Could not prepare local synthetic credentials.",
        );
        process.exitCode = 1;
      });
  }
}
