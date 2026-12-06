"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ProvisioningPurpose } from "@/application/interfaces/account-provisioning-repository";
import { authenticationInputLimits } from "@/application/validation/authentication";
import { activationSchema, registrationSchema } from "@/application/validation/provisioning";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import { authenticationFeedback } from "@/features/authentication/client";
import type { AuthenticationMessages } from "@/features/authentication/messages";
import { onboardingStep } from "./client";
import { ContactEmailField } from "./contact-email-field";
import type { ProvisioningLabels } from "./messages";
import { useFormReady } from "@/lib/use-form-ready";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Drives recipient verification and first-password setup without exposing proof credentials to JavaScript. */
export function OnboardingForm({
  purpose,
  labels,
  authentication,
  extensionEnabled = false,
}: {
  purpose: ProvisioningPurpose;
  labels: ProvisioningLabels;
  authentication: AuthenticationMessages;
  extensionEnabled?: boolean;
}) {
  const ready = useFormReady();
  const [step, setStep] = useState<"request" | "verify" | "complete">("request");
  const [mobile, setMobile] = useState("");
  const [deadline, setDeadline] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [emailInvalid, setEmailInvalid] = useState(false);
  const locked = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => {
      setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  /** Advances only when the server accepts the current step and sets its browser cookie. */
  async function send(next: typeof step, input: unknown) {
    if (locked.current) return false;
    locked.current = true;
    setPending(true);
    setError("");
    try {
      const result = await onboardingStep(purpose, next, input);
      if (!result.ok) {
        const code = result.error.code;
        setError(
          code === "CONFLICT"
            ? labels.reviewRequired
            : code === "FORBIDDEN"
              ? labels.proofInvalid
              : authenticationFeedback(code, authentication),
        );
        return false;
      }
      if (next === "request") {
        const resend = result.data.resendSeconds ?? 0;
        setSeconds(resend);
        setDeadline(Date.now() + resend * 1000);
        setMessage(authentication.requested);
        setStep("verify");
      } else if (next === "verify") {
        setMessage(labels.verified);
        setStep("complete");
      } else if (result.data.destination === "/auth/login?switch=1") {
        window.location.assign(result.data.destination);
      }
      return true;
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  /** Validates final password confirmation before opening the shared confirmation dialog. */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (step === "request") {
      const entered = String(fields.get("mobile") ?? "");
      setMobile(entered);
      void send("request", { mobile: entered });
    } else if (step === "verify") {
      void send("verify", { mobile, otp: fields.get("otp") });
    } else if (finalInput(fields)) {
      setError("");
      setConfirm(true);
    }
  }

  /** Projects exact validated fields for the current workflow and retains input after failure. */
  function finalInput(fields: FormData) {
    const password = fields.get("password");
    const confirmation = fields.get("confirmation");
    const value = { mobile, password, confirmation };
    const parsed =
      purpose === "registration"
        ? registrationSchema.safeParse({
            ...value,
            name: fields.get("name"),
            ...(extensionEnabled ? { email: fields.get("email") } : {}),
          })
        : activationSchema.safeParse(value);
    setEmailInvalid(false);
    if (parsed.success) return parsed.data;
    if (parsed.error.issues[0]?.path[0] === "email") {
      setEmailInvalid(true);
      setError("");
      const field = form.current?.elements.namedItem("email");
      if (field instanceof HTMLElement) field.focus();
      return undefined;
    }
    setError(password !== confirmation ? labels.passwordMismatch : authentication.invalid);
    return undefined;
  }

  return (
    <section className="max-w-lg space-y-5">
      <h1 className="text-3xl font-semibold">{labels[purpose]}</h1>
      <form
        ref={form}
        method="post"
        className="business-form business-form-comfortable grid gap-4 rounded-lg border border-border bg-card p-4 sm:p-6"
        onSubmit={submit}
        aria-busy={pending}
      >
        {step === "request" && (
          <label className="business-field">
            <span className="business-field-label">{authentication.mobile}</span>
            <input
              name="mobile"
              type="tel"
              dir="ltr"
              className="control"
              maxLength={40}
              disabled={!ready}
              required
              autoComplete="tel"
              defaultValue={mobile}
            />
          </label>
        )}
        {step === "verify" && (
          <label className="business-field">
            <span className="business-field-label">{authentication.code}</span>
            <input
              name="otp"
              dir="ltr"
              className="control"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              minLength={authenticationInputLimits.otpDigits}
              maxLength={authenticationInputLimits.otpDigits}
            />
          </label>
        )}
        {step === "complete" && (
          <>
            {purpose === "registration" && (
              <label className="business-field">
                <span className="business-field-label">{labels.name}</span>
                <input
                  name="name"
                  className="control"
                  autoComplete="name"
                  required
                  maxLength={100}
                />
              </label>
            )}
            {extensionEnabled && purpose === "registration" && (
              <ContactEmailField labels={labels} invalid={emailInvalid} />
            )}
            {[
              ["password", authentication.newPassword],
              ["confirmation", labels.confirmation],
            ].map(([name, label]) => (
              <label key={name} className="business-field">
                <span className="business-field-label">{label}</span>
                <input
                  name={name}
                  type="password"
                  dir="ltr"
                  className="control"
                  autoComplete="new-password"
                  aria-describedby="onboarding-password-help"
                  required
                  minLength={authenticationInputLimits.passwordMin}
                  maxLength={authenticationInputLimits.passwordMax}
                />
              </label>
            ))}
            <p id="onboarding-password-help" className="text-sm text-muted-foreground">
              {authentication.passwordHint}
            </p>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant={step === "complete" ? "positive" : "primary"}
            ref={trigger}
            type="submit"
            disabled={!ready || pending}
          >
            {pending
              ? authentication.pending
              : step === "request"
                ? authentication.send
                : step === "verify"
                  ? authentication.verify
                  : labels.review}
          </Button>
          {step === "verify" && (
            <Button
              type="button"
              variant="recover"
              disabled={pending || seconds > 0}
              onClick={() => void send("request", { mobile })}
            >
              {seconds
                ? authentication.resendIn.replace("{seconds}", String(seconds))
                : authentication.resend}
            </Button>
          )}
          {step !== "request" && (
            <Button
              type="button"
              variant="neutral"
              disabled={pending}
              onClick={() => {
                setStep("request");
                setError("");
                setMessage("");
              }}
            >
              {authentication.back}
            </Button>
          )}
        </div>
        <p role="status" className="text-muted-foreground empty:hidden">
          {message}
        </p>
        {!confirm && (
          <p role="alert" className="text-destructive empty:hidden">
            {error}
          </p>
        )}
      </form>
      <Link href="/auth/login?switch=1" className="text-sm text-primary underline">
        {authentication.signIn}
      </Link>
      <ConfirmDialog
        confirmVariant="positive"
        open={confirm}
        onOpenChange={setConfirm}
        returnFocus={trigger}
        title={labels[purpose]}
        description={labels.confirm}
        cancelLabel={labels.cancel}
        confirmLabel={labels.apply}
        pendingLabel={authentication.pending}
        errorMessage={error || labels.failure}
        onConfirm={async () => {
          const input = form.current && finalInput(new FormData(form.current));
          if (!input || !(await send("complete", input)))
            throw new Error("Account verification failed.");
        }}
      />
    </section>
  );
}
