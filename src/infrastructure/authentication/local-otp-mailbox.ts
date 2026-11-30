import "server-only";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { IOtpDelivery } from "@/application/interfaces/authentication-security";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Writes codes to a local operator mailbox. Composition supplies this adapter only in enabled development. */
export function createLocalOtpMailbox(directory: string): IOtpDelivery {
  return {
    async send({ id, purpose, code, expiresAt }) {
      if (process.env.NODE_ENV !== "development" || !/^[A-Za-z0-9_-]{43}$/.test(id))
        throw new Error("Local OTP delivery unavailable.");
      await mkdir(directory, { mode: 0o700, recursive: true });
      const file = join(directory, id + ".json");
      await writeFile(file, JSON.stringify({ purpose, code, expiresAt }), {
        mode: 0o600,
        flag: "wx",
      });
      setTimeout(
        () => {
          void unlink(file).catch(() => undefined);
        },
        Math.max(0, expiresAt - Date.now()),
      ).unref();
    },
  };
}
