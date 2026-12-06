import { notFound } from "next/navigation";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { AuthorizationQueries } from "@/application/services/authorization-queries";
import { isAuthorizationError } from "@/application/services/authorization-service";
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
import { RoleDetails, type RoleDetailsResult } from "@/features/authorization/role-details";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getAuthorizationRuntime } from "@/server/composition/authorization";
import {
  getPreferences,
  localizedRoleWritesEnabled,
  localizedTitleReadsEnabled,
} from "@/server/composition/preferences";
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
  const identity = await requireStaffPageIdentity(authorizationSections[section]);
  const { actions } = identity;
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
  const types =
    section === "roles" && actions.has("role.create")
      ? await runtime.types.list(sql && localizedTitleReadsEnabled() ? locale : undefined)
      : [];
  const role = filterId(query.role);
  const permission = filterId(query.permission);
  const selectedRole = section === "assignments" && query.role !== undefined;
  const details = selectedRole
    ? role && Number(role) <= 2_147_483_647
      ? await readRoleDetails(runtime.queries, identity, role)
      : "invalidRole"
    : undefined;
  return (
    <AuthorizationSettings
      key={`${section}:${role ?? ""}:${permission ?? ""}`}
      section={section}
      access={{
        mutations,
        sections: authorizedSettings(actions),
        roleTitleEditing: sql && section === "roles" && localizedRoleWritesEnabled(),
      }}
      types={types}
      locale={locale}
      timeZone={getShopTimeZone()}
      filters={{ role, permission }}
      invalidRoleSelection={details === "invalidRole" || details === "missingRole"}
      assignmentTab={query.tab === "accounts" ? "accounts" : "permissions"}
      roleDetails={
        details && (
          <RoleDetails result={details} locale={locale} canListRoles={actions.has("role.list")} />
        )
      }
    />
  );
}

/** Keeps role-read exceptions actionable and hides internal details from the page. */
async function readRoleDetails(
  queries: AuthorizationQueries,
  identity: AuthenticatedIdentity,
  role: string,
): Promise<RoleDetailsResult> {
  try {
    return await queries.roleDetails(identity, role);
  } catch (error) {
    if (isAuthorizationError(error)) {
      if (error.code === "NOT_FOUND") return "missingRole";
      if (error.code === "FORBIDDEN" || error.code === "UNAUTHENTICATED") return "roleForbidden";
    }
    return "roleUnavailable";
  }
}

/** Accepts only a single bounded ID for a settings grid filter link. */
function filterId(value: string | string[] | undefined) {
  return typeof value === "string" && /^[1-9][0-9]{0,14}$/.test(value) ? value : undefined;
}
