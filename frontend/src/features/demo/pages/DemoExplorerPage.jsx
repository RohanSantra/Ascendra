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
  Search,
  ShieldCheck,
  UsersRound
} from "lucide-react";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { DemoEntryLink } from "@/features/demo/components/DemoEntryLink.jsx";
import {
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

const roleStyles = {
  platform_admin: {
    icon: ShieldCheck,
    surface: "bg-primary/10 text-primary border-primary/20"
  },
  organization_admin: {
    icon: Building2,
    surface: "bg-secondary/10 text-secondary border-secondary/20"
  },
  trainer: {
    icon: UsersRound,
    surface: "bg-success-surface text-success border-success/25"
  },
  trainee: {
    icon: GraduationCap,
    surface: "bg-accent text-accent-foreground border-border"
  }
};

function AccountCard({ account, recommended = false, onOpen, pending }) {
  const visual = roleStyles[account.role] ?? roleStyles.trainee;
  const Icon = visual.icon;
  return (
    <Card className="flex min-w-0 flex-col p-5 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div
          className={`grid size-11 shrink-0 place-items-center rounded-2xl border ${visual.surface}`}
        >
          <Icon size={20} aria-hidden="true" />
        </div>
        {recommended ? <Badge tone="success">Recommended</Badge> : null}
      </div>
      <h3 className="text-foreground mt-4 text-base font-semibold">
        {account.name}
      </h3>
      <p className="text-muted-foreground mt-1 text-sm break-all">
        {account.email}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge tone="neutral">{account.roleLabel}</Badge>
        {account.organization ? (
          <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1.5 text-xs">
            <Building2 size={13} aria-hidden="true" />
            <span className="truncate">{account.organization.name}</span>
          </span>
        ) : null}
      </div>
      <p className="text-muted-foreground mt-4 min-h-10 text-sm leading-5">
        {account.recommendation}
      </p>
      <Button
        className="mt-5 w-full"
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
      <div className="bg-muted size-11 rounded-2xl" />
      <div className="bg-muted mt-5 h-4 w-2/3 rounded" />
      <div className="bg-muted mt-3 h-3 w-4/5 rounded" />
      <div className="bg-muted mt-6 h-10 rounded-xl" />
    </div>
  );
}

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
    queryKey: ["demo", "accounts", stableSearch, role, organizationId, page],
    queryFn: () =>
      getDemoAccounts({
        search: stableSearch,
        ...(role ? { role } : {}),
        ...(organizationId ? { organizationId } : {}),
        page,
        limit: 12
      }),
    enabled: configuration.data?.enabled === true
  });
  const recommended = useQuery({
    queryKey: ["demo", "recommended"],
    queryFn: getRecommendedDemoAccounts,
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
          ? "/workspace/demo-admin"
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

  const availableRoles = configuration.data?.roles ?? {};
  const visibleRoleOptions = roleOptions.filter(
    (option) => !option.value || availableRoles[option.value]
  );
  const recommendationItems = recommended.data?.items ?? [];

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <div className="border-primary/20 bg-primary/5 text-primary mx-auto inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold">
          <Compass size={14} aria-hidden="true" /> Explore Ascendra
        </div>
        <h1 className="text-foreground mt-5 text-3xl font-bold tracking-tight sm:text-5xl">
          Find a workspace to explore
        </h1>
        <p className="text-muted-foreground mx-auto mt-4 max-w-2xl text-base leading-7 sm:text-lg">
          Browse read-only demo accounts and see Ascendra from the perspective
          of platform teams, organization leaders, trainers and learners.
        </p>
      </div>

      {configuration.isPending ? (
        <div className="mx-auto mt-12 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AccountSkeleton />
          <AccountSkeleton />
          <AccountSkeleton />
        </div>
      ) : configuration.isError ? (
        <Card className="mx-auto mt-10 max-w-2xl p-6 text-center">
          <h2 className="text-lg font-semibold">
            Demo accounts are unavailable
          </h2>
          <p className="text-muted-foreground mt-2 text-sm">
            We could not load demo access right now. Please try again shortly.
          </p>
          <Button className="mt-5" onClick={() => configuration.refetch()}>
            Try again
          </Button>
        </Card>
      ) : !configuration.data?.enabled ? (
        <Card className="mx-auto mt-10 max-w-2xl p-7 text-center">
          <Compass
            className="text-muted-foreground mx-auto"
            size={28}
            aria-hidden="true"
          />
          <h2 className="text-foreground mt-4 text-lg font-semibold">
            Demo access is currently turned off
          </h2>
          <p className="text-muted-foreground mt-2 text-sm leading-6">
            You can still explore Ascendra by signing in to your workspace.
          </p>
          <Button asChild className="mt-5">
            <Link to="/sign-in">Sign in</Link>
          </Button>
        </Card>
      ) : (
        <>
          {recommendationItems.length ? (
            <section className="mt-12" aria-labelledby="recommended-heading">
              <div className="mb-5 flex items-end justify-between gap-4">
                <div>
                  <p className="text-primary text-xs font-semibold tracking-wider uppercase">
                    A good place to start
                  </p>
                  <h2
                    id="recommended-heading"
                    className="text-foreground mt-1 text-xl font-semibold"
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
          ) : null}

          <section className="mt-12" aria-labelledby="all-accounts-heading">
            <div className="mb-5">
              <h2
                id="all-accounts-heading"
                className="text-foreground text-xl font-semibold"
              >
                Browse all demo accounts
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Search by name, email or organization, then filter to a role.
              </p>
            </div>
            <div className="border-border bg-card grid gap-3 rounded-2xl border p-3 sm:grid-cols-[minmax(14rem,1.4fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)] sm:p-4">
              <label className="relative block">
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
                  className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring min-h-11 w-full rounded-xl border pr-3 pl-10 text-sm outline-none focus-visible:ring-2"
                />
              </label>
              <label>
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
              <label>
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
                      <option key={organization.id} value={organization.id}>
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
                className="border-destructive/30 bg-destructive/5 text-destructive mt-4 rounded-xl border p-3 text-sm"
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
              <Card className="mt-5 p-6 text-center">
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
              <Card className="mt-5 p-8 text-center">
                <BookOpen
                  className="text-muted-foreground mx-auto"
                  size={25}
                  aria-hidden="true"
                />
                <h3 className="text-foreground mt-3 font-semibold">
                  No matching demo accounts
                </h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  Try another search or remove one of the filters.
                </p>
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
                <div className="mt-5 flex flex-col items-center justify-between gap-3 sm:flex-row">
                  <p className="text-muted-foreground text-sm">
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

      <div className="text-muted-foreground mx-auto mt-12 flex max-w-3xl flex-col items-center gap-3 text-center text-sm sm:flex-row sm:justify-center">
        <CheckCircle2
          className="text-success shrink-0"
          size={17}
          aria-hidden="true"
        />
        <span>
          Demo workspaces are read-only and use isolated sample organizations.
        </span>
        <DemoEntryLink entryPoint="landing" compact />
      </div>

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
    </main>
  );
}
