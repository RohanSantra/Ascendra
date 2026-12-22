import { ErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { useEffect, useState } from "react";
import { ArrowRight, MailCheck } from "@/components/ui/icons.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { AuthField } from "./AuthField.jsx";
import { resendRegistrationCode, verifyRegistration } from "../api/auth.api.js";

/** Completes an email or Google signup without storing the pending credentials. */
export function SignupEmailVerification({
  challenge,
  getAccountDetails,
  onComplete,
  onBack,
  children
}) {
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resendAt, setResendAt] = useState(
    () => Date.parse(challenge.resendAllowedAt) || 0
  );
  const [expiresAt, setExpiresAt] = useState(
    () => Date.parse(challenge.expiresAt) || Infinity
  );
  const [now, setNow] = useState(() => Date.now());
  const expired = now >= expiresAt;
  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    function tick() {
      const currentTime = Date.now();
      setNow(currentTime);
      const untilResend =
        currentTime < resendAt
          ? Math.min(1000, resendAt - currentTime)
          : Infinity;
      const untilExpiry =
        currentTime < expiresAt ? expiresAt - currentTime : Infinity;
      const delay = Math.min(untilExpiry, untilResend);
      if (Number.isFinite(delay)) timer = window.setTimeout(tick, delay);
    }
    let timer = window.setTimeout(tick, 0);
    return () => window.clearTimeout(timer);
  }, [expiresAt, resendAt]);

  async function submit(event) {
    event.preventDefault();
    if (pending || expired || code.length !== 6) return;
    setPending("verify");
    setError("");
    try {
      const session = await verifyRegistration({
        ...getAccountDetails?.(),
        challengeId: challenge.challengeId,
        email: challenge.email,
        code
      });
      onComplete(session);
    } catch (failure) {
      setError(
        failure.response?.data?.message ||
          failure.message ||
          "We couldn’t verify the code."
      );
    } finally {
      setPending(null);
    }
  }

  async function resend() {
    if (pending || resendSeconds || expired) return;
    setError("");
    setMessage("");
    setPending("resend");
    try {
      const result = await resendRegistrationCode(challenge.challengeId);
      const currentTime = Date.now();
      setNow(currentTime);
      setResendAt(currentTime + (result.retryAfterSeconds ?? 60) * 1000);
      if (result.sent) {
        setCode("");
        setExpiresAt(Date.parse(result.expiresAt) || currentTime + 10 * 60_000);
        setMessage("A new code was sent. Use the most recent email.");
      }
    } catch (failure) {
      setError(
        failure.response?.data?.message ||
          "We couldn’t send another code. Try again shortly."
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <section aria-labelledby="verify-email-heading" className="space-y-5">
      <span className="bg-primary/10 text-primary grid size-12 place-items-center rounded-2xl">
        <MailCheck size={23} aria-hidden="true" />
      </span>
      <div>
        <h2
          id="verify-email-heading"
          className="text-2xl font-semibold tracking-tight"
        >
          Verify your email
        </h2>
        <p className="text-muted-foreground mt-2 text-sm leading-6">
          Enter the six-digit code sent to{" "}
          <strong className="text-foreground break-words">
            {challenge.email}
          </strong>
          .
        </p>
      </div>
      {error ? <ErrorNotice variant="inline" message={error} /> : null}
      <form onSubmit={submit} className="space-y-4">
        <AuthField
          id="verification-code"
          label="Email verification code"
          hint={
            expired
              ? "This code expired. Go back to request a new one."
              : "The code expires after 10 minutes."
          }
        >
          {(accessibility) => (
            <input
              id="verification-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="border-input bg-background focus-visible:ring-ring min-h-12 w-full rounded-xl border px-3 text-center font-mono text-lg tracking-[0.35em] outline-none focus-visible:ring-2"
              {...accessibility}
            />
          )}
        </AuthField>
        {children}
        <Button
          type="submit"
          disabled={Boolean(pending) || expired || code.length !== 6}
          className="w-full justify-between"
        >
          {pending === "verify"
            ? "Verifying email…"
            : "Verify and create account"}
          <ArrowRight size={17} aria-hidden="true" />
        </Button>
      </form>
      {message ? (
        <p role="status" className="text-muted-foreground text-sm">
          {message}
        </p>
      ) : null}
      <div className="border-border flex flex-wrap justify-between gap-2 border-t pt-4">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={Boolean(pending)}
          onClick={onBack}
        >
          {getAccountDetails ? "Edit details" : "Back to sign-in options"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={Boolean(pending) || expired || resendSeconds > 0}
          onClick={resend}
        >
          {pending === "resend"
            ? "Sending…"
            : resendSeconds > 0
              ? `Resend in ${resendSeconds}s`
              : "Resend code"}
        </Button>
      </div>
    </section>
  );
}
