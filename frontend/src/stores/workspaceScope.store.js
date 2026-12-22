import { create } from "zustand";
import { useAuthStore } from "@/stores/auth.store.js";

/**
 * Tracks explicit workspace-scope selection in memory.
 *
 * Scope changes never grant tenant membership; backend authorization remains
 * authoritative on every request.
 */
export const useWorkspaceScopeStore = create((set) => ({
  userId: null,
  scope: "platform",
  setScope: (userId, scope) => set({ userId, scope })
}));

/**
 * Exposes the active user's platform/tenant workspace boundary.
 *
 * Note: `isPlatformWorkspace` currently mirrors `isPlatformAdmin` directly so
 * platform administrators remain isolated from tenant workspaces; `selection.scope`
 * is stored by `setScope` but is not currently used to toggle out of platform scope.
 */
export function useWorkspaceScope() {
  const user = useAuthStore((state) => state.user);
  const selection = useWorkspaceScopeStore();
  const userId = user?.id ?? user?._id;
  const isPlatformAdmin = user?.platformRole === "platform_admin";
  const isPlatformWorkspace = isPlatformAdmin;
  return {
    isPlatformAdmin,
    isPlatformWorkspace,
    setScope: (scope) => selection.setScope(userId, scope)
  };
}
