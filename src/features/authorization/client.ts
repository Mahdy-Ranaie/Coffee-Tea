import type {
  AuthorizationQuery,
  AuthorizationRow,
  AuthorizationGridView,
} from "@/application/dto/authorization";
import type { AuthorizationMutation } from "@/application/validation/authorization";
import { gridSearchParams } from "@/lib/data-grid-url";
import type { ApiResult } from "@/types/api";
import type { GridPage } from "@/types/data-grid";

export const authorizationQueryKey = ["authorization"];
const endpoint = "/api/v1/staff/authorization/";

/** Sends a private authorization request and surfaces safe failure codes for localized feedback. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(endpoint + path, { cache: "no-store", ...init });
  if (!response.headers.get("content-type")?.startsWith("application/json"))
    throw new Error("UNAVAILABLE");
  const result = (await response.json()) as ApiResult<T>;
  if (!result.ok) throw new Error(result.error.code);
  if (!response.ok) throw new Error("UNAVAILABLE");
  return result.data;
}

/** Requests one server-filtered administration page for the selected view. */
export function fetchAuthorizationPage(
  view: AuthorizationGridView,
  query: AuthorizationQuery,
  signal: AbortSignal,
) {
  return request<GridPage<AuthorizationRow>>(view + "?" + gridSearchParams(query), { signal });
}

/** Applies a previously confirmed administrative change. */
export function changeAuthorization(action: AuthorizationMutation, body: unknown) {
  return request<{ id: number }>(action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
