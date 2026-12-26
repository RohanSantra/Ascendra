import { ErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { useState } from "react";
import { Link } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  ShieldCheckIcon,
  Smartphone,
  Fingerprint
} from "@/components/ui/icons.jsx";

import { AuthField } from "@/features/auth/components/AuthField.jsx";
import { changePasswordSchema } from "@/features/auth/schemas/auth.schema.js";
import { useAuthActions } from "@/features/auth/hooks/useAuthActions.js";
import { useAuthStore } from "@/stores/auth.store.js";
import {
  requestPasswordChangeCode,
  requestPasswordSetup,
  verifyPasswordChangeCode
} from "../api/auth.api.js";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";

/**
 * Authenticated account password management.
 *
 * Uses the existing password-change API and validation contract.
 * A successful update revokes all active sessions through the backend.
 * The auth action handles local session cleanup and navigation to sign-in.
 */

/**
 * Renders an individual password-security recommendation.
 *
 * @param {{ children: React.ReactNode }} props
 * @returns {JSX.Element}
 */
function SecurityTip({ children }) {
  return (
    <li className="text-muted-foreground flex items-start gap-2.5 text-sm leading-relaxed">
      <ShieldCheck
        aria-hidden="true"
        className="text-primary mt-0.5 size-4 shrink-0"
      />
      <span>{children}</span>
    </li>
  );
}

/**
 * Provides an accessible password visibility control.
 *
 * @param {{ visible: boolean, onToggle: () => void, label: string }} props
 * @returns {JSX.Element}
 */
function PasswordVisibilityButton({ visible, onToggle, label }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`${visible ? "Hide" : "Show"} ${label}`}
      aria-pressed={visible}
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      {visible ? (
        <EyeOff aria-hidden="true" className="size-4" />
      ) : (
        <Eye aria-hidden="true" className="size-4" />
      )}
    </button>
  );
}

/**
 * Displays the authenticated password-change form and security guidance.
 *
 * @returns {JSX.Element}
 */
export function ChangePasswordPage() {
  const { updatePassword } = useAuthActions();
  const currentUser = useAuthStore((state) => state.user);

  const [submissionError, setSubmissionError] = useState("");
  const [setupStatus, setSetupStatus] = useState("idle");
  const [verificationStatus, setVerificationStatus] = useState("idle");
  const [verificationCode, setVerificationCode] = useState("");
  const passwordless = currentUser?.hasPassword === false;
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: ""
    }
  });

  /**
   * Sends the validated password payload to the authenticated API.
   * The auth action handles session revocation and post-update navigation.
   *
   * @param {{ currentPassword: string, newPassword: string, confirmNewPassword: string }} values
   */
  async function onSubmit(values) {
    setSubmissionError("");

    try {
      await updatePassword(values);
    } catch (error) {
      setSubmissionError(
        error?.message || "Unable to change your password. Please try again."
      );
    }
  }

  async function sendSetupLink() {
    setSubmissionError("");
    setSetupStatus("sending");
    try {
      await requestPasswordSetup();
      setSetupStatus("sent");
    } catch (error) {
      setSetupStatus("idle");
      setSubmissionError(error.message || "Unable to send a setup link.");
    }
  }

  async function sendChangeCode() {
    setSubmissionError("");
    setVerificationStatus("sending");
    try {
      await requestPasswordChangeCode();
      setVerificationStatus("sent");
    } catch (error) {
      setVerificationStatus("idle");
      setSubmissionError(
        error.message || "Unable to send a verification code."
      );
    }
  }

  async function verifyChangeCode(event) {
    event.preventDefault();
    setSubmissionError("");
    setVerificationStatus("verifying");
    try {
      await verifyPasswordChangeCode(verificationCode);
      setVerificationStatus("verified");
    } catch (error) {
      setVerificationStatus("sent");
      setSubmissionError(
        error.message || "Unable to verify the password-change code."
      );
    }
  }

  return (
    <div className="min-w-0 space-y-8 pb-10">
      <div>
        <Link
          to="/workspace"
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-2 rounded-md text-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to workspace
        </Link>
      </div>

      <PageHeader
        eyebrow="Account security"
        title={passwordless ? "Set an Ascendra password" : "Change password"}
        description={
          passwordless
            ? "Keep signing in with Google, or add a password for email sign-in."
            : "Update your password if you believe it may be exposed or reused elsewhere."
        }
      />

      {/* Security overview */}
      <Card className="border-primary/20 bg-primary/[0.03] relative overflow-hidden p-0">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-4">
            <div className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-xl">
              <ShieldCheckIcon aria-hidden="true" className="size-6" />
            </div>

            <div className="min-w-0">
              <h2 className="text-foreground font-semibold">
                Protect your account
              </h2>
              <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-relaxed">
                Use a strong, unique password to help protect your personal
                information and access to your organization.
              </p>
            </div>
          </div>

          <div className="border-border bg-background text-muted-foreground flex shrink-0 items-center gap-2 self-start rounded-full border px-3 py-1.5 text-xs font-medium sm:self-center">
            <Fingerprint className="size-3.5" />
            Account security
          </div>
        </div>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Password form */}
        <Card className="min-w-0 overflow-hidden p-0">
          <div className="border-border border-b p-5 sm:p-7">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                <KeyRound aria-hidden="true" className="size-5" />
              </div>

              <div>
                <h2 className="text-foreground font-semibold">
                  {passwordless ? "Add email sign-in" : "Update your password"}
                </h2>
                <p className="text-muted-foreground mt-0.5 text-sm">
                  {passwordless
                    ? "We’ll send a setup link to your account email."
                    : "Enter your current password and choose a new one."}
                </p>
              </div>
            </div>
          </div>

          {passwordless ? (
            <div className="space-y-4 p-5 sm:p-7">
              <div className="border-primary/20 bg-primary/5 rounded-xl border p-4">
                <h3 className="text-foreground text-sm font-semibold">
                  You signed in with Google
                </h3>
                <p className="text-muted-foreground mt-1 text-sm leading-6">
                  You don’t need a password to keep using Google. If you choose
                  to add one, you’ll be signed out of all Ascendra devices after
                  setting it.
                </p>
              </div>
              {setupStatus === "sent" ? (
                <p role="status" className="text-sm">
                  Check your email for the password setup link.
                </p>
              ) : (
                <Button
                  onClick={sendSetupLink}
                  loading={setupStatus === "sending"}
                >
                  Send password setup link
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Button>
              )}
              {submissionError ? (
                <ErrorNotice variant="inline" message={submissionError} />
              ) : null}
            </div>
          ) : (
            <>
              {verificationStatus !== "verified" ? (
                <div className="border-b p-5 sm:p-7">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-foreground text-sm font-semibold">
                        Verify this password change
                      </h3>
                      <p className="text-muted-foreground mt-1 text-sm">
                        A 6-digit code will be sent to your account email.
                      </p>
                    </div>
                    {verificationStatus === "sent" ||
                    verificationStatus === "verifying" ? (
                      <form
                        className="flex flex-col gap-3 sm:flex-row"
                        onSubmit={verifyChangeCode}
                      >
                        <input
                          value={verificationCode}
                          onChange={(event) =>
                            setVerificationCode(
                              event.target.value.replace(/\D/g, "").slice(0, 6)
                            )
                          }
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          aria-label="Password change verification code"
                          maxLength={6}
                          placeholder="6-digit code"
                          className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring min-h-12 rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
                        />
                        <Button
                          type="submit"
                          loading={verificationStatus === "verifying"}
                          disabled={verificationCode.length !== 6}
                        >
                          Verify code
                        </Button>
                      </form>
                    ) : (
                      <Button
                        onClick={sendChangeCode}
                        loading={verificationStatus === "sending"}
                      >
                        Send verification code
                        <ArrowRight aria-hidden="true" className="size-4" />
                      </Button>
                    )}
                    {submissionError ? (
                      <ErrorNotice variant="inline" message={submissionError} />
                    ) : null}
                  </div>
                </div>
              ) : null}

              <form
                className="space-y-6 p-5 sm:p-7"
                onSubmit={handleSubmit(onSubmit)}
                noValidate
              >
                <AuthField
                  id="currentPassword"
                  label="Current password"
                  error={errors.currentPassword?.message}
                >
                  {(accessibilityProps) => (
                    <div className="relative">
                      <input
                        {...register("currentPassword")}
                        {...accessibilityProps}
                        id="currentPassword"
                        type={showCurrentPassword ? "text" : "password"}
                        autoComplete="current-password"
                        maxLength={128}
                        placeholder="Enter your current password"
                        className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring aria-invalid:border-destructive/60 aria-invalid:bg-destructive/5 min-h-12 w-full rounded-xl border px-3 pr-12 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
                      />

                      <PasswordVisibilityButton
                        visible={showCurrentPassword}
                        onToggle={() =>
                          setShowCurrentPassword((visible) => !visible)
                        }
                        label="current password"
                      />
                    </div>
                  )}
                </AuthField>

                <div className="border-border border-t" />

                <AuthField
                  id="newPassword"
                  label="New password"
                  error={errors.newPassword?.message}
                  hint="Use at least 15 characters. Your new password must be different from your current password."
                >
                  {(accessibilityProps) => (
                    <div className="relative">
                      <input
                        {...register("newPassword")}
                        {...accessibilityProps}
                        id="newPassword"
                        type={showNewPassword ? "text" : "password"}
                        autoComplete="new-password"
                        maxLength={72}
                        placeholder="Enter your new password"
                        className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring aria-invalid:border-destructive/60 aria-invalid:bg-destructive/5 min-h-12 w-full rounded-xl border px-3 pr-12 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
                      />

                      <PasswordVisibilityButton
                        visible={showNewPassword}
                        onToggle={() =>
                          setShowNewPassword((visible) => !visible)
                        }
                        label="new password"
                      />
                    </div>
                  )}
                </AuthField>

                <AuthField
                  id="confirmNewPassword"
                  label="Confirm new password"
                  error={errors.confirmNewPassword?.message}
                >
                  {(accessibilityProps) => (
                    <input
                      {...register("confirmNewPassword")}
                      {...accessibilityProps}
                      id="confirmNewPassword"
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      maxLength={72}
                      placeholder="Re-enter your new password"
                      className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring aria-invalid:border-destructive/60 aria-invalid:bg-destructive/5 min-h-12 w-full rounded-xl border px-3 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
                    />
                  )}
                </AuthField>

                {submissionError && (
                  <ErrorNotice variant="inline" message={submissionError} />
                )}

                <div className="border-border flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-end">
                  <Link
                    to="/workspace"
                    className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    Cancel
                  </Link>

                  <button
                    type="submit"
                    disabled={isSubmitting || verificationStatus !== "verified"}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
                  >
                    <LockKeyhole aria-hidden="true" className="size-4" />
                    {isSubmitting ? "Updating password..." : "Update password"}
                    {!isSubmitting && (
                      <ArrowRight aria-hidden="true" className="size-4" />
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </Card>

        {/* Security guidance */}
        <aside className="space-y-5">
          <Card className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-lg">
                <ShieldCheck aria-hidden="true" className="size-5" />
              </div>

              <div>
                <h2 className="text-foreground text-sm font-semibold">
                  Password best practices
                </h2>
                <p className="text-muted-foreground text-xs">
                  Keep your account protected
                </p>
              </div>
            </div>

            <ul className="border-border space-y-3 border-t pt-4">
              <SecurityTip>
                Use a long password that is difficult to guess.
              </SecurityTip>
              <SecurityTip>
                Avoid reusing passwords from other accounts.
              </SecurityTip>
              <SecurityTip>Never share your password with anyone.</SecurityTip>
              <SecurityTip>
                Avoid using easily identifiable personal information.
              </SecurityTip>
            </ul>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-lg">
                <Smartphone aria-hidden="true" className="size-5" />
              </div>

              <div>
                <h2 className="text-foreground text-sm font-semibold">
                  Session protection
                </h2>
                <p className="text-muted-foreground text-xs">
                  What happens after an update
                </p>
              </div>
            </div>

            <p className="border-border text-muted-foreground border-t pt-4 text-sm leading-relaxed">
              For your protection, a successful password change revokes all
              active sessions, including this device. You will need to sign in
              again using your new password.
            </p>
          </Card>

          <div className="px-1">
            <p className="text-muted-foreground text-xs leading-relaxed">
              Having trouble accessing your account? Contact your organization's
              support administrator.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
