import { create } from "zustand";
import { STORAGE_KEYS } from "@/config/constants.js";

function readInitialTheme() {
  try {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
    if (savedTheme === "light" || savedTheme === "dark") return savedTheme;
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }

  return "system";
}

/**
 * Stores only the theme preference. Theme token values live in CSS.
 */
export const useThemeStore = create((set) => ({
  theme: readInitialTheme(),
  setTheme: (theme) => {
    if (!["light", "dark", "system"].includes(theme)) return;

    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // Keep the current session usable when storage is unavailable.
    }

    set({ theme });
  }
}));
