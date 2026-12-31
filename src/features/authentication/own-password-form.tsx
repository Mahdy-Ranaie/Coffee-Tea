"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import {
  authenticationInputLimits,
  changeOwnPasswordSchema,
} from "@/application/validation/authentication";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button, buttonStyles } from "@/components/ui/button";
import type { Locale } from "@/lib/preferences";
import { postAuthentication } from "./client";
import { getAuthenticationMessages } from "./messages";
import { getOwnPasswordChangeMessages } from "./own-password-messages";

const fields = ["currentPassword", "newPassword", "confirmPassword"] as const;
type PasswordField = (typeof fields)[number];

/** Reads only the form's declared password fields without keeping secrets in component state. */
function readPasswords(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    currentPassword: String(data.get("currentPassword") ?? ""),
    newPassword: String(data.get("newPassword") ?? ""),
    confirmPassword: String(data.get("confirmPassword") ?? ""),
  };
}

/** Confirms an authenticated change, displays localized feedback and offers a fresh sign-in after revocation. */
export function OwnPasswordForm({ locale }: { locale: Locale }) {
  const labels = getOwnPasswordChangeMessages(locale);
  const auth = getAuthenticationMessages(locale);
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<PasswordField, string>>>({});
  const [failure, setFailure] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [completed, setCompleted] = useState(false);
  const invalid = {
    currentPassword: labels.invalidCurrent,
    newPassword: labels.invalidNew,
    confirmPassword: labels.invalidConfirmation,
  };

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFailure("");
    const parsed = changeOwnPasswordSchema.safeParse(readPasswords(event.currentTarget));
    if (parsed.success) {
      setConfirming(true);
      return;
    }
    const issues = parsed.error.flatten().fieldErrors;
    const badFields = fields.filter((field) => issues[field]?.length);
    setFieldErrors(Object.fromEntries(badFields.map((field) => [field, invalid[field]])));
    if (badFields[0]) document.getElementById(id + "-" + badFields[0])?.focus();
  }

  async function change() {
    if (!form.current) throw new Error("Missing password form.");
    const result = await postAuthentication("change-password", readPasswords(form.current));
    if (!result.ok) {
      const { code } = result.error;
      const feedback =
        code === "INVALID_CREDENTIALS"
          ? labels.invalidCurrent
          : code === "UNAUTHENTICATED"
            ? labels.expired
            : code === "RATE_LIMITED"
              ? auth.limited
              : code === "INVALID_INPUT"
                ? auth.invalid
                : labels.unavailable;
      if (code === "INVALID_CREDENTIALS") setFieldErrors({ currentPassword: feedback });
      setFailure(feedback);
      throw new Error("Password change was not confirmed.");
    }
    form.current.reset();
    setFailure("");
    setCompleted(true);
  }

  return (
    <section className="mx-auto max-w-xl space-y-4">
      <h1 className="text-3xl font-semibold">{labels.title}</h1>
      {completed ? (
        <>
          <p role="status">{auth.done}</p>
          <Link href="/auth/login" className={buttonStyles("update")} prefetch={false}>
            {auth.signIn}
          </Link>
        </>
      ) : (
        <>
          <Link href="/account/profile" className="underline underline-offset-4">
            {labels.back}
          </Link>
          <form
            ref={form}
            onSubmit={prepare}
            noValidate
            className="space-y-4 rounded-lg border border-border bg-card p-4"
          >
            {(failure || Object.keys(fieldErrors).length > 0) && (
              <p role="alert" className="text-sm text-destructive">
                {failure || auth.invalid}
              </p>
            )}
            {fields.map((field) => {
              const fieldId = id + "-" + field;
              const description = [
                field === "newPassword" ? fieldId + "-hint" : "",
                fieldErrors[field] ? fieldId + "-error" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <div key={field} className="space-y-1">
                  <label htmlFor={fieldId} className="block text-sm font-medium">
                    {labels[field]}
                  </label>
                  <input
                    id={fieldId}
                    name={field}
                    type="password"
                    dir="ltr"
                    required
                    autoComplete={field === "currentPassword" ? "current-password" : "new-password"}
                    maxLength={authenticationInputLimits.passwordMax}
                    aria-invalid={fieldErrors[field] ? true : undefined}
                    aria-describedby={description || undefined}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 focus-visible:outline-2 focus-visible:outline-ring"
                  />
                  {field === "newPassword" && (
                    <p id={fieldId + "-hint"} className="text-sm text-muted-foreground">
                      {auth.passwordHint}
                    </p>
                  )}
                  {fieldErrors[field] && (
                    <p id={fieldId + "-error"} className="text-sm text-destructive">
                      {fieldErrors[field]}
                    </p>
                  )}
                </div>
              );
            })}
            <Button type="submit" variant="update" ref={trigger}>
              {labels.title}
            </Button>
          </form>
        </>
      )}
      <ConfirmDialog
        open={confirming && !completed}
        onOpenChange={setConfirming}
        onConfirm={change}
        returnFocus={trigger}
        title={auth.resetTitle}
        description={auth.resetDescription}
        cancelLabel={auth.cancel}
        confirmLabel={labels.title}
        pendingLabel={auth.pending}
        errorMessage={failure || labels.unavailable}
        confirmVariant="update"
      />
    </section>
  );
}
