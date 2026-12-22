import { useCallback } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  changePassword,
  logout,
  logoutAll
} from "@/features/auth/api/auth.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";

/**
 * Centralises authenticated session actions.
 *
 * Server-side revocation is attempted before local state is cleared.
 * Local authentication state and private query data are cleared even
 * when the backend cannot be reached.
 */
export function useAuthActions() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const clearLocalSession = useCallback(() => {
    useAuthStore.getState().clearSession();
    useOrganizationStore.getState().clearSelectedOrganization();
    queryClient.clear();
  }, [queryClient]);

  /**
   * Signs out the current session.
   */
  const signOut = useCallback(async () => {
    let serverConfirmed = false;

    try {
      await logout();
      serverConfirmed = true;
    } catch {
      // Local sign-out must still complete if the server is unavailable.
    } finally {
      clearLocalSession();
      navigate("/sign-in", { replace: true });
    }

    if (serverConfirmed) {
      toast.success("You have been signed out.");
    } else {
      toast.error(
        "You were signed out locally, but the server could not confirm session revocation."
      );
    }
  }, [clearLocalSession, navigate]);

  /**
   * Revokes every active session for the current account.
   */
  const signOutAll = useCallback(async () => {
    let result = null;
    let serverConfirmed = false;

    try {
      result = await logoutAll();
      serverConfirmed = true;
    } catch {
      // Always remove the current browser's private client state.
    } finally {
      clearLocalSession();
      navigate("/sign-in", { replace: true });
    }

    if (serverConfirmed) {
      toast.success("All active sessions have been revoked.", {
        description: `${result.revokedSessions} session(s) revoked.`
      });
    } else {
      toast.error(
        "You were signed out locally, but the server could not confirm session revocation."
      );
    }
  }, [clearLocalSession, navigate]);

  /**
   * Changes the password and ends the current session.
   *
   * The backend revokes all sessions after a successful password change.
   */
  const updatePassword = useCallback(
    async (payload) => {
      await changePassword(payload);

      clearLocalSession();
      navigate("/sign-in", { replace: true });

      toast.success("Password changed successfully.", {
        description: "Please sign in using your new password."
      });
    },
    [clearLocalSession, navigate]
  );

  return {
    signOut,
    signOutAll,
    updatePassword
  };
}
