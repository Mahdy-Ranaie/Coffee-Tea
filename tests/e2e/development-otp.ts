import { readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import type { OtpPurpose } from "@/application/interfaces/session-repository";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Reads only the isolated mailbox record for the test browser's HttpOnly challenge. */
export async function readDevelopmentOtp(page: Page, purpose: OtpPurpose) {
  const name = "pf-otp-" + purpose;
  const token = (await page.context().cookies()).find((cookie) => cookie.name === name)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error("Challenge cookie is missing.");
  const file = join(process.cwd(), "data", "runtime", "auth-otp", "playwright", token + ".json");
  const message = JSON.parse(await readFile(file, "utf8")) as { purpose: OtpPurpose; code: string };
  if (message.purpose !== purpose || !/^\d{6}$/.test(message.code))
    throw new Error("Unexpected mailbox record.");
  await unlink(file);
  return message.code;
}
