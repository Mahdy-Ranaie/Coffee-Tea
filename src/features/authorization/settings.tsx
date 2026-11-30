"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { AuthorizationFilters, AuthorizationRow } from "@/application/dto/authorization";
import {
  authorizationMutationSchemas,
  type AuthorizationMutation,
} from "@/application/validation/authorization";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { AccountTypeReference } from "@/domain/entities/account";
import type { Locale } from "@/lib/preferences";
import { authorizationQueryKey, changeAuthorization } from "./client";
import { AssignmentForm, DefinitionForm, type ReviewChange } from "./forms";
import { AuthorizationGrid } from "./grid";
import { getAuthorizationLabels, type AuthorizationLabels } from "./messages";
import type { AuthorizationSection } from "./navigation";

/** Capabilities that affect visible settings controls. Server handlers revalidate every operation. */
export type SettingsAccess = {
  mutations: AuthorizationMutation[];
  sections: AuthorizationSection[];
};

type PendingChange = {
  action: AuthorizationMutation;
  body: unknown;
  title: string;
  target: string;
};

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Renders the localized settings section and confirms mutations before sending them to the server. */
export function AuthorizationSettings({
  section,
  access,
  types,
  locale,
  timeZone,
  filters,
}: {
  section: AuthorizationSection;
  access: SettingsAccess;
  types: readonly AccountTypeReference[];
  locale: Locale;
  timeZone: string;
  filters: Partial<AuthorizationFilters>;
}) {
  const labels = getAuthorizationLabels(locale);
  const queryClient = useQueryClient();
  const router = useRouter();
  const trigger = useRef<HTMLElement | null>(null);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [editing, setEditing] = useState<AuthorizationRow>();
  const [feedback, setFeedback] = useState("");
  const [dialogError, setDialogError] = useState("");
  const can = (action: AuthorizationMutation) => access.mutations.includes(action);
  const grid = { locale, timeZone };
  const kind = section === "roles" ? "role" : section === "permissions" ? "permission" : null;

  const review: ReviewChange = (action, body, origin, title) => {
    const parsed = authorizationMutationSchemas[action].safeParse(body);
    if (!parsed.success) {
      setFeedback(labels.invalid);
      origin.focus();
      return;
    }
    trigger.current = origin;
    setFeedback("");
    setDialogError("");
    setPending({ action, body: parsed.data, title, target: changeTarget(parsed.data, labels) });
  };

  /** Applies a confirmed change and refreshes authorization data while preserving local form and grid state. */
  async function confirm() {
    if (!pending) return;
    try {
      await changeAuthorization(pending.action, pending.body);
      await queryClient.invalidateQueries({ queryKey: authorizationQueryKey });
      router.refresh();
      setFeedback(labels.saved);
    } catch (error) {
      setDialogError(mutationMessage(error, labels));
      throw error;
    }
  }

  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">{labels[section]}</h1>
      <nav aria-label={labels.settings} className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {access.sections.map((item) => (
          <Link
            key={item}
            href={"/staff/settings/" + item}
            aria-current={item === section ? "page" : undefined}
            className={item === section ? "font-semibold underline" : "hover:underline"}
          >
            {labels[item]}
          </Link>
        ))}
      </nav>
      <p role="status" className="empty:hidden">
        {feedback}
      </p>
      {kind && (
        <>
          {can(`${kind}.create`) && (
            <DefinitionForm kind={kind} types={types} labels={labels} review={review} />
          )}
          {editing && can(`${kind}.update`) && (
            <DefinitionForm
              key={editing.id}
              kind={kind}
              row={editing}
              types={types}
              labels={labels}
              review={review}
              close={() => setEditing(undefined)}
            />
          )}
          <AuthorizationGrid
            {...grid}
            view={kind === "role" ? "roles" : "permissions"}
            controls={(row) => (
              <div className="flex flex-wrap gap-2">
                {can(`${kind}.update`) && (
                  <Button variant="outline" onClick={() => setEditing(row)}>
                    {labels.edit}
                  </Button>
                )}
                {row.isActive && can(`${kind}.deactivate`) && (
                  <Button
                    variant="outline"
                    onClick={(event) =>
                      review(
                        `${kind}.deactivate`,
                        { id: row.id },
                        event.currentTarget,
                        labels.deactivate,
                      )
                    }
                  >
                    {labels.deactivate}
                  </Button>
                )}
                {access.sections.includes("assignments") && (
                  <Link
                    className="self-center underline"
                    href={`/staff/settings/assignments?${kind}=${row.id}`}
                  >
                    {labels.rolePermissions}
                  </Link>
                )}
              </div>
            )}
          />
        </>
      )}
      {section === "assignments" && (
        <>
          {can("assignment.userRoleGrant") && (
            <AssignmentForm kind="role" labels={labels} review={review} />
          )}
          {can("assignment.rolePermissionGrant") && (
            <AssignmentForm kind="permission" labels={labels} review={review} />
          )}
          <h2 className="text-lg font-semibold">{labels.accounts}</h2>
          <AuthorizationGrid
            {...grid}
            view="accounts"
            controls={
              can("account.superAdminUpdate")
                ? (row) =>
                    row.classification === "STAFF" &&
                    row.isActive && (
                      <Button
                        variant="outline"
                        onClick={(event) =>
                          review(
                            "account.superAdminUpdate",
                            { userId: row.id, value: !row.isSuperAdmin },
                            event.currentTarget,
                            row.isSuperAdmin ? labels.disableSuperAdmin : labels.enableSuperAdmin,
                          )
                        }
                      >
                        {row.isSuperAdmin ? labels.disableSuperAdmin : labels.enableSuperAdmin}
                      </Button>
                    )
                : undefined
            }
          />
          <h2 className="text-lg font-semibold">{labels.userRoles}</h2>
          <AuthorizationGrid
            {...grid}
            view="user-roles"
            filters={{ role: filters.role }}
            controls={
              can("assignment.userRoleRevoke")
                ? (row) =>
                    row.revokedAt === null && (
                      <Button
                        variant="outline"
                        onClick={(event) =>
                          review(
                            "assignment.userRoleRevoke",
                            { userId: row.userId, roleId: row.roleId },
                            event.currentTarget,
                            labels.revoke,
                          )
                        }
                      >
                        {labels.revoke}
                      </Button>
                    )
                : undefined
            }
          />
          <h2 className="text-lg font-semibold">{labels.rolePermissions}</h2>
          <AuthorizationGrid
            {...grid}
            view="role-permissions"
            filters={filters}
            controls={
              can("assignment.rolePermissionRevoke")
                ? (row) =>
                    row.revokedAt === null && (
                      <Button
                        variant="outline"
                        onClick={(event) =>
                          review(
                            "assignment.rolePermissionRevoke",
                            { roleId: row.roleId, permissionId: row.permissionId },
                            event.currentTarget,
                            labels.revoke,
                          )
                        }
                      >
                        {labels.revoke}
                      </Button>
                    )
                : undefined
            }
          />
        </>
      )}
      {section === "actions" && (
        <>
          <p className="text-sm text-muted-foreground">{labels.registryStatus}</p>
          <AuthorizationGrid {...grid} view="actions" />
        </>
      )}
      {section === "audit" && <AuthorizationGrid {...grid} view="audit" />}
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        onConfirm={confirm}
        returnFocus={trigger}
        title={pending?.title ?? labels.confirm}
        description={pending ? pending.target + ". " + labels.confirmation : labels.confirmation}
        cancelLabel={labels.cancel}
        confirmLabel={labels.confirm}
        pendingLabel={labels.confirming}
        errorMessage={dialogError || labels.failed}
        destructive={pending?.action.endsWith("deactivate") || pending?.action.endsWith("Revoke")}
      />
    </section>
  );
}

/** Identifies the affected records in the confirmation without including private account data. */
function changeTarget(body: Record<string, unknown>, labels: AuthorizationLabels) {
  const fields = ["code", "id", "userId", "roleId", "permissionId"] as const;
  return fields
    .filter((key) => Object.hasOwn(body, key))
    .map((key) => labels[key] + " " + String(body[key]))
    .join(" · ");
}

/** Maps declared failure codes to localized, redacted feedback. */
function mutationMessage(error: unknown, labels: AuthorizationLabels) {
  if (!(error instanceof Error)) return labels.failed;
  if (error.message === "INVALID_INPUT") return labels.invalid;
  if (error.message === "FORBIDDEN" || error.message === "UNAUTHENTICATED") return labels.forbidden;
  if (error.message === "CONFLICT" || error.message === "NOT_FOUND") return labels.conflict;
  return labels.failed;
}
