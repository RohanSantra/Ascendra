import { useLayoutEffect, useRef } from "react";
import { WorkspaceSearchTrigger } from "@/features/navigation/components/WorkspaceSearchTrigger.jsx";
import { useOrganizationStore } from "@/stores/organization.store.js";
import { Link, useLocation, useNavigate } from "react-router";
import {
  ArrowLeft,
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen
} from "@/components/ui/icons.jsx";
import { AccountMenu } from "@/components/shared/AccountMenu.jsx";
import { ThemeToggle } from "@/components/shared/ThemeToggle.jsx";
import { NotificationDropdown } from "@/components/shared/NotificationDropdown.jsx";
import { OrganizationSwitcher } from "@/components/shared/OrganizationSwitcher.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Compass } from "@/components/ui/icons.jsx";
import { DemoEntryLink } from "@/features/demo/components/DemoEntryLink.jsx";
import { useWorkspaceScope } from "@/stores/workspaceScope.store.js";
import { getWorkspacePageNavigationContext } from "@/app/router/pageNavigationContext.js";
import { useAuthStore } from "@/stores/auth.store.js";

export function AppHeader({
  onMenuClick,
  onSidebarToggle,
  sidebarCollapsed,
  contextOverride
}) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const headerRef = useRef(null);
  useLayoutEffect(() => {
    const header = headerRef.current;
    const root = document.documentElement;
    const measure = () =>
      root.style.setProperty(
        "--workspace-header-height",
        header.offsetHeight + "px"
      );
    measure();
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : null;
    observer?.observe(header);
    return () => {
      observer?.disconnect();
      root.style.removeProperty("--workspace-header-height");
    };
  }, []);
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );
  const { isPlatformWorkspace } = useWorkspaceScope();
  const isDemoPlatformAdmin = useAuthStore(
    (state) =>
      state.user?.isDemoSession && state.user?.demoRole === "platform_admin"
  );
  const isDemoSession = useAuthStore((state) => state.user?.isDemoSession);
  const context =
    contextOverride ??
    getWorkspacePageNavigationContext({
      pathname,
      search,
      organizationId,
      isPlatformWorkspace
    });
  if (isDemoPlatformAdmin) {
    return (
      <header
        ref={headerRef}
        aria-label="Demo platform workspace header"
        className="border-border/80 bg-card/95 sticky top-0 z-30 border-b backdrop-blur-md"
      >
        <div className="mx-auto flex min-h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-foreground truncate text-sm font-semibold">
              Ascendra platform demo
            </p>
            <p className="text-muted-foreground text-xs">
              No platform administration permissions
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="shrink-0">
            <Link to="/demo">Switch demo account</Link>
          </Button>
        </div>
      </header>
    );
  }
  return (
    <header
      ref={headerRef}
      aria-label="Workspace header"
      className="border-border/80 bg-card/95 sticky top-0 z-30 border-b backdrop-blur-md"
    >
      <div className="flex min-h-16 flex-wrap items-center gap-x-1 gap-y-1 px-2 py-2 sm:min-h-[4.25rem] sm:gap-x-3 sm:px-5 md:flex-nowrap">
        <div className="order-1 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground size-10 rounded-lg p-0 lg:hidden"
            onClick={onMenuClick}
            aria-label="Open workspace navigation"
          >
            <Menu size={19} aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground hidden size-9 rounded-lg p-0 lg:inline-flex"
            onClick={onSidebarToggle}
            aria-label={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen size={18} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={18} aria-hidden="true" />
            )}
          </Button>
        </div>
        {!isPlatformWorkspace && (
          <div className="border-border/60 order-4 w-full min-w-0 px-2 md:order-2 md:w-[clamp(12rem,18vw,17rem)] md:border-r md:px-0 md:pr-3">
            <OrganizationSwitcher compact />
          </div>
        )}
        <nav
          aria-label="Breadcrumb"
          className="order-2 flex min-w-0 flex-1 items-center gap-1 text-[13px] sm:gap-2 md:order-3 md:min-w-[8rem]"
        >
          {context.backPath && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Back to ${context.backLabel}`}
              title={`Back to ${context.backLabel}`}
              onClick={() => navigate(context.backPath)}
              className="text-muted-foreground hover:text-foreground size-10 min-h-10 shrink-0 rounded-lg p-0 lg:inline-flex 2xl:hidden"
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </Button>
          )}
          {!context.nested && (
            <>
              <Link
                to={context.home}
                className="text-muted-foreground hover:text-foreground hidden shrink-0 rounded transition-colors min-[1680px]:inline"
              >
                {context.scope}
              </Link>
              <ChevronRight
                size={13}
                className="text-muted-foreground/60 hidden shrink-0 min-[1680px]:block"
                aria-hidden="true"
              />
            </>
          )}
          {context.nested && (
            <>
              <Link
                to={context.backPath}
                className="text-muted-foreground hover:text-foreground hidden shrink-0 rounded min-[1680px]:inline"
              >
                {context.backLabel}
              </Link>
              <ChevronRight
                size={13}
                className="text-muted-foreground/60 hidden shrink-0 min-[1680px]:block"
                aria-hidden="true"
              />
            </>
          )}
          <span
            aria-current="page"
            className="text-foreground min-w-0 flex-1 truncate text-[13px] leading-5 font-semibold whitespace-nowrap sm:text-sm"
          >
            {context.title}
          </span>
        </nav>
        <div className="order-3 ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1 xl:order-4">
          <div className="max-[640px]:hidden">
            <WorkspaceSearchTrigger header />
          </div>
          {isDemoSession ? (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 h-9 shrink-0 px-2.5 sm:px-3"
            >
              <Link to="/demo" aria-label="Switch demo account">
                <Compass size={15} aria-hidden="true" />
                <span className="hidden min-[420px]:inline">Switch demo</span>
                <span className="min-[420px]:hidden">Demo</span>
              </Link>
            </Button>
          ) : (
            <DemoEntryLink
              entryPoint="workspace"
              compact
              className="border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 h-9 border px-2.5 sm:px-3"
            />
          )}
          <NotificationDropdown />
          <div className="max-[360px]:hidden">
            <ThemeToggle />
          </div>
          <span
            aria-hidden="true"
            className="bg-border mx-1 hidden h-6 w-px sm:block"
          />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
