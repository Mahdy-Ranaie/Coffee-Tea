"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { authenticationInputLimits } from "@/application/validation/authentication";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useFormReady } from "@/lib/use-form-ready";
import {
  authenticationFeedback,
  openAuthenticationDestination,
  postAuthentication,
} from "./client";
import type { AuthenticationMessages } from "./messages";

type Mode = "password" | "otp" | "recovery";
type Step = "request" | "verify" | "reset";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Presents localized password, OTP and recovery actions with server-managed credentials and challenge state. */
export function SignInForm({ labels, renew }: { labels: AuthenticationMessages; renew: boolean }) {
  const ready = useFormReady();
  const [mode, setMode] = useState<Mode>("password");
  const [step, setStep] = useState<Step>("request");
  const [mobile, setMobile] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [renewing, setRenewing] = useState(renew);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resendDeadline, setResendDeadline] = useState(0);
  const [resendSeconds, setResendSeconds] = useState(0);
  const renewal = useRef(false);
  const processing = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!renew || renewal.current) return;
    renewal.current = true;
    void postAuthentication("refresh").then((result) => {
      if (!result.ok || !openAuthenticationDestination(result.data.destination)) setRenewing(false);
    });
  }, [renew]);

  useEffect(() => {
    if (!resendDeadline) return;
    const update = () =>
      setResendSeconds(Math.max(0, Math.ceil((resendDeadline - Date.now()) / 1000)));
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [resendDeadline]);

  function chooseMode(next: Mode) {
    setMode(next);
    setStep("request");
    setPasswordVisible(false);
    setFeedback("");
    setNotice("");
    setResendDeadline(0);
    setResendSeconds(0);
  }

  async function submit(action: string, input?: Record<string, FormDataEntryValue | null>) {
    if (processing.current) return;
    processing.current = true;
    setPending(true);
    setFeedback("");
    setNotice("");
    try {
      const result = await postAuthentication(action, input);
      if (!result.ok) {
        setFeedback(authenticationFeedback(result.error.code, labels));
        return;
      }
      if (action.endsWith("-request")) {
        const seconds = result.data.resendSeconds ?? 0;
        setResendSeconds(seconds);
        setResendDeadline(Date.now() + seconds * 1000);
        setStep("verify");
        setNotice(labels.requested);
      } else if (action === "recovery-verify") {
        setStep("reset");
      } else if (action === "reset") {
        chooseMode("password");
        setNotice(labels.done);
      } else if (!openAuthenticationDestination(result.data.destination)) {
        setFeedback(labels.unavailable);
      }
      return true;
    } finally {
      processing.current = false;
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (processing.current) return;
    const values = new FormData(event.currentTarget);
    if (mode === "password") {
      void submit("password", { mobile: values.get("mobile"), password: values.get("password") });
    } else if (step === "request") {
      const entered = String(values.get("mobile") ?? "");
      setMobile(entered);
      void submit(mode + "-request", { mobile: entered });
    } else if (step === "verify") {
      void submit(mode === "otp" ? "otp" : "recovery-verify", { mobile, otp: values.get("otp") });
    } else {
      setConfirmReset(true);
    }
  }

  const password = mode === "password";
  const verifying = !password && step === "verify";
  const resetting = !password && step === "reset";
  const busy = pending || renewing;
  const buttonLabel = password
    ? labels.signIn
    : verifying
      ? labels.verify
      : resetting
        ? labels.reset
        : labels.send;
  const controls = [
    ["password", labels.passwordMode],
    ["otp", labels.otpMode],
    ["recovery", labels.recoveryMode],
  ] as const;

  return (
    <section
      className="mt-8 max-w-lg rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="credential-heading"
    >
      <h1 id="credential-heading" className="text-2xl font-semibold">
        {labels.signIn}
      </h1>
      <div className="mt-4 flex flex-wrap gap-2">
        {controls.map(([value, label]) => (
          <Button
            key={value}
            type="button"
            variant="outline"
            aria-pressed={mode === value}
            disabled={!ready || busy}
            onClick={() => chooseMode(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      <form
        ref={form}
        key={mode + step}
        method="post"
        action="/api/v1/auth/password"
        className="mt-5 grid gap-4"
        onSubmit={handleSubmit}
        aria-busy={busy}
      >
        {(password || step === "request") && (
          <label className="grid gap-1 font-medium">
            {labels.mobile}
            <input
              name="mobile"
              type="tel"
              dir="ltr"
              autoComplete="username"
              required
              maxLength={40}
              defaultValue={mobile}
              className="control"
            />
          </label>
        )}
        {(password || resetting) && (
          <div className="grid gap-1 font-medium">
            <label htmlFor="login-password">
              {resetting ? labels.newPassword : labels.password}
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="login-password"
                name="password"
                type={passwordVisible ? "text" : "password"}
                dir="ltr"
                className="control"
                required
                maxLength={authenticationInputLimits.passwordMax}
                minLength={resetting ? authenticationInputLimits.passwordMin : undefined}
                autoComplete={resetting ? "new-password" : "current-password"}
                aria-describedby={resetting ? "password-requirements" : undefined}
              />
              <Button
                type="button"
                variant="outline"
                aria-controls="login-password"
                disabled={!ready}
                onClick={() => setPasswordVisible((visible) => !visible)}
              >
                {passwordVisible ? labels.hidePassword : labels.showPassword}
              </Button>
            </div>
            {resetting && (
              <span id="password-requirements" className="text-sm text-muted-foreground">
                {labels.passwordHint}
              </span>
            )}
          </div>
        )}
        {verifying && (
          <label className="grid gap-1 font-medium">
            {labels.code}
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
        <div className="flex flex-wrap items-center gap-2">
          <Button ref={submitButton} type="submit" disabled={!ready || busy}>
            {busy ? labels.pending : buttonLabel}
          </Button>
          {verifying && (
            <>
              <Button
                type="button"
                variant="recover"
                disabled={pending || resendSeconds > 0}
                onClick={() => void submit(mode + "-request", { mobile })}
              >
                {resendSeconds
                  ? labels.resendIn.replace("{seconds}", String(resendSeconds))
                  : labels.resend}
              </Button>
              <Button
                type="button"
                variant="neutral"
                disabled={pending}
                onClick={() => chooseMode(mode)}
              >
                {labels.back}
              </Button>
            </>
          )}
        </div>
      </form>
      {feedback && (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {feedback}
        </p>
      )}
      {renewing && (
        <p className="mt-3 text-sm" role="status">
          {labels.renewing}
        </p>
      )}
      {notice && (
        <p className="mt-3 text-sm" role="status">
          {notice}
        </p>
      )}
      <ConfirmDialog
        confirmVariant="recover"
        open={confirmReset}
        onOpenChange={setConfirmReset}
        returnFocus={submitButton}
        title={labels.resetTitle}
        description={labels.resetDescription}
        cancelLabel={labels.cancel}
        confirmLabel={labels.reset}
        pendingLabel={labels.pending}
        errorMessage={labels.rejected}
        onConfirm={async () => {
          if (!form.current) throw new Error("Form unavailable.");
          const password = new FormData(form.current).get("password");
          if (!(await submit("reset", { password }))) throw new Error("Password reset failed.");
        }}
      />
    </section>
  );
}
