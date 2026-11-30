import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { AccountStatus } from "@/domain/entities/account";
import type { AccountFixture } from "@/infrastructure/persistence/repositories/json/account-repositories";
import passwordPolicy from "./password-policy.json";

const profile = z.enum(["manual", "playwright"]).default("manual");
const phcPrefix = `$argon2id$v=19$m=${passwordPolicy.memoryCost},t=${passwordPolicy.timeCost},p=${passwordPolicy.parallelism}$`;
const credentialFile = z.strictObject({
  generation: z.uuid(),
  credentials: z.array(
    z.strictObject({
      id: z.number().int().positive(),
      mobile: z.string(),
      hash: z
        .string()
        .startsWith(phcPrefix)
        .refine((hash) =>
          /^[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/.test(hash.slice(phcPrefix.length)),
        ),
    }),
  ),
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Loads only local Argon2id hashes and rejects missing, duplicate or misplaced seed credentials. */
export async function loadSyntheticCredentialHashes(
  localRoot: string,
  selectedProfile: string | undefined,
  accounts: readonly AccountFixture[],
) {
  const directory = profile.parse(selectedProfile);
  const path = join(
    localRoot,
    directory === "manual" ? "" : directory,
    "synthetic-password-hashes.json",
  );
  const file = credentialFile.parse(JSON.parse(await readFile(path, "utf8")));
  const expected = new Map(
    accounts
      .filter(({ status }) => status !== AccountStatus.PENDING_ACTIVATION)
      .map(({ id, mobile }) => [id, mobile]),
  );
  const hashes = new Map<number, string>();
  for (const { id, mobile, hash } of file.credentials) {
    if (expected.get(id) !== mobile || hashes.has(id))
      throw new Error("Invalid synthetic credential mapping.");
    hashes.set(id, hash);
  }
  if (hashes.size !== expected.size) throw new Error("Incomplete synthetic credential mapping.");
  return hashes;
}
