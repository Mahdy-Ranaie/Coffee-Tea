import type { AccountAdminRow, AccountQuery } from "@/application/dto/provisioning";
import type { ProvisioningPurpose } from "@/application/interfaces/account-provisioning-repository";
import type { ProvisioningAdminAction } from "@/application/validation/provisioning";
import { gridSearchParams } from "@/lib/data-grid-url";
import type { GridPage } from "@/types/data-grid";

type Transport<T> = { ok: true; data: T } | { ok: false; error: { code: string } };
const staffEndpoint = "/api/v1/staff/accounts/";
export const provisioningGridKey = ["account-provisioning"];

/** Requests one private page of current account rows or assignable staff roles. */
export async function fetchAccounts(
  view: "list" | "roles",
  query: AccountQuery,
  signal: AbortSignal,
) {
  const response = await fetch(staffEndpoint + view + "?" + gridSearchParams(query), {
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Account list unavailable.");
  const result = (await response.json()) as Transport<GridPage<AccountAdminRow>>;
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
}

/** Sends a private JSON change and leaves credential and proof management to HttpOnly cookies. */
async function post<T>(url: string, input: unknown): Promise<Transport<T>> {
  try {
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    return (await response.json()) as Transport<T>;
  } catch {
    return { ok: false, error: { code: "UNAVAILABLE" } };
  }
}

/** Sends an onboarding step to the endpoint for the displayed purpose. */
export function onboardingStep(
  purpose: ProvisioningPurpose,
  step: "request" | "verify" | "complete",
  input: unknown,
) {
  return post<{ resendSeconds?: number; destination?: string }>(
    "/api/v1/provisioning/" + purpose + "/" + step,
    input,
  );
}

/** Sends one previously confirmed account administration operation. */
export async function changeAccount(action: ProvisioningAdminAction, input: unknown) {
  const result = await post<{ id: number }>(staffEndpoint + action, input);
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
}
