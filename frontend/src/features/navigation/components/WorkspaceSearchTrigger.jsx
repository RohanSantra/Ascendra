import { LoaderCircle, Search } from "@/components/ui/icons.jsx";
import { useWorkspaceSearchStore } from "../stores/workspaceSearch.store.js";
import { cn } from "@/lib/utils/cn.js";
import { useNavigationData } from "../navigationContext.js";

/** Shared trigger; a single root controller owns the keyboard shortcut and dialog. */
export function WorkspaceSearchTrigger({
  expanded = false,
  header = false,
  className,
  label,
  onOpen
}) {
  const open = useWorkspaceSearchStore((state) => state.open);
  const openSearch = useWorkspaceSearchStore((state) => state.openSearch);
  const context = useNavigationData();
  const checkingAccess = Boolean(context?.isPending && !context?.isError);
  const shortcut =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform)
      ? "⌘ K"
      : "Ctrl K";
  return (
    <button
      type="button"
      aria-label="Search workspace"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-keyshortcuts="Control+k Meta+k"
      aria-busy={checkingAccess}
      disabled={checkingAccess}
      onClick={() => {
        if (onOpen) onOpen(openSearch);
        else openSearch();
      }}
      title="Search workspace (Ctrl+K or ⌘K)"
      className={cn(
        "text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:ring-ring inline-flex min-h-9 items-center justify-center gap-2 rounded-xl transition-colors outline-none focus-visible:ring-2",
        expanded
          ? "border-border bg-muted/30 w-full justify-start border px-3 py-2.5"
          : header
            ? "border-border bg-muted/35 size-10 shrink-0 px-0 sm:border xl:h-10 xl:w-[min(18rem,21vw)] xl:justify-start xl:px-3"
            : "sm:border-border sm:bg-muted/30 size-9 px-0 sm:w-auto sm:gap-3 sm:border sm:px-3",
        className
      )}
    >
      {checkingAccess ? (
        <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
      ) : (
        <Search size={17} aria-hidden="true" />
      )}
      <span
        className={
          expanded
            ? "min-w-0 truncate text-sm"
            : header
              ? "hidden min-w-0 flex-1 truncate text-left text-[13px] xl:block"
              : "hidden text-xs sm:block"
        }
      >
        {label ??
          (expanded
            ? "Search your workspace"
            : header
              ? "Search workspace..."
              : "Search")}
      </span>
      <kbd
        aria-hidden="true"
        className={cn(
          "border-border bg-background text-muted-foreground ml-auto shrink-0 items-center rounded-md border px-1.5 py-0.5 font-sans text-xs whitespace-nowrap",
          expanded
            ? "inline-flex"
            : header
              ? "hidden xl:inline-flex"
              : "hidden md:inline-flex"
        )}
      >
        {shortcut}
      </kbd>
    </button>
  );
}
