"use client";

import { useId, useState, type FormEvent } from "react";
import type { AuthorizationRow } from "@/application/dto/authorization";
import type { AuthorizationMutation } from "@/application/validation/authorization";
import { Button } from "@/components/ui/button";
import type { AccountTypeReference } from "@/domain/entities/account";
import { useFormReady } from "@/lib/use-form-ready";
import {
  changedLocalizedTitles,
  localizedTitleKeys,
  localizedTitleMaxLength,
  resolveLocalizedTitle,
} from "@/lib/localized-title";
import type { Locale } from "@/lib/preferences";
import type { AuthorizationLabels } from "./messages";

/** Localized correction for a rejected definition form submission. */
export type DefinitionCorrection = { field?: string; message: string };

/** Queues a validated mutation for confirmation or returns its first correction. */
export type ReviewChange = (
  action: AuthorizationMutation,
  body: unknown,
  trigger: HTMLElement,
  title: string,
) => DefinitionCorrection | undefined;

/** Edits display metadata while preserving immutable codes and role classifications. */
export function DefinitionForm({
  kind,
  row,
  types,
  labels,
  locale,
  review,
  close,
  roleTitleEditing,
}: {
  kind: "role" | "permission";
  row?: AuthorizationRow;
  types: readonly AccountTypeReference[];
  labels: AuthorizationLabels;
  locale: Locale;
  review: ReviewChange;
  close?: () => void;
  roleTitleEditing?: boolean;
}) {
  const ready = useFormReady();
  const [correction, setCorrection] = useState<DefinitionCorrection>();
  const correctionId = useId();
  const title = row ? labels.edit : kind === "role" ? labels.createRole : labels.createPermission;
  const showTitles = kind === "role" && roleTitleEditing && (!row || row.roleTitles !== undefined);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const metadata = { label: fields.get("label"), description: fields.get("description") };
    const titles = showTitles
      ? changedLocalizedTitles((key) => {
          const value = fields.get(key);
          return typeof value === "string" ? value : undefined;
        }, row?.roleTitles)
      : {};
    const expectedTitles =
      row?.roleTitles && Object.keys(titles).length > 0 ? row.roleTitles : undefined;
    const creation = { ...metadata, code: fields.get("code") };
    const body = row
      ? {
          ...metadata,
          id: row.id,
          ...titles,
          ...(expectedTitles ? { expectedTitles } : {}),
        }
      : kind === "role"
        ? { ...creation, ...titles, accountTypeId: Number(fields.get("accountTypeId")) }
        : creation;
    setCorrection(review(`${kind}.${row ? "update" : "create"}`, body, submitter(event), title));
  }
  function invalidField(field: string) {
    return correction?.field === field
      ? { "aria-invalid": true, "aria-describedby": correctionId }
      : {};
  }
  return (
    <form
      method="post"
      onSubmit={submit}
      className="business-form grid gap-4 rounded-lg border border-border bg-card p-4 sm:p-6"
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
      {correction && (
        <p id={correctionId} role="alert" className="font-semibold text-destructive">
          {correction.message}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {!row && (
          <label className="business-field">
            <span className="business-field-label">{labels.code}</span>
            <input
              name="code"
              className="control"
              dir="ltr"
              required
              maxLength={kind === "role" ? 60 : 100}
              {...invalidField("code")}
            />
          </label>
        )}
        {!row && kind === "role" && (
          <label className="business-field">
            <span className="business-field-label">{labels.classification}</span>
            <select
              name="accountTypeId"
              className="control"
              required
              {...invalidField("accountTypeId")}
            >
              {types
                .filter(({ isActive }) => isActive)
                .map(({ id, code, titles }) => (
                  <option key={id} value={id}>
                    {resolveLocalizedTitle(
                      locale,
                      titles ?? {},
                      code === "STAFF" ? labels.staff : labels.customer,
                    )}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label className="business-field">
          <span className="business-field-label">{labels.label}</span>
          <input
            name="label"
            className="control"
            required
            maxLength={100}
            defaultValue={row?.label}
            {...invalidField("label")}
          />
        </label>
        {showTitles &&
          localizedTitleKeys.map((field) => (
            <label key={field} className="business-field">
              <span className="business-field-label">
                {labels[field]} {labels.optionalField}
              </span>
              <input
                name={field}
                className="control"
                dir={field === "titleFa" ? "rtl" : "ltr"}
                lang={field === "titleFa" ? "fa" : "en"}
                maxLength={localizedTitleMaxLength}
                defaultValue={row?.roleTitles?.[field] ?? ""}
                {...invalidField(field)}
              />
            </label>
          ))}
        <label className="business-field">
          <span className="business-field-label">
            {labels.description} {labels.optionalField}
          </span>
          <textarea
            name="description"
            className="control min-h-12"
            maxLength={400}
            defaultValue={row?.description}
            {...invalidField("description")}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={row ? "update" : "positive"} disabled={!ready}>
          {labels.save}
        </Button>
        {close && (
          <Button type="button" variant="neutral" onClick={close}>
            {labels.cancel}
          </Button>
        )}
      </div>
    </form>
  );
}

/** Returns the form's submit control for focus restoration after confirmation. */
function submitter(event: FormEvent<HTMLFormElement>) {
  const control = (event.nativeEvent as SubmitEvent).submitter;
  return control instanceof HTMLElement ? control : event.currentTarget;
}
