import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Compass,
  GraduationCap,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X
} from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { PublicNavbar } from "@/features/landing/components/PublicNavbar.jsx";
import { APP_NAME } from "@/config/constants.js";
import { DemoExplorerSkeleton } from "@/features/demo/components/DemoExplorerSkeleton.jsx";
import {
  demoQueryKeys,
  getDemoAccounts,
  getRecommendedDemoAccounts,
  startDemoSession
} from "@/features/demo/api/demo.api.js";
import { useDemoConfiguration } from "@/features/demo/hooks/useDemoConfiguration.js";
import { logout } from "@/features/auth/api/auth.api.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useOrganizationStore } from "@/stores/organization.store.js";

const roleOptions = [
  { value: "", label: "All roles" },
  { value: "organization_admin", label: "Organization administrator" },
  { value: "trainer", label: "Trainer" },
  { value: "trainee", label: "Trainee" },
  { value: "platform_admin", label: "Platform administrator" }
];

const roleShortLabels = {
  "": "All roles",
  organization_admin: "Org admin",
  trainer: "Trainer",
  trainee: "Trainee",
  platform_admin: "Platform admin"
};

const roleStyles = {
  platform_admin: {
    icon: ShieldCheck,
    surface: "bg-primary/10 text-primary border-primary/20",
    bar: "bg-primary",
    hover: "hover:border-primary/40"
  },
  organization_admin: {
    icon: Building2,
    surface: "bg-secondary/10 text-secondary border-secondary/20",
    bar: "bg-secondary",
    hover: "hover:border-secondary/40"
  },
  trainer: {
    icon: UsersRound,
    surface: "bg-success-surface text-success border-success/25",
    bar: "bg-success",
    hover: "hover:border-success/40"
  },
  trainee: {
    icon: GraduationCap,
    surface: "bg-accent text-accent-foreground border-border",
    bar: "bg-primary/70",
    hover: "hover:border-primary/35"
  }
};

function AccountCard({ account, recommended = false, onOpen, pending }) {
  const visual = roleStyles[account.role] ?? roleStyles.trainee;
  const Icon = visual.icon;
  return (
    <Card
      className={`group relative flex min-w-0 flex-col overflow-hidden rounded-2xl p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${visual.hover}`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100 ${visual.bar}`}
      />
      <div className="flex items-start justify-between gap-3">
        <div
          className={`grid size-11 shrink-0 place-items-center rounded-2xl border transition-transform duration-200 group-hover:scale-105 ${visual.surface}`}
        >
          <Icon size={20} aria-hidden="true" />
        </div>
        {recommended ? (
          <Badge tone="success" className="shrink-0">
            <Sparkles size={11} className="mr-1" aria-hidden="true" />
            Recommended
          </Badge>
        ) : null}
      </div>
      <h3 className="text-foreground mt-4 text-base leading-snug font-semibold">
        <span className="group-hover:decoration-primary/60 underline decoration-transparent decoration-1 underline-offset-4 transition-[text-decoration-color] duration-200">
          {account.name}
        </span>
      </h3>
      <p className="text-muted-foreground mt-1 text-xs break-all sm:text-sm">
        {account.email}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge tone="neutral">{account.roleLabel}</Badge>
        {account.organization ? (
          <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1.5 text-xs">
            <Building2 size={13} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{account.organization.name}</span>
          </span>
        ) : null}
      </div>
      <p className="text-muted-foreground mt-4 min-h-10 flex-1 text-sm leading-5">
        {account.recommendation}
      </p>
      <Button
        className="mt-5 w-full rounded-xl"
        onClick={() => onOpen(account)}
        loading={pending}
        disabled={pending}
      >
        Open {account.role === "trainee" ? "learner" : "workspace"}
        <ArrowRight size={16} aria-hidden="true" />
      </Button>
    </Card>
  );
}

function AccountSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="border-border bg-card animate-pulse rounded-2xl border p-5"
    >
      <div className="flex items-start justify-between">
        <div className="bg-muted size-11 rounded-2xl" />
        <div className="bg-muted h-5 w-24 rounded-full" />
      </div>
      <div className="bg-muted mt-5 h-4 w-2/3 rounded" />
      <div className="bg-muted mt-2.5 h-3 w-4/5 rounded" />
      <div className="bg-muted mt-5 h-6 w-28 rounded-full" />
      <div className="bg-muted mt-4 h-3 w-full rounded" />
      <div className="bg-muted mt-2 h-3 w-3/4 rounded" />
      <div className="bg-muted mt-6 h-10 rounded-xl" />
    </div>
  );
}

const demoHighlights = [
  {
    icon: ShieldCheck,
    title: "Hands-on sample workspace",
    description:
      "Create and update records inside an isolated seeded organization."
  },
  {
    icon: Compass,
    title: "Seeded account access",
    description:
      "Choose an account to start a normal application session without entering the shared seed password."
  },
  {
    icon: RefreshCw,
    title: "Instant switching",
    description:
      "Move between learner, trainer, and administrator perspectives cleanly from any screen."
  }
];

export function DemoExplorerPage() {
  const configuration = useDemoConfiguration();
  const currentUser = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [stableSearch, setStableSearch] = useState("");
  const [role, setRole] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [page, setPage] = useState(1);
  const [switchAccount, setSwitchAccount] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStableSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const accounts = useQuery({
    queryKey: demoQueryKeys.accounts({
      search: stableSearch,
      role,
      organizationId,
      page,
      limit: 12
    }),
    queryFn: () =>
      getDemoAccounts({
        search: stableSearch,
        ...(role ? { role } : {}),
        ...(organizationId ? { organizationId } : {}),
        page,
        limit: 12
      }),
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
    enabled: configuration.data?.enabled === true
  });
  const recommended = useQuery({
    queryKey: demoQueryKeys.recommended,
    queryFn: getRecommendedDemoAccounts,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    enabled: configuration.data?.enabled === true
  });

  const loginMutation = useMutation({
    mutationFn: async (account) => {
      setError("");
      if (currentUser && !currentUser.isDemoSession) {
        await logout();
        useAuthStore.getState().clearSession();
        useOrganizationStore.getState().clearSelectedOrganization();
        client.clear();
      }
      return startDemoSession(account.id);
    },
    onSuccess: (session) => {
      client.clear();
      useOrganizationStore.getState().clearSelectedOrganization();
      if (session.user.demoOrganizationId) {
        useOrganizationStore
          .getState()
          .setSelectedOrganizationId(session.user.demoOrganizationId);
      }
      useAuthStore.getState().setSession(session);
      setSwitchAccount(null);
      navigate(
        session.user.demoRole === "platform_admin"
          ? "/workspace/platform-dashboard"
          : "/workspace",
        { replace: true }
      );
    },
    onError: (failure) => {
      setError(
        failure?.response?.data?.message ??
          failure.message ??
          "This demo account could not be opened. Try another account."
      );
    }
  });

  function openAccount(account) {
    if (currentUser) {
      setSwitchAccount(account);
    } else {
      loginMutation.mutate(account);
    }
  }

  function confirmSwitch() {
    if (switchAccount) loginMutation.mutate(switchAccount);
  }

  function clearFilters() {
    setSearch("");
    setStableSearch("");
    setRole("");
    setOrganizationId("");
    setPage(1);
  }

  const availableRoles = configuration.data?.roles ?? {};
  const visibleRoleOptions = roleOptions.filter(
    (option) => !option.value || availableRoles[option.value]
  );
  const enabledRoleCount = Object.values(availableRoles).filter(Boolean).length;
  const orgCount = configuration.data?.organizations?.length ?? 0;
  const recommendationItems = recommended.data?.items ?? [];
  const hasFilters = Boolean(stableSearch || role || organizationId);
  const currentYear = new Date().getFullYear();

  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col overflow-x-clip">
      <PublicNavbar
        navigation={[]}
        showDemoLink={false}
        mobileNavigationId="demo-mobile-navigation"
      />

      <main className="relative isolate flex-1">
        {/* Ambient backdrop matching the landing page */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] overflow-hidden"
        >
          <div className="bg-primary/[0.07] absolute top-0 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full blur-[120px]" />
          <div className="absolute inset-0 [background-image:linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] [background-size:64px_64px] opacity-[0.03]" />
          <div className="from-background absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t to-transparent" />
        </div>

        {configuration.isPending ? (
          <DemoExplorerSkeleton />
        ) : (
          <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
            {/* Hero header */}
            <div className="mx-auto max-w-3xl text-center">
              <div className="border-border/80 bg-card/80 text-primary mx-auto inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur">
                <Compass size={14} aria-hidden="true" />
                Explore Ascendra
              </div>
              <h1 className="text-foreground mt-5 text-3xl leading-[1.12] font-bold tracking-[-0.035em] text-balance sm:text-5xl">
                Find a workspace{" "}
                <span className="text-primary decoration-primary/35 hover:decoration-primary underline decoration-2 underline-offset-8 transition-[text-decoration-color] duration-300">
                  to explore
                </span>
              </h1>
              <p className="text-muted-foreground mx-auto mt-4 max-w-2xl text-base leading-7 text-pretty sm:text-lg">
                Explore Ascendra using a fully functional sample account. Use a
                seeded workspace to try real workflows as an organization
                leader, trainer, or learner.
              </p>

              {configuration.data?.enabled ? (
                <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5 text-xs font-medium">
                  <span className="border-border bg-card/80 text-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5">
                    <ShieldCheck
                      size={14}
                      className="text-success"
                      aria-hidden="true"
                    />
                    <span className="tabular-nums">{enabledRoleCount}</span>{" "}
                    enabled {enabledRoleCount === 1 ? "role" : "roles"}
                  </span>
                  {orgCount > 0 ? (
                    <span className="border-border bg-card/80 text-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5">
                      <Building2
                        size={14}
                        className="text-secondary"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">{orgCount}</span> sample{" "}
                      {orgCount === 1 ? "organisation" : "organisations"}
                    </span>
                  ) : null}
                  {accounts.data?.total ? (
                    <span className="border-border bg-card/80 text-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5">
                      <UsersRound
                        size={14}
                        className="text-primary"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">
                        {accounts.data.total}
                      </span>{" "}
                      demo accounts
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {configuration.isError ? (
              <Card className="mx-auto mt-12 max-w-2xl rounded-2xl p-8 text-center">
                <h2 className="text-foreground text-lg font-semibold">
                  Demo accounts are unavailable
                </h2>
                <p className="text-muted-foreground mt-2 text-sm">
                  We could not load demo access right now. Please try again
                  shortly.
                </p>
                <Button
                  className="mt-5"
                  onClick={() => configuration.refetch()}
                >
                  Try again
                </Button>
              </Card>
            ) : !configuration.data?.enabled ? (
              <Card className="mx-auto mt-12 max-w-2xl rounded-2xl p-8 text-center">
                <span className="bg-muted text-muted-foreground mx-auto grid size-12 place-items-center rounded-2xl">
                  <Compass size={24} aria-hidden="true" />
                </span>
                <h2 className="text-foreground mt-4 text-lg font-semibold">
                  Demo access is currently turned off
                </h2>
                <p className="text-muted-foreground mt-2 text-sm leading-6">
                  You can still explore Ascendra by returning to the overview or
                  signing in to your workspace.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Button asChild variant="outline">
                    <Link to="/">Back to overview</Link>
                  </Button>
                  <Button asChild>
                    <Link to="/sign-in">Sign in</Link>
                  </Button>
                </div>
              </Card>
            ) : (
              <>
                {/* Recommended accounts */}
                {recommendationItems.length ? (
                  <section
                    className="mt-14"
                    aria-labelledby="recommended-heading"
                  >
                    <div className="mb-5 flex items-end justify-between gap-4">
                      <div>
                        <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                          A good place to start
                        </p>
                        <h2
                          id="recommended-heading"
                          className="text-foreground mt-1 text-xl font-semibold sm:text-2xl"
                        >
                          Recommended workspaces
                        </h2>
                      </div>
                      <Award
                        className="text-secondary hidden sm:block"
                        size={22}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      {recommendationItems.map((account) => (
                        <AccountCard
                          key={account.id}
                          account={account}
                          recommended
                          onOpen={openAccount}
                          pending={loginMutation.isPending}
                        />
                      ))}
                    </div>
                  </section>
                ) : recommended.isPending ? (
                  <section
                    className="mt-14"
                    aria-label="Loading recommended demo workspaces"
                    aria-busy="true"
                  >
                    <div role="status" className="sr-only">
                      Loading recommended workspaces.
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      <AccountSkeleton />
                      <AccountSkeleton />
                      <AccountSkeleton />
                      <AccountSkeleton />
                    </div>
                  </section>
                ) : null}

                {/* Search, filter chips, and full list */}
                <section
                  className="mt-14"
                  aria-labelledby="all-accounts-heading"
                >
                  <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2
                        id="all-accounts-heading"
                        className="text-foreground text-xl font-semibold sm:text-2xl"
                      >
                        Browse all demo accounts
                      </h2>
                      <p className="text-muted-foreground mt-1 text-sm">
                        Search by name, email, or organisation, then narrow by
                        role.
                      </p>
                    </div>
                    {hasFilters ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="self-start sm:self-auto"
                        onClick={clearFilters}
                      >
                        <X size={14} aria-hidden="true" />
                        Clear filters
                      </Button>
                    ) : null}
                  </div>

                  {/* Quick role filter pills */}
                  {visibleRoleOptions.length > 2 ? (
                    <div
                      role="group"
                      aria-label="Quick role filters"
                      className="mb-4 flex flex-wrap gap-2"
                    >
                      {visibleRoleOptions.map((option) => {
                        const active = role === option.value;
                        return (
                          <button
                            key={option.value || "all"}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setRole(option.value);
                              setPage(1);
                            }}
                            className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold transition-all duration-200 ${
                              active
                                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                            }`}
                          >
                            {roleShortLabels[option.value] ?? option.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* Toolbar */}
                  <div className="border-border bg-card grid gap-3 rounded-2xl border p-3 shadow-sm sm:grid-cols-[minmax(14rem,1.4fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)] sm:p-4">
                    <label className="relative block min-w-0">
                      <span className="sr-only">Search demo accounts</span>
                      <Search
                        className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2"
                        size={17}
                        aria-hidden="true"
                      />
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search name, email or organization"
                        className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring min-h-11 w-full rounded-xl border pr-9 pl-10 text-sm outline-none focus-visible:ring-2"
                      />
                      {search ? (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => setSearch("")}
                          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-md"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      ) : null}
                    </label>
                    <label className="min-w-0">
                      <span className="sr-only">Filter by role</span>
                      <select
                        value={role}
                        onChange={(event) => {
                          setRole(event.target.value);
                          setPage(1);
                        }}
                        className="border-input bg-background text-foreground focus-visible:ring-ring min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
                      >
                        {visibleRoleOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="min-w-0">
                      <span className="sr-only">Filter by organization</span>
                      <select
                        value={organizationId}
                        onChange={(event) => {
                          setOrganizationId(event.target.value);
                          setPage(1);
                        }}
                        className="border-input bg-background text-foreground focus-visible:ring-ring min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
                      >
                        <option value="">All organizations</option>
                        {(configuration.data.organizations ?? []).map(
                          (organization) => (
                            <option
                              key={organization.id}
                              value={organization.id}
                            >
                              {organization.name}
                            </option>
                          )
                        )}
                      </select>
                    </label>
                  </div>

                  {error ? (
                    <p
                      role="alert"
                      className="border-destructive/30 bg-destructive/5 text-destructive mt-4 rounded-xl border p-3.5 text-sm"
                    >
                      {error}
                    </p>
                  ) : null}

                  {accounts.isPending ? (
                    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <AccountSkeleton />
                      <AccountSkeleton />
                      <AccountSkeleton />
                    </div>
                  ) : accounts.isError ? (
                    <Card className="mt-5 rounded-2xl p-7 text-center">
                      <p className="text-muted-foreground text-sm">
                        We could not load accounts. Please retry.
                      </p>
                      <Button
                        variant="outline"
                        className="mt-4"
                        onClick={() => accounts.refetch()}
                      >
                        Retry
                      </Button>
                    </Card>
                  ) : !accounts.data?.items?.length ? (
                    <Card className="mt-5 rounded-2xl p-8 text-center">
                      <span className="bg-muted text-muted-foreground mx-auto grid size-11 place-items-center rounded-2xl">
                        <BookOpen size={20} aria-hidden="true" />
                      </span>
                      <h3 className="text-foreground mt-3 font-semibold">
                        No matching demo accounts
                      </h3>
                      <p className="text-muted-foreground mt-1 text-sm">
                        Try another search or remove one of the active filters.
                      </p>
                      {hasFilters ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-4"
                          onClick={clearFilters}
                        >
                          Reset filters
                        </Button>
                      ) : null}
                    </Card>
                  ) : (
                    <>
                      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {accounts.data.items.map((account) => (
                          <AccountCard
                            key={account.id}
                            account={account}
                            onOpen={openAccount}
                            pending={loginMutation.isPending}
                          />
                        ))}
                      </div>
                      <div className="mt-6 flex flex-col items-center justify-between gap-3 sm:flex-row">
                        <p className="text-muted-foreground text-sm tabular-nums">
                          {accounts.data.total} demo accounts · page{" "}
                          {accounts.data.page} of{" "}
                          {Math.max(accounts.data.totalPages, 1)}
                        </p>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            disabled={page <= 1}
                            onClick={() => setPage((value) => value - 1)}
                          >
                            Previous
                          </Button>
                          <Button
                            variant="outline"
                            disabled={page >= accounts.data.totalPages}
                            onClick={() => setPage((value) => value + 1)}
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </section>
              </>
            )}

            {/* How demo mode works */}
            <section
              aria-label="How demo mode works"
              className="mt-16 grid gap-4 sm:grid-cols-3"
            >
              {demoHighlights.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="border-border bg-card/70 rounded-2xl border p-5"
                  >
                    <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-xl">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <h3 className="text-foreground mt-4 text-sm font-semibold">
                      {item.title}
                    </h3>
                    <p className="text-muted-foreground mt-1.5 text-xs leading-5 sm:text-sm">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </section>
          </div>
        )}
      </main>

      {/* Branded footer matching Ascendra's theme */}
      <footer className="border-border bg-card border-t">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-7" />
            <span className="text-foreground text-sm font-semibold">
              {APP_NAME}
            </span>
            <span className="text-muted-foreground text-xs">
              · © {currentYear}
            </span>
          </div>
          <div className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="text-success shrink-0"
                size={14}
                aria-hidden="true"
              />
              Changes stay within seeded sample data
            </span>
            <Link
              to="/"
              className="hover:text-primary hover:decoration-primary/60 underline decoration-transparent underline-offset-4 transition-colors"
            >
              Overview
            </Link>
            <Link
              to="/sign-in"
              className="hover:text-primary hover:decoration-primary/60 underline decoration-transparent underline-offset-4 transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/get-started"
              className="hover:text-primary hover:decoration-primary/60 underline decoration-transparent underline-offset-4 transition-colors"
            >
              Get started
            </Link>
          </div>
        </div>
      </footer>

      <ConfirmDialog
        open={Boolean(switchAccount)}
        onOpenChange={(open) => {
          if (!open) setSwitchAccount(null);
        }}
        title="Open this demo workspace?"
        description="Your current session will end and its unsaved workspace changes may be lost. You can switch back at any time."
        detail={
          switchAccount
            ? `${switchAccount.name} · ${switchAccount.roleLabel}`
            : undefined
        }
        confirmLabel="Switch demo account"
        pendingLabel="Opening workspace…"
        pending={loginMutation.isPending}
        onConfirm={confirmSwitch}
      />
    </div>
  );
}
