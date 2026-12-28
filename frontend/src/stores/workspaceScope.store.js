import { useAuthStore } from "@/stores/auth.store.js";

/**
 * Exposes the active user's platform/tenant workspace boundary.
 *
 * Platform administrators are isolated from tenant workspaces, so
 * `isPlatformWorkspace` mirrors `isPlatformAdmin` directly.
 * Backend authorization remains authoritative on every request.
 */
export function useWorkspaceScope() {
  const isPlatformAdmin = useAuthStore(
    (state) => state.user?.platformRole === "platform_admin"
  );
  const isDemoPlatformAdmin = useAuthStore(
    (state) =>
      state.user?.isDemoSession && state.user?.demoRole === "platform_admin"
  );
  return {
    isPlatformAdmin,
    isPlatformWorkspace: isPlatformAdmin,
    isDemoPlatformAdmin
  };
}
