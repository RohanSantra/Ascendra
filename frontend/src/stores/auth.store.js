import { create } from "zustand";

/**
 * In-memory session state.
 *
 * Do not persist access tokens or refresh tokens to browser storage.
 */
export const useAuthStore = create((set) => ({
  user: null,
  accessToken: null,
  status: "unknown",

  setSession: ({ user, accessToken }) =>
    set({
      user,
      accessToken,
      status: "authenticated"
    }),

  clearSession: () =>
    set({
      user: null,
      accessToken: null,
      status: "anonymous"
    }),

  setStatus: (status) => set({ status })
}));
