import type { AuthenticationMessages } from "./messages";

/** Browser-safe status information. Authentication cookies are managed by the server. */
type AuthenticationResponse =
  | { ok: true; data: { destination?: string; resendSeconds?: number } }
  | { ok: false; error: { code: string } };

/** Submits a same-origin authentication mutation and exposes generic failure information. */
export async function postAuthentication(
  action: string,
  input?: Record<string, FormDataEntryValue | null>,
): Promise<AuthenticationResponse> {
  try {
    const response = await fetch("/api/v1/auth/" + action, {
      method: "POST",
      credentials: "same-origin",
      ...(input
        ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }
        : {}),
    });
    return await response.json();
  } catch {
    return { ok: false, error: { code: "UNAVAILABLE" } };
  }
}

/** Opens a fresh document at a known authentication destination to discard prior client cache. */
export function openAuthenticationDestination(destination?: string) {
  if (
    destination !== "/staff/dashboard" &&
    destination !== "/customer/dashboard" &&
    destination !== "/auth/login"
  )
    return false;
  window.location.assign(destination);
  return true;
}

/** Maps declared errors to localized feedback without exposing account state or policy internals. */
export function authenticationFeedback(code: string, labels: AuthenticationMessages) {
  switch (code) {
    case "RATE_LIMITED":
      return labels.limited;
    case "INVALID_INPUT":
      return labels.invalid;
    case "INVALID_CREDENTIALS":
      return labels.rejected;
    default:
      return labels.unavailable;
  }
}
