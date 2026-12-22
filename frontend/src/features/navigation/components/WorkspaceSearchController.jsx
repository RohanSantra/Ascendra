import { lazy, Suspense, useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { useWorkspaceSearchStore } from "../stores/workspaceSearch.store.js";
const WorkspaceSearchDialog = lazy(() => import("./WorkspaceSearchDialog.jsx"));

/** One shortcut listener across the application, including authenticated recovery/404 pages. */
export function WorkspaceSearchController({ access }) {
  const { pathname, search } = useLocation();
  const previousLocation = useRef({ pathname, search });
  const open = useWorkspaceSearchStore((state) => state.open);
  const close = useWorkspaceSearchStore((state) => state.closeSearch);
  const toggle = useWorkspaceSearchStore((state) => state.toggleSearch);
  useEffect(() => {
    const keydown = (event) => {
      if (event.isComposing || event.defaultPrevented || event.altKey) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("keydown", keydown);
      close();
    };
  }, [toggle, close]);
  useEffect(() => {
    const previous = previousLocation.current;
    previousLocation.current = { pathname, search };
    if (previous.pathname === pathname && previous.search === search) return;
    close();
  }, [pathname, search, close]);
  return open ? (
    <Suspense
      fallback={
        <div
          role="status"
          className="bg-card text-foreground border-border fixed top-20 left-1/2 z-[80] -translate-x-1/2 rounded-2xl border px-6 py-4 shadow-xl"
        >
          Opening workspace search…
        </div>
      }
    >
      <WorkspaceSearchDialog access={access} onClose={close} />
    </Suspense>
  ) : null;
}
