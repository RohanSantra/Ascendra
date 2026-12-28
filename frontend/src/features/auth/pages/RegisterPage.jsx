import { ErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff } from "@/components/ui/icons.jsx";
import { AuthExperience } from "../components/AuthExperience.jsx";
import { AuthField } from "../components/AuthField.jsx";
import { AuthCaptcha } from "../components/AuthCaptcha.jsx";
import { SignupEmailVerification } from "../components/SignupEmailVerification.jsx";
import { GoogleSignInButton } from "../components/GoogleSignInButton.jsx";
import { Button } from "@/components/ui/Button.jsx";
import {
  loginWithGoogle,
  register as beginRegistration
} from "../api/auth.api.js";
import { registerSchema } from "../schemas/auth.schema.js";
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

/** Email signup is completed only after the user proves inbox access with a one-time code. */
export function RegisterPage() {
  const location = useLocation();
  const context = getAuthContext(location);
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [googleSignup, setGoogleSignup] = useState(false);
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaRevision, setCaptchaRevision] = useState(0);
  const [googlePending, setGooglePending] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    getValues,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: location.state?.email ?? "",
      phone: "",
      password: "",
      confirmPassword: ""
    }
  });
  const email = useWatch({ control, name: "email" });
  const captchaRequired =
    import.meta.env.PROD || Boolean(import.meta.env.VITE_RECAPTCHA_V2_SITE_KEY);
  const captchaSatisfied = !captchaRequired || Boolean(captchaToken);

  function completeSession(session) {
    queryClient.clear();
    useOrganizationStore.getState().clearSelectedOrganization();
    useAuthStore.getState().setSession(session);
    toast.success(getAuthWelcomeMessage(session.user));
    navigate(
      context.from ??
        (context.path ? `/workspace?start=${context.path}` : "/workspace"),
      { replace: true }
    );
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
        setGoogleSignup(true);
        setChallenge(session.verification);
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

  async function startEmailRegistration(values) {
    if (!captchaSatisfied) {
      setError("Complete the human verification challenge first.");
      return;
    }
    setError("");
    const accountDetails = {
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      phone: values.phone
    };
    try {
      const result = await beginRegistration({
        ...accountDetails,
        ...(captchaToken ? { captchaToken } : {})
      });
      setGoogleSignup(false);
      setChallenge(result);
      setCaptchaToken(null);
      setCaptchaRevision((value) => value + 1);
    } catch (failure) {
      setError(getAuthErrorMessage(failure, "registration"));
      setCaptchaToken(null);
      setCaptchaRevision((value) => value + 1);
    }
  }

  const textField = (id, label, type = "text", extra = {}) => (
    <AuthField key={id} id={id} label={label} error={errors[id]?.message}>
      {(accessibility) => (
        <input
          id={id}
          type={type}
          className={fieldClass}
          {...extra}
          {...register(id)}
          {...accessibility}
        />
      )}
    </AuthField>
  );

  return (
    <AuthExperience mode="register" path={context.path}>
      {challenge ? (
        <SignupEmailVerification
          challenge={challenge}
          getAccountDetails={
            googleSignup
              ? undefined
              : () => {
                  const { firstName, lastName, phone, password } = getValues();
                  return { firstName, lastName, phone, password };
                }
          }
          onComplete={completeSession}
          onBack={() => {
            setChallenge(null);
            setError("");
            setCaptchaToken(null);
            setCaptchaRevision((value) => value + 1);
          }}
        />
      ) : (
        <>
          {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
            <div className="mb-5 space-y-4">
              <GoogleSignInButton
                onCredential={submitGoogleCredential}
                mode="signup_with"
                resetKey={captchaRevision}
                disabled={googlePending || isSubmitting || !captchaSatisfied}
              />
              <p className="text-muted-foreground -mt-2 text-xs leading-5">
                First time here? We’ll send a code to verify your email.
              </p>
              <div className="text-muted-foreground flex items-center gap-3 text-xs">
                <span className="bg-border h-px flex-1" />
                <span>or create an account with email</span>
                <span className="bg-border h-px flex-1" />
              </div>
            </div>
          ) : null}

          <form
            onSubmit={handleSubmit(startEmailRegistration)}
            noValidate
            className="space-y-5"
          >
            {error ? <ErrorNotice variant="inline" message={error} /> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {textField("firstName", "First name", "text", {
                autoComplete: "given-name"
              })}
              {textField("lastName", "Last name", "text", {
                autoComplete: "family-name"
              })}
            </div>
            {textField("email", "Email address", "email", {
              autoComplete: "email",
              inputMode: "email",
              autoCapitalize: "none",
              spellCheck: false
            })}
            {textField("phone", "Phone number (optional)", "tel", {
              autoComplete: "tel",
              inputMode: "tel"
            })}
            <AuthField
              id="password"
              label="Password"
              hint="Use at least 15 characters for a strong passphrase."
              error={errors.password?.message}
            >
              {(accessibility) => (
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    maxLength={72}
                    className={`${fieldClass} pr-12`}
                    {...register("password")}
                    {...accessibility}
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="text-muted-foreground focus-visible:ring-ring absolute top-0 right-1 grid size-12 place-items-center rounded-lg outline-none focus-visible:ring-2"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              )}
            </AuthField>
            <AuthField
              id="confirmPassword"
              label="Confirm password"
              error={errors.confirmPassword?.message}
            >
              {(accessibility) => (
                <input
                  id="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={72}
                  className={fieldClass}
                  {...register("confirmPassword")}
                  {...accessibility}
                />
              )}
            </AuthField>
            <AuthCaptcha onToken={setCaptchaToken} resetKey={captchaRevision} />
            <Button
              type="submit"
              disabled={isSubmitting || googlePending || !captchaSatisfied}
              className="min-h-12 w-full justify-between rounded-xl"
            >
              {googlePending
                ? "Opening your workspace..."
                : isSubmitting
                  ? "Sending verification code..."
                  : "Verify email and create account"}
              <ArrowRight size={17} />
            </Button>
          </form>
          <div className="border-border mt-7 border-t pt-6 text-center">
            <p className="text-muted-foreground text-sm">
              Already have an account?{" "}
              <Link
                to={`/sign-in${context.pathSearch}`}
                state={{ from: context.from, email }}
                className="text-primary focus-visible:ring-ring inline-flex min-h-10 items-center rounded-sm font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-offset-2"
              >
                Sign in
              </Link>
            </p>
            <div className="mt-4 flex justify-center">
              <DemoEntryLink entryPoint="registration" />
            </div>
          </div>
        </>
      )}
    </AuthExperience>
  );
}
