import { ErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff } from "@/components/ui/icons.jsx";
import { AuthExperience } from "../components/AuthExperience.jsx";
import { AuthField } from "../components/AuthField.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { resetPassword } from "../api/auth.api.js";
import {
  passwordResetTokenSchema,
  resetPasswordSchema
} from "../schemas/auth.schema.js";
import { getAuthContext } from "../utils/authContext.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { queryClient } from "@/lib/query/queryClient.js";

/** Reset tokens are validated before use and never stored in browser persistence. */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const context = getAuthContext(location);
  const navigate = useNavigate();
  const token = params.get("token") ?? "";
  const valid = passwordResetTokenSchema.safeParse(token).success;
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, newPassword: "", confirmPassword: "" }
  });
  async function submit(values) {
    setError("");
    try {
      await resetPassword(values);
      useAuthStore.getState().clearSession();
      useOrganizationStore.getState().clearSelectedOrganization();
      queryClient.clear();
      navigate(`/sign-in${context.pathSearch}`, {
        replace: true,
        state: { from: context.from, passwordReset: true }
      });
    } catch (failure) {
      setError(
        failure.response?.data?.message ||
          failure.message ||
          "This reset link could not be used. Request a new link and try again."
      );
    }
  }
  return (
    <AuthExperience mode="reset-password" path={context.path}>
      {!valid ? (
        <div className="space-y-5">
          <ErrorNotice
            variant="inline"
            title="This reset link is invalid"
            message="Use the complete link from your email, or request a new password-reset link."
          />
          <Button asChild>
            <Link
              to={`/forgot-password${context.pathSearch}`}
              state={{ from: context.from, email: location.state?.email }}
            >
              Request a new reset link
            </Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
          {error && <ErrorNotice variant="inline" message={error} />}
          <input type="hidden" {...register("token")} />
          <AuthField
            id="newPassword"
            label="New password"
            hint="Use at least 15 characters for a strong passphrase."
            error={errors.newPassword?.message}
          >
            {(accessibility) => (
              <div className="relative">
                <input
                  id="newPassword"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={72}
                  className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring aria-invalid:border-destructive/60 aria-invalid:bg-destructive/5 min-h-12 w-full rounded-xl border px-3 pr-12 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
                  {...register("newPassword")}
                  {...accessibility}
                />
                <button
                  type="button"
                  aria-label={show ? "Hide password" : "Show password"}
                  aria-pressed={show}
                  onClick={() => setShow(!show)}
                  className="text-muted-foreground focus-visible:ring-ring absolute top-0 right-1 grid size-12 place-items-center rounded-lg outline-none focus-visible:ring-2"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            )}
          </AuthField>
          <AuthField
            id="confirmPassword"
            label="Confirm new password"
            error={errors.confirmPassword?.message}
          >
            {(accessibility) => (
              <input
                id="confirmPassword"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                maxLength={72}
                className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring aria-invalid:border-destructive/60 aria-invalid:bg-destructive/5 min-h-12 w-full rounded-xl border px-3 text-sm shadow-sm transition-colors outline-none focus-visible:ring-2"
                {...register("confirmPassword")}
                {...accessibility}
              />
            )}
          </AuthField>
          <Button
            type="submit"
            disabled={isSubmitting}
            className="min-h-12 w-full justify-between"
          >
            {isSubmitting ? "Updating password..." : "Update password"}
            <ArrowRight size={17} />
          </Button>
        </form>
      )}
      <Link
        to={`/sign-in${context.pathSearch}`}
        state={{ from: context.from }}
        className="text-primary focus-visible:ring-ring mt-6 inline-flex min-h-11 items-center rounded-md text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      >
        Back to sign in
      </Link>
    </AuthExperience>
  );
}
