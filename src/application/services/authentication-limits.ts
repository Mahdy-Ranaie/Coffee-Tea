import type { IAuthenticationSecrets } from "@/application/interfaces/authentication-security";
import type { IAuthenticationTransaction } from "@/application/interfaces/session-repository";

/** Builds distinct rate keys without storing the mobile identifier or request source in clear. */
export function authenticationRateKey(
  secrets: IAuthenticationSecrets,
  bucket: string,
  identifier: string,
) {
  return secrets.otpDigest(["authentication-rate", bucket, identifier]);
}

/** Charges up to the fixed limit. Rejected attempts never move the end of the fixed window. */
export async function chargeAuthenticationRate(
  tx: IAuthenticationTransaction,
  key: string,
  at: number,
  windowMs: number,
  limit: number,
) {
  const current = await tx.counter(key);
  const active = current && current.expiresAt > at ? current : undefined;
  if (active && active.count >= limit) return false;
  await tx.saveCounter(key, {
    count: (active?.count ?? 0) + 1,
    expiresAt: active?.expiresAt ?? at + windowMs,
  });
  return true;
}
