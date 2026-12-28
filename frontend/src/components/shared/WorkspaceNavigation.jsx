import { ChevronDown, Search } from "@/components/ui/icons.jsx";
import { navigationIcons as icons } from "@/features/navigation/utils/navigationIcons.js";
import { useWorkspaceNavigation } from "@/features/navigation/hooks/useWorkspaceNavigation.js";
import { useNavigationData } from "@/features/navigation/navigationContext.js";
import { NavigationBadge } from "@/features/navigation/components/NavigationBadge.jsx";
import { NavLink, useLocation } from "react-router";
import { useId, useState } from "react";
import { cn } from "@/lib/utils/cn.js";
import { useAuthStore } from "@/stores/auth.store.js";

/** One role-filtered menu for both sidebar and accessible mobile drawer. */
export function WorkspaceNavigation({
  collapsed = false,
  mobile = false,
  onNavigate
}) {
  const menuId = useId();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState({});
  const [search, setSearch] = useState("");
  const fallback = useWorkspaceNavigation();
  const shared = useNavigationData();
  const isDemoSession = useAuthStore((state) => state.user?.isDemoSession);
  const isDemoPlatformAdmin = useAuthStore(
    (state) => state.user?.demoRole === "platform_admin"
  );
  const sections = isDemoPlatformAdmin
    ? [
        {
          id: "demo-platform-workspace",
          label: "Demo workspace",
          items: [
            {
              label: "Overview",
              path: "/workspace/demo-admin",
              icon: "Globe2",
              end: true
            }
          ]
        }
      ]
    : (shared?.sections ?? fallback.sections).map((section) => ({
        ...section,
        items: isDemoSession
          ? section.items.filter(
              (item) =>
                !/settings|change-password|support|platform-users|platform-organizations|organization-applications|notification-operations/i.test(
                  `${item.label} ${item.path}`
                )
            )
          : section.items
      }));
  const badges = shared?.badges ?? {};
  const normalizedSearch = search.trim().toLowerCase();
  const visibleSections = sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        normalizedSearch
          ? `${section.label} ${section.searchTerms?.join(" ") ?? ""} ${item.label} ${item.path}`
              .toLowerCase()
              .includes(normalizedSearch)
          : true
      )
    }))
    .filter((section) => section.items.length > 0);

  return (
    <div className="space-y-3 pb-2">
      {!collapsed && (
        <label className="relative block px-1">
          <span className="sr-only">Search workspace navigation</span>
          <Search
            size={16}
            className="text-sidebar-foreground/50 absolute top-1/2 left-3.5 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter navigation..."
            className="border-sidebar-border bg-sidebar-accent/40 text-sidebar-foreground placeholder:text-muted-foreground focus-visible:ring-sidebar-ring w-full rounded-lg border py-2 pr-3 pl-9 text-[13px] outline-none focus-visible:ring-2"
          />
        </label>
      )}
      {normalizedSearch && visibleSections.length === 0 && (
        <p role="status" className="text-muted-foreground px-3 py-4 text-sm">
          No matching pages. Try another name.
        </p>
      )}
      {visibleSections.map((section) => (
        <section
          key={section.id}
          aria-label={section.label}
          className={cn(
            "group/section",
            section.scope === "account" &&
              "border-sidebar-border/60 border-t pt-4"
          )}
        >
          <div className={cn("mb-1", collapsed && "sr-only")}>
            <h2 className="text-muted-foreground text-[11px] font-semibold tracking-[0.08em] uppercase">
              {collapsed ? (
                section.label
              ) : (
                <button
                  type="button"
                  aria-expanded={
                    Boolean(normalizedSearch) || !closed[section.id]
                  }
                  aria-controls={
                    normalizedSearch || !closed[section.id]
                      ? `${menuId}-${section.id}`
                      : undefined
                  }
                  onClick={() =>
                    setClosed((current) => ({
                      ...current,
                      [section.id]: !current[section.id]
                    }))
                  }
                  className={cn(
                    "hover:text-foreground focus-visible:ring-ring flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    mobile && "min-h-11",
                    section.items.some(
                      (item) =>
                        item.path === pathname ||
                        (!item.end && pathname.startsWith(`${item.path}/`)) ||
                        item.matchPaths?.some((path) =>
                          pathname.startsWith(path)
                        )
                    ) && "text-primary"
                  )}
                >
                  {section.label}
                  <ChevronDown
                    size={12}
                    className={cn(
                      "shrink-0 opacity-70 transition-[transform,opacity] group-hover/section:opacity-100",
                      !normalizedSearch && closed[section.id] && "-rotate-90"
                    )}
                    aria-hidden="true"
                  />
                </button>
              )}
            </h2>
          </div>
          {(collapsed || normalizedSearch || !closed[section.id]) && (
            <ul
              id={`${menuId}-${section.id}`}
              className={cn("space-y-0.5", !collapsed && "px-1")}
            >
              {section.items.map((item) => {
                const Icon = icons[item.icon];
                const badge = badges[item.path];
                const badgeId = `${menuId}-${section.id}-${section.items.indexOf(item)}-count`;
                return (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end={item.end ?? false}
                      aria-current={
                        item.matchPaths?.some((path) =>
                          pathname.startsWith(path)
                        )
                          ? "page"
                          : undefined
                      }
                      onClick={(event) => {
                        setClosed((current) => ({
                          ...current,
                          [section.id]: false
                        }));
                        onNavigate?.(event);
                      }}
                      title={collapsed ? item.label : undefined}
                      aria-label={item.label}
                      aria-describedby={badge?.value > 0 ? badgeId : undefined}
                      className={({ isActive }) =>
                        cn(
                          "group/link relative flex min-h-10 items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors duration-150",
                          "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                          mobile && "min-h-11",
                          collapsed && "justify-center px-0",
                          isActive ||
                            item.matchPaths?.some((path) =>
                              pathname.startsWith(path)
                            )
                            ? "bg-primary/10 text-primary before:bg-primary font-semibold before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-full"
                            : "text-sidebar-foreground/90 hover:bg-accent/80 hover:text-accent-foreground"
                        )
                      }
                    >
                      <Icon
                        size={18}
                        strokeWidth={1.8}
                        className="shrink-0 opacity-80 group-hover/link:opacity-100 group-aria-[current=page]/link:opacity-100"
                        aria-hidden="true"
                      />
                      {!collapsed && (
                        <span className="min-w-0 leading-5">{item.label}</span>
                      )}
                      <NavigationBadge
                        id={badgeId}
                        badge={badge}
                        collapsed={collapsed}
                      />
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
