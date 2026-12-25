/**
 * Authentication feature public exports.
 *
 * Internal implementation details should be imported directly from their
 * respective feature directories when they are not part of this public API.
 */

export {
  register,
  login,
  refreshSession,
  logout,
  logoutAll,
  getCurrentUser,
  changePassword,
  requestPasswordChangeCode,
  verifyPasswordChangeCode,
  forgotPassword,
  resetPassword
} from "./api/auth.api.js";

export {
  signInSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema
} from "./schemas/auth.schema.js";

export { useAuthStore } from "@/stores/auth.store.js";

export { useAuthActions } from "./hooks/useAuthActions.js";

export { SignInPage } from "./pages/SignInPage.jsx";
export { RegisterPage } from "./pages/RegisterPage.jsx";
export { ForgotPasswordPage } from "./pages/ForgotPasswordPage.jsx";
export { ResetPasswordPage } from "./pages/ResetPasswordPage.jsx";
export { ChangePasswordPage } from "./pages/ChangePasswordPage.jsx";
