"use client";

import type { FormEvent } from "react";
import type { AuthorizationRow } from "@/application/dto/authorization";
import type { AuthorizationMutation } from "@/application/validation/authorization";
import { Button } from "@/components/ui/button";
import type { AccountTypeReference } from "@/domain/entities/account";
import { useFormReady } from "@/lib/use-form-ready";
import type { AuthorizationLabels } from "./messages";

/** Queues one validated mutation for the shared confirmation dialog. */
export type ReviewChange = (
  action: AuthorizationMutation,
  body: unknown,
  trigger: HTMLElement,
  title: string,
) => void;

/** Edits display metadata while preserving immutable codes and role classifications. */
export function DefinitionForm({
  kind,
  row,
  types,
  labels,
  review,
  close,
}: {
  kind: "role" | "permission";
  row?: AuthorizationRow;
  types: readonly AccountTypeReference[];
  labels: AuthorizationLabels;
  review: ReviewChange;
  close?: () => void;
}) {
  const ready = useFormReady();
  const title = row ? labels.edit : kind === "role" ? labels.createRole : labels.createPermission;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const metadata = { label: fields.get("label"), description: fields.get("description") };
    const creation = { ...metadata, code: fields.get("code") };
    const body = row
      ? { ...metadata, id: row.id }
      : kind === "role"
        ? { ...creation, accountTypeId: Number(fields.get("accountTypeId")) }
        : creation;
    review(`${kind}.${row ? "update" : "create"}`, body, submitter(event), title);
  }
  return (
    <form
      method="post"
      onSubmit={submit}
      className="grid gap-3 rounded-lg border border-border bg-card p-4"
    >
      <h2 className="font-semibold">
        {title}
        {row && (
          <>
            {" "}
            · <bdi>{row.code}</bdi>
          </>
        )}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {!row && (
          <label className="grid gap-1 text-sm">
            {labels.code}
            <input
              name="code"
              className="control"
              dir="ltr"
              required
              maxLength={kind === "role" ? 60 : 100}
            />
          </label>
        )}
        {!row && kind === "role" && (
          <label className="grid gap-1 text-sm">
            {labels.classification}
            <select name="accountTypeId" className="control" required>
              {types
                .filter(({ isActive }) => isActive)
                .map(({ id, code }) => (
                  <option key={id} value={id}>
                    {code === "STAFF" ? labels.staff : labels.customer}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label className="grid gap-1 text-sm">
          {labels.label}
          <input
            name="label"
            className="control"
            required
            maxLength={100}
            defaultValue={row?.label}
          />
        </label>
        <label className="grid gap-1 text-sm">
          {labels.description}
          <textarea
            name="description"
            className="control min-h-12"
            maxLength={400}
            defaultValue={row?.description}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!ready}>
          {labels.save}
        </Button>
        {close && (
          <Button type="button" variant="outline" onClick={close}>
            {labels.cancel}
          </Button>
        )}
      </div>
    </form>
  );
}

/** Forms an assignment using IDs displayed by the independently authorized directory grids. */
export function AssignmentForm({
  kind,
  labels,
  review,
}: {
  kind: "role" | "permission";
  labels: AuthorizationLabels;
  review: ReviewChange;
}) {
  const ready = useFormReady();
  const userRole = kind === "role";
  const subject = userRole ? "userId" : "roleId";
  const grant = userRole ? "roleId" : "permissionId";
  const title = userRole ? labels.grantRole : labels.grantPermission;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    review(
      userRole ? "assignment.userRoleGrant" : "assignment.rolePermissionGrant",
      { [subject]: Number(fields.get(subject)), [grant]: Number(fields.get(grant)) },
      submitter(event),
      title,
    );
  }
  return (
    <form
      method="post"
      onSubmit={submit}
      className="space-y-3 rounded-lg border border-border bg-card p-4"
    >
      <h2 className="font-semibold">{title}</h2>
      <div className="flex flex-wrap items-end gap-3">
        {([subject, grant] as const).map((field) => (
          <label key={field} className="grid gap-1 text-sm">
            {labels[field]}
            <input
              name={field}
              inputMode="numeric"
              type="number"
              min={1}
              step={1}
              required
              className="control w-36"
            />
          </label>
        ))}
        <Button type="submit" disabled={!ready}>
          {labels.save}
        </Button>
      </div>
    </form>
  );
}

/** Returns the form's submit control for focus restoration after confirmation. */
function submitter(event: FormEvent<HTMLFormElement>) {
  const control = (event.nativeEvent as SubmitEvent).submitter;
  return control instanceof HTMLElement ? control : event.currentTarget;
}
