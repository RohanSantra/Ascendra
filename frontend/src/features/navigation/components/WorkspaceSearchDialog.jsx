import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  ClipboardCheck,
  Command,
  CornerDownLeft,
  FileText,
  History,
  LoaderCircle,
  MapPin,
  Pin,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  UserRound,
  X
} from "@/components/ui/icons.jsx";
import { useWorkspaceSearch } from "../hooks/useWorkspaceSearch.js";
import { searchNavigation } from "../utils/navigationSearch.js";
import {
  readNavigationPreferences,
  saveNavigationPreferences
} from "../utils/navigationPreferences.js";
import { useNavigationData } from "../navigationContext.js";
import { NavigationBadge } from "./NavigationBadge.jsx";
import { navigationIcons } from "../utils/navigationIcons.js";
import { cn } from "@/lib/utils/cn.js";
import "./workspace-search.css";

const labels = {
  all: "All",
  pages: "Pages",
  courses: "Courses",
  people: "People",
  organizations: "Organisations",
  applications: "Applications",
  documents: "My documents"
};
const icons = { BookOpen, Building2, ClipboardCheck, FileText, UserRound };
const priorities = {
  personal: [
    "/workspace",
    "/workspace/apply",
    "/workspace/journey",
    "/workspace/professional-profile",
    "/workspace/account-settings",
    "/workspace/support"
  ],
  admin: [
    "/workspace",
    "/workspace/membership-requests",
    "/workspace/courses",
    "/workspace/members",
    "/workspace/curriculum",
    "/workspace/reports"
  ],
  trainer: [
    "/workspace",
    "/workspace/courses",
    "/workspace/my-assignments",
    "/workspace/trainer-profiles",
    "/workspace/competency-evidence",
    "/workspace/calendar"
  ],
  trainee: [
    "/workspace/learning-console",
    "/workspace/my-learning",
    "/workspace/calendar",
    "/workspace/learning-progress",
    "/workspace/certificates",
    "/workspace/course-catalogue"
  ],
  platform: [
    "/workspace/platform-dashboard",
    "/workspace/organization-applications",
    "/workspace/platform-organizations",
    "/workspace/platform-users",
    "/workspace/support",
    "/workspace/account-settings"
  ]
};

/** Accessible command palette: private records stay in memory; only permitted navigation shortcuts can be pinned. */
export default function WorkspaceSearchDialog({ access, onClose }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const data = useNavigationData();
  const previousFocus = useRef(document.activeElement);
  const input = useRef(null);
  const surface = useRef(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [active, setActive] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      surface.current?.style.setProperty(
        "--search-viewport-height",
        `${viewport?.height ?? window.innerHeight}px`
      );
      surface.current?.style.setProperty(
        "--search-viewport-top",
        `${viewport?.offsetTop ?? 0}px`
      );
    };
    resize();
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    return () => {
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
    };
  }, []);
  const allPages = searchNavigation(access.sections, "");
  const allowed = allPages.map((page) => page.path);
  const [preferences, setPreferences] = useState(() =>
    readNavigationPreferences(access.scope, allowed)
  );
  const term = query.trim();
  const search = useWorkspaceSearch(access, term, filter);
  const pageMatches =
    filter === "all" || filter === "pages"
      ? searchNavigation(access.sections, term).slice(0, 8)
      : [];
  const chosenPages = (paths) =>
    paths
      .map((path) => allPages.find((page) => page.path === path))
      .filter(Boolean);
  const seen = new Set();
  const unique = (items) =>
    items.filter((item) => {
      if (seen.has(item.path)) return false;
      seen.add(item.path);
      return true;
    });
  const priority =
    priorities[
      access.isPlatformWorkspace ? "platform" : (access.role ?? "personal")
    ];
  const groups = term
    ? [
        { label: "Pages & shortcuts", items: unique(pageMatches) },
        ...search.kinds
          .filter((kind) => filter === "all" || filter === kind)
          .map((kind) => ({
            label: labels[kind],
            items: unique(
              search.results.filter((item) => item.kind === kind)
            ).slice(0, 6)
          }))
      ]
    : [
        {
          label: "Pinned shortcuts",
          items: unique(chosenPages(preferences.pinned))
        },
        {
          label: "Recent shortcuts",
          items: unique(chosenPages(preferences.recent))
        },
        {
          label: "Suggested for you",
          items: unique(chosenPages(priority)).slice(0, 6)
        }
      ];
  const visibleGroups = groups.filter((group) => group.items.length);
  const items = visibleGroups.flatMap((group) => group.items);
  const selectedIndex = Math.min(active, Math.max(0, items.length - 1));
  const selected = items[selectedIndex];
  const pinned = selected && preferences.pinned.includes(selected.path);
  const persist = (next) => {
    setPreferences(next);
    saveNavigationPreferences(access.scope, next);
  };
  const choose = (item) => {
    if (!item) return;
    if (item.kind === "pages")
      persist({
        ...preferences,
        recent: [
          item.path,
          ...preferences.recent.filter((path) => path !== item.path)
        ].slice(0, 6)
      });
    onClose();
    navigate(item.path);
  };
  const togglePin = () => {
    if (selected?.kind !== "pages") return;
    persist({
      ...preferences,
      pinned: pinned
        ? preferences.pinned.filter((path) => path !== selected.path)
        : [selected.path, ...preferences.pinned].slice(0, 5)
    });
  };
  const move = (next) => {
    if (!items.length) return;
    const index = (next + items.length) % items.length;
    setActive(index);
    requestAnimationFrame(() =>
      document
        .getElementById(`${listId}-${index}`)
        ?.scrollIntoView({ block: "nearest" })
    );
  };
  const changeFilter = (kind) => {
    setFilter(kind);
    setActive(0);
    input.current?.focus();
  };
  const context = access.isPlatformWorkspace
    ? "Platform workspace"
    : (access.membership?.organization?.name ?? "Your personal workspace");
  const searchHint = access.isPlatformWorkspace
    ? "Search organisations and applications..."
    : access.role === "admin"
      ? "Search pages, courses, people, documents..."
      : access.membership
        ? "Search pages, courses and your documents..."
        : "Search pages and your documents...";
  let rowIndex = 0;
  return (
    <Dialog.Root
      open
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="workspace-search-overlay" />
        <Dialog.Content
          ref={surface}
          className="workspace-search-dialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (previousFocus.current?.isConnected)
              previousFocus.current.focus({ preventScroll: true });
          }}
        >
          <Dialog.Title className="sr-only">Search your workspace</Dialog.Title>
          <Dialog.Description className="sr-only">
            Search permitted pages and records. Use the up and down arrow keys
            to choose a result, Enter to open it and Escape to close.
          </Dialog.Description>
          <div className="border-border flex items-center gap-3 border-b px-4 py-3.5 sm:px-5">
            <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-xl">
              <Command size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-foreground text-sm font-semibold">
                Search your workspace
              </p>
              <p className="text-muted-foreground mt-0.5 truncate text-xs">
                {context} <span aria-hidden="true">·</span> Results based on
                your access
              </p>
            </div>
            <span className="border-border bg-muted/50 text-muted-foreground hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs sm:inline-flex">
              <ShieldCheck size={12} />
              Role-aware
            </span>
            <Dialog.Close
              aria-label="Close workspace search"
              className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring grid size-9 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-2"
            >
              <X size={17} />
            </Dialog.Close>
          </div>
          <div className="workspace-search-input-shell mx-4 my-4 flex min-h-14 items-center gap-3 px-4 sm:mx-5 sm:my-5 sm:min-h-16 sm:px-5">
            {search.busy ? (
              <LoaderCircle
                size={22}
                className="text-primary shrink-0 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Search
                size={22}
                className="text-primary shrink-0"
                aria-hidden="true"
              />
            )}
            <input
              ref={input}
              role="combobox"
              aria-label="Search pages and records"
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={
                selected ? `${listId}-${selectedIndex}` : undefined
              }
              autoComplete="off"
              spellCheck={false}
              maxLength={120}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  move(selectedIndex + 1);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  move(selectedIndex - 1);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  choose(selected);
                }
              }}
              placeholder={searchHint}
              className="workspace-search-input text-foreground placeholder:text-muted-foreground/70 min-h-10 min-w-0 flex-1 rounded-none border-0 bg-transparent p-0 text-base shadow-none ring-0 outline-none focus:border-0 focus:shadow-none focus:ring-0 focus:outline-none focus-visible:border-0 focus-visible:shadow-none focus-visible:ring-0 focus-visible:outline-none sm:text-lg"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setActive(0);
                  input.current?.focus();
                }}
                className="bg-muted text-muted-foreground hover:text-foreground grid size-7 shrink-0 place-items-center rounded-md"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <div
            role="toolbar"
            aria-label="Search categories"
            className="border-border flex shrink-0 gap-1.5 overflow-x-auto border-b px-4 pb-3 sm:px-5"
          >
            {["all", "pages", ...search.kinds].map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={filter === kind}
                onClick={() => changeFilter(kind)}
                className={cn(
                  "focus-visible:ring-ring shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2",
                  filter === kind
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/50 text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {labels[kind]}
              </button>
            ))}
          </div>
          <div className="workspace-search-results">
            {!term && preferences.recent.length > 0 && (
              <div className="flex justify-end px-5 pt-2">
                <button
                  type="button"
                  onClick={() => persist({ ...preferences, recent: [] })}
                  className="text-muted-foreground hover:text-foreground text-xs underline-offset-2 hover:underline"
                >
                  Clear recent shortcuts
                </button>
              </div>
            )}
            <div
              role="listbox"
              id={listId}
              aria-label="Workspace search results"
              aria-busy={search.busy}
              className="space-y-3 p-2 sm:p-3"
            >
              {visibleGroups.map((group) => (
                <div key={group.label} role="group" aria-label={group.label}>
                  <div className="text-muted-foreground mb-1 flex items-center gap-2 px-3 pt-1.5 pb-1 text-xs font-semibold tracking-wider uppercase">
                    {group.label === "Pinned shortcuts" ? (
                      <Star size={11} />
                    ) : group.label === "Recent shortcuts" ? (
                      <History size={11} />
                    ) : (
                      <Sparkles size={11} />
                    )}
                    <span>{group.label}</span>
                    <span className="font-normal opacity-60">
                      {group.items.length}
                    </span>
                  </div>
                  {group.items.map((item) => {
                    const index = rowIndex++;
                    const Icon =
                      navigationIcons[item.icon] ?? icons[item.icon] ?? MapPin;
                    const isPinned = preferences.pinned.includes(item.path);
                    return (
                      <div
                        key={item.path}
                        id={`${listId}-${index}`}
                        role="option"
                        aria-selected={selectedIndex === index}
                        onPointerMove={() => setActive(index)}
                        onClick={() => choose(item)}
                        className={cn(
                          "group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-3 transition-colors",
                          selectedIndex === index
                            ? "bg-primary/8 ring-primary/15 ring-1 ring-inset"
                            : "hover:bg-muted/60"
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-10 shrink-0 place-items-center rounded-xl border",
                            selectedIndex === index
                              ? "border-primary/20 bg-primary/10 text-primary"
                              : "border-border bg-muted/25 text-muted-foreground"
                          )}
                        >
                          <Icon size={18} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-foreground truncate text-sm font-medium">
                              {item.label}
                            </span>
                            {isPinned && (
                              <Star
                                size={11}
                                className="text-primary shrink-0"
                                aria-label="Pinned"
                              />
                            )}
                            {item.path === pathname && (
                              <span className="text-muted-foreground hidden text-xs sm:inline">
                                Current page
                              </span>
                            )}
                          </div>
                          <p className="text-muted-foreground mt-1 truncate text-xs capitalize">
                            {item.description}
                          </p>
                        </div>
                        <NavigationBadge badge={data?.badges?.[item.path]} />
                        {selectedIndex === index ? (
                          <CornerDownLeft
                            size={15}
                            className="text-primary shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowUpRight
                            size={15}
                            className="text-muted-foreground/40 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            {!items.length && !search.busy && (
              <div className="px-6 py-10 text-center">
                <span className="bg-muted text-muted-foreground mx-auto grid size-12 place-items-center rounded-2xl">
                  <Search size={23} />
                </span>
                <h2 className="text-foreground mt-4 font-semibold">
                  No matches yet
                </h2>
                <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-sm leading-6">
                  {term.length < 2
                    ? "Type at least two characters to search your available records."
                    : "Try a shorter name, a course title or another category. Only items available to your account can appear."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    changeFilter("all");
                  }}
                  className="text-primary mt-4 text-sm font-medium"
                >
                  Back to shortcuts
                </button>
              </div>
            )}
            {search.busy && (
              <p
                role="status"
                className="text-muted-foreground px-5 py-4 text-xs"
              >
                Searching your available records…
              </p>
            )}
            {search.errors.map((error) => (
              <div
                key={error.kind}
                className="border-border bg-muted/25 mx-4 mb-2 flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
              >
                <p role="status" className="text-muted-foreground text-xs">
                  {labels[error.kind]} could not be searched.
                </p>
                <button
                  type="button"
                  onClick={() => error.retry()}
                  className="text-primary shrink-0 text-xs font-medium"
                >
                  Retry {labels[error.kind].toLowerCase()}
                </button>
              </div>
            ))}
            {term.length === 1 && (
              <p className="text-muted-foreground px-5 pb-4 text-xs">
                Keep typing to search records; page shortcuts are already
                available.
              </p>
            )}
          </div>
          <div className="border-border bg-muted/25 flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:px-5">
            <div className="text-muted-foreground hidden items-center gap-3 text-xs sm:flex">
              <span className="inline-flex items-center gap-1">
                <ArrowUp size={11} />
                <ArrowDown size={11} />
                Move
              </span>
              <span className="inline-flex items-center gap-1">
                <CornerDownLeft size={11} />
                Open
              </span>
              <span>
                <kbd className="font-sans">Esc</kbd> to close
              </span>
            </div>
            <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
              <p
                aria-live="polite"
                className="text-muted-foreground text-xs sm:sr-only"
              >
                {items.length} {items.length === 1 ? "result" : "results"}{" "}
                available
              </p>
              {selected?.kind === "pages" ? (
                <button
                  type="button"
                  onClick={togglePin}
                  disabled={!pinned && preferences.pinned.length >= 5}
                  title="Keep up to five shortcuts"
                  className="text-primary inline-flex min-h-8 items-center gap-1.5 text-xs font-medium disabled:opacity-40"
                >
                  {pinned ? <Check size={13} /> : <Pin size={13} />}{" "}
                  {pinned ? "Unpin shortcut" : "Pin shortcut"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selected}
                  onClick={() => choose(selected)}
                  className="text-primary inline-flex min-h-8 items-center gap-1.5 text-xs font-medium disabled:opacity-40"
                >
                  Open result
                  <ArrowUpRight size={13} />
                </button>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
