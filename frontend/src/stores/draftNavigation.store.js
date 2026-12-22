import { create } from "zustand";

// A UI hint for explicit organization switches; backend authorization is independent.
export const useDraftNavigationStore = create((set) => ({
  dirty: false,
  activeAssessment: false,
  flushStudy: null,
  setActiveAssessment: (activeAssessment) => set({ activeAssessment }),
  setStudyFlush: (flushStudy) => set({ flushStudy }),
  setDirty: (dirty) => set({ dirty })
}));
