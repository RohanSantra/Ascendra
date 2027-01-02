import { ErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Compass, Eye, EyeOff } from "@/components/ui/icons.jsx";
import { AuthExperience } from "../components/AuthExperience.jsx";
import { AuthField } from "../components/AuthField.jsx";
import { AuthCaptcha } from "../components/AuthCaptcha.jsx";
import { GoogleSignInButton } from "../components/GoogleSignInButton.jsx";
import { SignupEmailVerification } from "../components/SignupEmailVerification.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { login, loginWithGoogle } from "../api/auth.api.js";
import { signInSchema } from "../schemas/auth.schema.js";
import { getAuthContext } from "../utils/authContext.js";
import {
  getAuthErrorMessage,
  getAuthWelcomeMessage
} from "../utils/authFeedback.js";
import { queryClient } from "@/lib/query/queryClient.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { DemoEntryLink } from "@/features/demo/components/DemoEntryLink.jsx";

const fieldClass =
  "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring min-h-12 w-full rounded-xl border px-3 text-sm shadow-sm outline-none transition-colors focus-visible:ring-2 aria-invalid:border-destructive/60 aria-invalid:bg-destructive/5";

/** Existing accounts retain their protected destination and selected onboarding path. */
export function SignInPage() {
  const location = useLocation();
  const context = getAuthContext(location);
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaRevision, setCaptchaRevision] = useState(0);
  const [googlePending, setGooglePending] = useState(false);
  const [googleVerification, setGoogleVerification] = useState(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: location.state?.email ?? "", password: "" }
  });
  const email = useWatch({ control, name: "email" });
  const captchaRequired =
    import.meta.env.PROD || Boolean(import.meta.env.VITE_RECAPTCHA_V2_SITE_KEY);
  const captchaSatisfied = !captchaRequired || Boolean(captchaToken);

  function completeSession(session, { returning = true } = {}) {
    queryClient.clear();
    useOrganizationStore.getState().clearSelectedOrganization();
    useAuthStore.getState().setSession(session);
    toast.success(getAuthWelcomeMessage(session.user, returning));
    navigate(
      context.from ??
        (context.path ? `/workspace?start=${context.path}` : "/workspace"),
      { replace: true }
    );
  }

  async function submit(credentials) {
    setError("");
    try {
      const session = await login({
        ...credentials,
        ...(captchaToken ? { captchaToken } : {})
      });
      completeSession(session);
    } catch (failure) {
      setError(getAuthErrorMessage(failure, "signIn"));
      setCaptchaToken(null);
      setCaptchaRevision((value) => value + 1);
    }
  }

  async function submitGoogleCredential(credential) {
    if (!captchaSatisfied) {
      setError("Complete the human verification challenge first.");
      return;
    }
    setError("");
    setGooglePending(true);
    try {
      const session = await loginWithGoogle({ credential, captchaToken });
      if (session.verification) {
        setGoogleVerification(session.verification);
      } else {
        completeSession(session);
      }
    } catch (failure) {
      setError(getAuthErrorMessage(failure, "google"));
      setCaptchaToken(null);
      setCaptchaRevision((value) => value + 1);
    } finally {
      setGooglePending(false);
    }
  }

  if (googleVerification) {
    return (
      <AuthExperience mode="register" path={context.path}>
        <SignupEmailVerification
          challenge={googleVerification}
          onComplete={(session) =>
            completeSession(session, { returning: false })
          }
          onBack={() => {
            setGoogleVerification(null);
            setCaptchaToken(null);
            setCaptchaRevision((value) => value + 1);
          }}
        />
      </AuthExperience>
    );
  }

  return (
    <AuthExperience mode="sign-in" path={context.path}>
      {location.state?.passwordReset && (
        <p
          role="status"
          className="border-primary/20 bg-primary/5 mb-5 rounded-xl border p-4 text-sm"
        >
          Password updated. Sign in with your new password to continue.
        </p>
      )}
      {location.state?.accountCreated && !location.state?.passwordReset && (
        <p
          role="status"
          className="border-primary/20 bg-primary/5 mb-5 rounded-xl border p-4 text-sm leading-6"
        >
          Your account was created. Sign in below to continue; you do not need
          to register again.
        </p>
      )}
      <section className="border-primary/15 from-primary/[0.07] to-secondary/[0.06] mb-6 rounded-2xl border bg-gradient-to-br p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl">
              <Compass size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-primary text-[0.68rem] font-bold tracking-[0.14em] uppercase">
                Demo access
              </p>
              <h2 className="text-foreground mt-1 text-sm font-semibold">
                Try a ready-to-use workspace
              </h2>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Choose any available demo account and jump straight in. No
                password needed.
              </p>
            </div>
          </div>
          <DemoEntryLink
            entryPoint="login"
            label="Browse demo accounts"
            className="w-full shrink-0 rounded-xl sm:w-auto"
          />
        </div>
      </section>
      {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
        <div className="mb-5 space-y-4">
          <GoogleSignInButton
            onCredential={submitGoogleCredential}
            resetKey={captchaRevision}
            disabled={googlePending || isSubmitting || !captchaSatisfied}
          />
          <div className="text-muted-foreground flex items-center gap-3 text-xs">
            <span className="bg-border h-px flex-1" />
            <span>or sign in with email</span>
            <span className="bg-border h-px flex-1" />
          </div>
        </div>
      ) : null}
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
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              className={fieldClass}
              {...register("email")}
              {...accessibility}
            />
          )}
        </AuthField>
        <AuthField
          id="password"
          label="Password"
          error={errors.password?.message}
        >
          {(accessibility) => (
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                className={`${fieldClass} pr-12`}
                {...register("password")}
                {...accessibility}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(!showPassword)}
                className="text-muted-foreground focus-visible:ring-ring absolute top-0 right-1 grid size-12 place-items-center rounded-lg outline-none focus-visible:ring-2"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          )}
        </AuthField>
        <div className="flex justify-end">
          <Link
            to={`/forgot-password${context.pathSearch}`}
            state={{ ...context.state, email }}
            className="text-primary focus-visible:ring-ring inline-flex min-h-10 items-center rounded-sm text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            Forgot password?
          </Link>
        </div>
        <AuthCaptcha onToken={setCaptchaToken} resetKey={captchaRevision} />
        <Button
          type="submit"
          disabled={isSubmitting || googlePending || !captchaSatisfied}
          className="min-h-12 w-full justify-between rounded-xl"
        >
          {googlePending
            ? "Opening your workspace..."
            : isSubmitting
              ? "Signing in..."
              : "Sign in"}
          <ArrowRight size={17} />
        </Button>
      </form>
      <div className="border-border mt-7 border-t pt-6 text-center">
        <p className="text-muted-foreground text-sm">
          New to Ascendra?{" "}
          <Link
            to={`/register${context.pathSearch}`}
            state={{ from: context.from, email }}
            className="text-primary focus-visible:ring-ring inline-flex min-h-10 items-center rounded-sm font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            Create an account
          </Link>
        </p>
      </div>
    </AuthExperience>
  );
}
