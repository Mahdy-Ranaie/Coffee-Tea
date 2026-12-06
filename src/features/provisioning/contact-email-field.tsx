"use client";

import { useId } from "react";
import type { ProvisioningLabels } from "./messages";

/** Renders the optional contact field and links its correction to the invalid control. */
export function ContactEmailField({
  labels,
  email,
  invalid,
}: {
  labels: ProvisioningLabels;
  email?: string | null;
  invalid: boolean;
}) {
  const fieldId = useId();
  const errorId = fieldId + "-error";
  return (
    <div className="business-field">
      <label htmlFor={fieldId} className="business-field-label">
        {labels.email}
      </label>
      <input
        id={fieldId}
        name="email"
        className="control"
        inputMode="email"
        autoComplete="email"
        dir="ltr"
        defaultValue={email ?? ""}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
      />
      {invalid && (
        <span id={errorId} role="alert" className="font-semibold text-destructive">
          {labels.emailInvalid}
        </span>
      )}
    </div>
  );
}
