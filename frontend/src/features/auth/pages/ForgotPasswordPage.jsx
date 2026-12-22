import { ErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, MailCheck } from "@/components/ui/icons.jsx";
import { AuthExperience } from "../components/AuthExperience.jsx";
import { AuthField } from "../components/AuthField.jsx";
import { AuthCaptcha } from "../components/AuthCaptcha.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { forgotPassword } from "../api/auth.api.js";
import { forgotPasswordSchema } from "../schemas/auth.schema.js";
import { getAuthContext } from "../utils/authContext.js";

/** Recovery keeps the chosen path and never reveals whether an email address exists. */
export function ForgotPasswordPage() {
  const location = useLocation();
  const context = getAuthContext(location);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaRevision, setCaptchaRevision] = useState(0);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: location.state?.email ?? "" }
  });
  const captchaRequired =
    import.meta.env.PROD || Boolean(import.meta.env.VITE_RECAPTCHA_V2_SITE_KEY);
  const captchaSatisfied = !captchaRequired || Boolean(captchaToken);
  async function submit(values) {
    setError("");
    try {
      await forgotPassword({
        ...values,
        ...(captchaToken ? { captchaToken } : {})
      });
      setSubmitted(true);
    } catch (failure) {
      setError(
        failure.response?.data?.message ||
          failure.message ||
          "Reset instructions could not be requested. Please try again."
      );
    } finally {
      setCaptchaToken(null);
      setCaptchaRevision((value) => value + 1);
    }
  }
  return (
    <AuthExperience mode="forgot-password" path={context.path}>
      {submitted ? (
        <section
          aria-label="Reset instructions requested"
          className="space-y-4"
        >
          <span className="bg-primary/10 text-primary grid size-12 place-items-center rounded-2xl">
            <MailCheck size={23} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-xl font-semibold">Check your email</h2>
          <p
            role="status"
            className="text-muted-foreground mt-3 text-sm leading-7"
          >
            If an account matches that address, you will receive password-reset
            instructions. Check your inbox and spam folder, then follow the link
            in the email.
          </p>
          <Button
            variant="outline"
            className="mt-5"
            onClick={() => setSubmitted(false)}
          >
            Try another email
          </Button>
        </section>
      ) : (
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
          {error && <ErrorNotice variant="inline" message={error} />}
          <AuthField
            id="email"
            label="Email address"
            error={errors.email?.message}
          >
            {(accessibility) => (
              <input
                id="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring aria-invalid:border-destructive/60 aria-invalid:bg-destructive/5 min-h-12 w-full rounded-xl border px-3 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
                {...register("email")}
                {...accessibility}
              />
            )}
          </AuthField>
          <AuthCaptcha onToken={setCaptchaToken} resetKey={captchaRevision} />
          <Button
            type="submit"
            disabled={isSubmitting || !captchaSatisfied}
            className="min-h-12 w-full justify-between"
          >
            {isSubmitting
              ? "Sending instructions..."
              : "Send reset instructions"}
            <ArrowRight size={17} />
          </Button>
        </form>
      )}
      <Link
        to={`/sign-in${context.pathSearch}`}
        state={{ from: context.from, email: location.state?.email }}
        className="text-primary focus-visible:ring-ring mt-6 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      >
        <ArrowLeft size={15} />
        Back to sign in
      </Link>
    </AuthExperience>
  );
}
