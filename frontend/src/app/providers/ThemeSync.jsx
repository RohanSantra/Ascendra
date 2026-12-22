import { useEffect } from "react";

import { useThemeStore } from "@/stores/theme.store.js";

/**
 * Synchronizes the user's theme preference with the document root.
 *
 * Supported preferences:
 * - light: Always use the light theme.
 * - dark: Always use the dark theme.
 * - system: Follow the operating system preference.
 *
 * Theme colors and design tokens remain exclusively defined in theme.css.
 */
export function ThemeSync() {
  const theme = useThemeStore((state) => state.theme);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    /**
     * Resolve the effective theme and apply its CSS selector.
     */
    const applyTheme = () => {
      const resolvedTheme =
        theme === "system" ? (mediaQuery.matches ? "dark" : "light") : theme;

      root.classList.toggle("dark", resolvedTheme === "dark");
      root.dataset.theme = resolvedTheme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute(
          "content",
          getComputedStyle(root).getPropertyValue("--background").trim()
        );
    };

    applyTheme();

    if (theme === "system") {
      mediaQuery.addEventListener("change", applyTheme);

      return () => {
        mediaQuery.removeEventListener("change", applyTheme);
      };
    }
  }, [theme]);

  return null;
}
