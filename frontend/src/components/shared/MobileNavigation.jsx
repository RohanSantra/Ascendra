import { useEffect } from "react";
import { X } from "@/components/ui/icons.jsx";
import * as Dialog from "@radix-ui/react-dialog";
import { WorkspaceNavigation } from "@/components/shared/WorkspaceNavigation.jsx";
import { WorkspaceSearchTrigger } from "@/features/navigation/components/WorkspaceSearchTrigger.jsx";
import { SidebarWorkspaceContext } from "@/components/shared/SidebarWorkspaceContext.jsx";
import { cn } from "@/lib/utils/cn.js";

export function MobileNavigation({
  open,
  onOpenChange,
  navigation,
  navigationLabel = "Mobile workspace navigation"
}) {
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) onOpenChange(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open, onOpenChange]);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[var(--overlay)] backdrop-blur-sm lg:hidden" />
        <Dialog.Content
          aria-describedby="mobile-navigation-description"
          className={cn(
            "fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(21rem,calc(100vw-1rem))] flex-col",
            "border-sidebar-border bg-sidebar text-sidebar-foreground rounded-r-2xl border-r pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none lg:hidden"
          )}
        >
          <div className="border-sidebar-border/60 flex min-h-16 shrink-0 items-center justify-between border-b px-4 sm:min-h-20 sm:px-5">
            <Dialog.Title className="text-base font-semibold tracking-tight">
              Workspace navigation
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close navigation"
              className="text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring grid size-11 place-items-center rounded-xl transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <X size={18} aria-hidden="true" />
            </Dialog.Close>
          </div>
          <Dialog.Description
            id="mobile-navigation-description"
            className="sr-only"
          >
            Organization work, account pages, and platform administration.
          </Dialog.Description>
          <div className="hidden px-3 pt-3 max-[640px]:block">
            <WorkspaceSearchTrigger
              expanded
              label="Search pages, people, or courses"
              onOpen={(openSearch) => {
                onOpenChange(false);
                window.requestAnimationFrame(() =>
                  window.requestAnimationFrame(openSearch)
                );
              }}
            />
          </div>
          <div className="[@media(max-height:32rem)]:hidden">
            <SidebarWorkspaceContext />
          </div>
          <nav
            aria-label={navigationLabel}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-3 sm:px-3"
          >
            {navigation ?? (
              <WorkspaceNavigation
                mobile
                onNavigate={() => onOpenChange(false)}
              />
            )}
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
