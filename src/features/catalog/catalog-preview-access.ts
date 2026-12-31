/** Checks explicit development preview access against the current verified staff identity. */
export function catalogPreviewAllowed(
  environment: string | undefined,
  enabled: string | undefined,
  approvedAdmins: string | undefined,
  user: { id: number; isSuperAdmin: boolean },
  hasAdminAccess: boolean,
) {
  return (
    environment === "development" &&
    enabled === "true" &&
    (user.isSuperAdmin ||
      (hasAdminAccess &&
        (user.id === 1002 || user.id === 1003) &&
        (approvedAdmins ?? "").split(",").some((id) => id.trim() === String(user.id))))
  );
}
