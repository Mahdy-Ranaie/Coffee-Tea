import { notFound } from "next/navigation";
import {
  authorizationMutationSchemas,
  type AuthorizationMutation,
} from "@/application/validation/authorization";
import {
  authorizedSettings,
  authorizationSections,
  isAuthorizationSection,
} from "@/features/authorization/navigation";
import { AuthorizationSettings } from "@/features/authorization/settings";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getAuthorizationRuntime } from "@/server/composition/authorization";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";
import { getIsolatedAuthorization } from "@/server/composition/application-authentication";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";
import { isGuardedAdminAction } from "@/server/composition/guarded-administration";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens the requested staff settings section after its independent current authorization check. */
export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section } = await params;
  if (!isAuthorizationSection(section)) notFound();
  const { actions } = await requireStaffPageIdentity(authorizationSections[section]);
  const sql = isolatedSqlSelected();
  const mutations = (Object.keys(authorizationMutationSchemas) as AuthorizationMutation[]).filter(
    (action) => actions.has(action) && (!sql || isGuardedAdminAction(action)),
  );
  const [{ locale }, query, runtime] = await Promise.all([
    getPreferences(),
    searchParams,
    sql ? getIsolatedAuthorization() : getAuthorizationRuntime(),
  ]);
  if (!runtime) notFound();
  const types = section === "roles" && actions.has("role.create") ? await runtime.types.list() : [];
  const role = filterId(query.role);
  const permission = filterId(query.permission);
  return (
    <AuthorizationSettings
      key={`${section}:${role ?? ""}:${permission ?? ""}`}
      section={section}
      access={{ mutations, sections: authorizedSettings(actions) }}
      types={types}
      locale={locale}
      timeZone={getShopTimeZone()}
      filters={{ role, permission }}
    />
  );
}

/** Accepts only a single bounded ID for a settings grid filter link. */
function filterId(value: string | string[] | undefined) {
  return typeof value === "string" && /^[1-9][0-9]{0,14}$/.test(value) ? value : undefined;
}
