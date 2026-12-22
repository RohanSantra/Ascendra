import { create } from "zustand";
/** Dialog state only. Search terms and private search results never enter persistence. */
export const useWorkspaceSearchStore = create((set) => ({
  open: false,
  openSearch: () => set({ open: true }),
  closeSearch: () => set({ open: false }),
  toggleSearch: () => set((state) => ({ open: !state.open }))
}));
