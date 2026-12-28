import { Link } from "react-router";
import { CircleHelp } from "@/components/ui/icons.jsx";
import { BrandMark } from "@/components/ui/BrandMark.jsx";
import { WorkspaceNavigation } from "@/components/shared/WorkspaceNavigation.jsx";
import { APP_NAME } from "@/config/constants.js";
import { SidebarWorkspaceContext } from "@/components/shared/SidebarWorkspaceContext.jsx";
import { cn } from "@/lib/utils/cn.js";
import { useAuthStore } from "@/stores/auth.store.js";

export function AppSidebar({
  collapsed = false,
  navigation,
  navigationLabel = "Workspace navigation"
}) {
  const isDemoPlatformAdmin = useAuthStore(
    (state) =>
      state.user?.isDemoSession && state.user?.demoRole === "platform_admin"
  );
  return (
    <aside
      aria-label="Workspace sidebar"
      className={cn(
        "border-sidebar-border sticky top-0 hidden h-dvh shrink-0 flex-col border-r",
        "bg-sidebar text-sidebar-foreground transition-[width] duration-200 motion-reduce:transition-none lg:flex",
        collapsed ? "w-20" : "w-64"
      )}
    >
      <Link
        to="/workspace"
        aria-label={`${APP_NAME} workspace`}
        className={cn(
          "border-sidebar-border/60 flex min-h-[4.25rem] shrink-0 items-center border-b px-5",
          collapsed ? "justify-center" : "gap-3"
        )}
      >
        <BrandMark />
        {!collapsed && (
          <div className="min-w-0">
            <span className="block truncate text-lg font-bold tracking-tight">
              {APP_NAME}
            </span>
            <span className="text-muted-foreground mt-0.5 block text-xs">
              Learning & development
            </span>
          </div>
        )}
      </Link>
      {!collapsed && <SidebarWorkspaceContext />}
      <nav
        aria-label={navigationLabel}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4"
        style={{ scrollbarWidth: "thin" }}
      >
        {navigation ?? <WorkspaceNavigation collapsed={collapsed} />}
      </nav>
      {!isDemoPlatformAdmin ? (
        <div
          className={cn(
            "border-sidebar-border/60 shrink-0 border-t",
            collapsed ? "flex justify-center p-3" : "px-3 py-3"
          )}
        >
          <Link
            to="/workspace/support"
            aria-label="Help and support"
            title="Help and support"
            className={cn(
              "text-muted-foreground hover:bg-accent hover:text-foreground flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium",
              collapsed && "w-11 justify-center px-0"
            )}
          >
            <CircleHelp size={18} aria-hidden="true" />
            {!collapsed && "Help and support"}
          </Link>
        </div>
      ) : null}
    </aside>
  );
}
