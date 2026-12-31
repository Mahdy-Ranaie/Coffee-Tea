"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CompactNavigation } from "@/components/layouts/compact-navigation";
import { usePrimaryNavigationContains } from "@/components/layouts/navigation-coverage";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import type { ZodIssue } from "zod";
import type { AuthorizationFilters, AuthorizationRow } from "@/application/dto/authorization";
import {
  authorizationMutationSchemas,
  type AuthorizationMutation,
} from "@/application/validation/authorization";
import type { GridRowAction } from "@/components/data-grid/row-action-menu";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import type { ActionVariant } from "@/components/ui/button";
import { isSuperAdminNavigationRole, type AccountTypeReference } from "@/domain/entities/account";
import type { Locale } from "@/lib/preferences";
import { authorizationQueryKey, changeAuthorization } from "./client";
import { AssignmentTabs, type AssignmentTab } from "./assignment-tabs";
import { DefinitionForm, type ReviewChange } from "./forms";
import { AuthorizationGrid } from "./grid";
import { getAuthorizationLabels, type AuthorizationLabels } from "./messages";
import type { AuthorizationSection } from "./navigation";

/** Capabilities that affect visible settings controls. Server handlers revalidate every operation. */
export type SettingsAccess = {
  mutations: AuthorizationMutation[];
  sections: AuthorizationSection[];
  roleTitleEditing?: boolean;
};

const authorizationVariants = {
  "role.create": "positive",
  "role.update": "update",
  "role.deactivate": "remove",
  "permission.create": "positive",
  "permission.update": "update",
  "permission.deactivate": "remove",
  "assignment.userRoleGrant": "positive",
  "assignment.userRoleRevoke": "remove",
  "assignment.rolePermissionGrant": "positive",
  "assignment.rolePermissionRevoke": "remove",
} satisfies Record<Exclude<AuthorizationMutation, "account.superAdminUpdate">, ActionVariant>;

type PendingChange = {
  variant: ActionVariant;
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
  roleDetails,
  invalidRoleSelection,
  assignmentTab,
}: {
  section: AuthorizationSection;
  access: SettingsAccess;
  types: readonly AccountTypeReference[];
  locale: Locale;
  timeZone: string;
  filters: Partial<AuthorizationFilters>;
  roleDetails?: ReactNode;
  invalidRoleSelection?: boolean;
  assignmentTab: AssignmentTab;
}) {
  const labels = getAuthorizationLabels(locale);
  const primaryContains = usePrimaryNavigationContains();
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
      const issue = parsed.error.issues[0];
      setFeedback("");
      const field = issue?.path[0];
      const input =
        typeof field === "string" ? origin.closest("form")?.elements.namedItem(field) : null;
      (input instanceof HTMLElement ? input : origin).focus();
      return {
        field: input instanceof HTMLElement && typeof field === "string" ? field : undefined,
        message: validationMessage(action, issue, labels),
      };
    }
    trigger.current = origin;
    setFeedback("");
    setDialogError("");
    const variant =
      action === "account.superAdminUpdate"
        ? "value" in parsed.data && parsed.data.value
          ? "positive"
          : "remove"
        : authorizationVariants[action];
    setPending({
      action,
      variant,
      body: parsed.data,
      title,
      target: changeTarget(parsed.data, labels),
    });
  };

  /** Routes a menu choice through the same review and confirmation as the corresponding form. */
  function confirmedRowAction(
    action: AuthorizationMutation,
    body: unknown,
    label: string,
    variant: ActionVariant,
  ): GridRowAction {
    return {
      id: action,
      label,
      variant,
      onSelect: (origin) => {
        const correction = review(action, body, origin, label);
        if (correction) setFeedback(correction.message);
      },
    };
  }

  /** Applies a confirmed change and refreshes authorization data while preserving local form and grid state. */
  async function confirm() {
    if (!pending) return;
    try {
      await changeAuthorization(pending.action, pending.body);
      if (pending.action === "role.update") {
        const saved = authorizationMutationSchemas["role.update"].parse(pending.body);
        setEditing((row) => {
          if (!row || row.id !== saved.id) return row;
          const titles = row.roleTitles;
          return {
            ...row,
            label: saved.label,
            description: saved.description,
            ...(titles
              ? {
                  roleTitles: {
                    titleFa: saved.titleFa === undefined ? titles.titleFa : saved.titleFa,
                    titleEn: saved.titleEn === undefined ? titles.titleEn : saved.titleEn,
                  },
                }
              : {}),
          };
        });
      }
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
      <CompactNavigation
        label={labels.settings}
        items={access.sections.flatMap((item) => {
          const href = "/staff/settings/" + item;
          return primaryContains(href) ? [] : [{ id: item, href, label: labels[item] }];
        })}
      />
      <p role="status" className={feedback ? undefined : "sr-only"}>
        {feedback}
      </p>
      {kind && (
        <>
          {can(`${kind}.create`) && (
            <DefinitionForm
              kind={kind}
              types={types}
              labels={labels}
              locale={locale}
              review={review}
              roleTitleEditing={access.roleTitleEditing}
            />
          )}
          {editing && can(`${kind}.update`) && (
            <DefinitionForm
              key={editing.id}
              kind={kind}
              row={editing}
              types={types}
              labels={labels}
              locale={locale}
              review={review}
              roleTitleEditing={access.roleTitleEditing}
              close={() => setEditing(undefined)}
            />
          )}
          <AuthorizationGrid
            {...grid}
            view={kind === "role" ? "roles" : "permissions"}
            rowActions={(row) => {
              const actions: GridRowAction[] = [];
              const isPresentationRole = kind === "role" && isSuperAdminNavigationRole(row.code);
              if (!isPresentationRole && can(`${kind}.update`))
                actions.push({
                  id: "edit",
                  variant: "update",
                  label: labels.edit,
                  onSelect: () => setEditing(row),
                });
              if (!isPresentationRole && row.isActive && can(`${kind}.deactivate`))
                actions.push(
                  confirmedRowAction(
                    `${kind}.deactivate`,
                    { id: row.id },
                    labels.deactivate,
                    "remove",
                  ),
                );
              if (access.sections.includes("assignments"))
                actions.push({
                  id: "role-permissions",
                  variant: "neutral",
                  label: labels.rolePermissions,
                  href: `/staff/settings/assignments?${kind}=${row.id}`,
                });
              return actions;
            }}
          />
        </>
      )}
      {roleDetails}
      {section === "assignments" && !invalidRoleSelection && (
        <AssignmentTabs
          locale={locale}
          timeZone={timeZone}
          filters={filters}
          tab={assignmentTab}
          canListRoles={access.sections.includes("roles")}
          can={can}
          createAction={confirmedRowAction}
        />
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
        confirmVariant={pending?.variant ?? "neutral"}
      />
    </section>
  );
}

/** Turns a schema issue into a field-specific correction without echoing the submitted value. */
function validationMessage(
  action: AuthorizationMutation,
  issue: ZodIssue | undefined,
  labels: AuthorizationLabels,
) {
  const field = issue?.path[0];
  if (field === "code" && issue?.code === "invalid_format") {
    return action === "role.create" ? labels.invalidRoleCode : labels.invalidPermissionCode;
  }
  if (field === "code" && action === "role.create" && issue?.code === "custom")
    return labels.reservedRoleCode;
  if (
    field === "code" ||
    field === "label" ||
    field === "description" ||
    field === "titleFa" ||
    field === "titleEn"
  ) {
    if (issue?.code === "too_big")
      return labels[field] + " — " + labels.maxLength.replace("{max}", String(issue.maximum));
    if (field === "label" && issue?.code === "too_small")
      return labels[field] + " — " + labels.requiredValue;
  }
  return labels.invalid;
}

/** Identifies the affected records in the confirmation without including private account data. */
function changeTarget(body: Record<string, unknown>, labels: AuthorizationLabels) {
  const fields = ["code", "id", "userId", "roleId", "permissionId", "titleFa", "titleEn"] as const;
  return fields
    .filter((key) => Object.hasOwn(body, key))
    .map((key) => labels[key] + " " + (body[key] === null ? labels.clearTitle : String(body[key])))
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
