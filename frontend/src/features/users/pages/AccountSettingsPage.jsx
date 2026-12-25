import { Link, useSearchParams } from "react-router";
import { lazy, Suspense, useState } from "react";
import {
  ArrowRight,
  Bell,
  FileText,
  HelpCircle,
  Check,
  LayoutGrid,
  LockKeyhole,
  LogOut,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  UserRound,
  Users
} from "@/components/ui/icons.jsx";
import { toast } from "sonner";

import {
  ProfileAvatar,
  ProfilePictureSettings
} from "@/components/shared/ProfilePicture.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { DataViewToggle } from "@/components/shared/DataViewToggle.jsx";
import { ActiveSessions } from "@/features/users/components/ActiveSessions.jsx";
import { useThemeStore } from "@/stores/theme.store.js";
import {
  clearCollectionViewOverrides,
  readDefaultCollectionView,
  saveDefaultCollectionView,
  saveTableDensity,
  useTableDensity
} from "@/lib/ui/viewPreferences.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useAuthActions } from "@/features/auth/hooks/useAuthActions.js";

/**
 * Describes an appearance preference option.
 *
 * @param {{ value: string, label: string, description: string, icon: React.ElementType, selected: boolean, onSelect: () => void }} props
 * @returns {JSX.Element}
 */
function ThemeOption({
  value,
  label,
  description,
  icon: Icon,
  selected,
  onSelect
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      data-theme-option={value}
      className={`focus-visible:ring-ring relative flex min-w-0 flex-1 items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none ${
        selected
          ? "border-primary bg-primary/5"
          : "border-border bg-background hover:bg-muted/50"
      }`}
    >
      <div
        className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${
          selected
            ? "bg-primary/10 text-primary"
            : "bg-muted text-muted-foreground"
        }`}
      >
        <Icon className="size-5" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1">
        <span className="text-foreground block text-sm font-semibold">
          {label}
        </span>
        <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
          {description}
        </span>
      </div>

      {selected && (
        <span className="bg-primary text-primary-foreground flex size-5 shrink-0 items-center justify-center rounded-full">
          <Check className="size-3.5" aria-hidden="true" />
        </span>
      )}
    </button>
  );
}

/**
 * Renders a navigation row for an account setting.
 *
 * @param {{ icon: React.ElementType, title: string, description: string, to: string, actionLabel: string }} props
 * @returns {JSX.Element}
 */
function SettingsLink({ icon: Icon, title, description, to, actionLabel }) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
          <Icon className="size-5" aria-hidden="true" />
        </div>

        <div className="min-w-0">
          <h3 className="text-foreground text-sm font-semibold">{title}</h3>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
        <Link to={to}>
          {actionLabel}
          <ArrowRight className="ml-2 size-4" />
        </Link>
      </Button>
    </div>
  );
}

/** Notification controls load only when that settings section is opened. */
const NotificationPreferences = lazy(() =>
  import("@/features/settings/SettingsPages.jsx").then((module) => ({
    default: module.NotificationPreferencesPage
  }))
);

const SECTIONS = [
  {
    id: "overview",
    title: "Account overview",
    description: "Identity and account details",
    icon: UserRound
  },
  {
    id: "profile",
    title: "Profile & documents",
    description: "Picture, qualifications and documents",
    icon: FileText,
    tenantOnly: true
  },
  {
    id: "appearance",
    title: "Appearance",
    description: "Light, dark or device theme",
    icon: Palette
  },
  {
    id: "display",
    title: "Data display",
    description: "Default view and table spacing",
    icon: LayoutGrid
  },
  {
    id: "notifications",
    title: "Notifications",
    description: "Delivery channels and reminders",
    icon: Bell
  },
  {
    id: "security",
    title: "Security & access",
    description: "Password and sign-out controls",
    icon: ShieldCheck
  },
  {
    id: "help",
    title: "Help & privacy",
    description: "Support and account requests",
    icon: HelpCircle
  }
];
const readable = (value) =>
  value
    ? String(value)
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
    : "Not available";

/** Account settings use URL-backed sections so links, refresh and back navigation work. */
export function AccountSettingsPage() {
  const [params] = useSearchParams();
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const [defaultView, setDefaultView] = useState(
    () => readDefaultCollectionView() ?? "list"
  );
  const tableDensity = useTableDensity();
  const user = useAuthStore((state) => state.user);
  const platform = user?.platformRole === "platform_admin";
  const sections = SECTIONS.filter(
    (section) => !section.tenantOnly || !platform
  );
  const selected =
    sections.find((section) => section.id === params.get("section")) ??
    sections[0];
  const { signOut, signOutAll } = useAuthActions();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [pictureOpen, setPictureOpen] = useState(false);
  const name =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    "Your account";

  function handleThemeChange(value) {
    if (value === theme) return;
    setTheme(value);
    toast.success("Appearance preference saved.");
  }
  function handleDefaultViewChange(value) {
    setDefaultView(value);
    saveDefaultCollectionView(value);
    toast.success("Default data view saved.");
  }
  function handleTableDensityChange(value) {
    saveTableDensity(value);
    toast.success("Table spacing saved.");
  }
  function handleResetCollectionViews() {
    saveDefaultCollectionView(defaultView);
    clearCollectionViewOverrides();
    toast.success("All collections now use the default data view.");
  }
  async function handleSignOutAll() {
    setSigningOut(true);
    try {
      await signOutAll();
    } catch (error) {
      toast.error(error?.message || "Unable to sign out all sessions.");
    } finally {
      setSigningOut(false);
      setConfirmSignOut(false);
    }
  }

  async function handleSignOutCurrent() {
    setSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      toast.error(error?.message || "Unable to sign out this browser.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Your account"
        title="Account settings"
        help={{
          title: "Where to change your preferences",
          content:
            "Choose Appearance for your theme, Data display for collection and table defaults, Notifications for alerts, or Security for your sessions and password."
        }}
        description="Manage your profile, preferences, notifications and account security in one place."
      />
      <Card className="border-border/80 flex min-w-0 flex-col gap-5 rounded-2xl p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <ProfileAvatar className="size-14 text-lg" />
          <div className="min-w-0">
            <p className="font-semibold break-words">{name}</p>
            <p className="text-muted-foreground mt-1 text-sm break-all">
              {user?.email || "Account email unavailable"}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge>
                {platform ? "Platform administrator" : "Personal account"}
              </Badge>
              <Badge tone={user?.status === "active" ? "success" : "neutral"}>
                {readable(user?.status)}
              </Badge>
            </div>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
          onClick={() => setPictureOpen(true)}
        >
          Change profile picture
        </Button>
      </Card>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <nav
          aria-label="Account settings sections"
          className="bg-card border-border/80 min-w-0 rounded-2xl border p-2 shadow-sm lg:sticky lg:top-5"
        >
          <p className="text-muted-foreground px-3 py-2 text-xs font-semibold tracking-wide uppercase">
            Settings
          </p>
          <div className="grid min-w-0 grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {sections.map(({ id, title, description, icon: Icon }) => (
              <Link
                key={id}
                to={`?section=${id}`}
                aria-current={selected.id === id ? "page" : undefined}
                className={`focus-visible:ring-ring flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-2 py-2.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-offset-2 sm:gap-3 sm:px-3 ${selected.id === id ? "bg-primary/10 text-primary shadow-sm" : "hover:bg-accent"}`}
              >
                <Icon
                  size={18}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block text-xs leading-4 font-semibold break-words sm:text-sm">
                    {title}
                  </span>
                  <span className="text-muted-foreground mt-1 hidden text-xs leading-5 lg:block">
                    {description}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </nav>

        <section
          key={selected.id}
          aria-label={selected.title}
          className="min-w-0 space-y-5"
        >
          <div>
            <h2 className="text-xl font-semibold">{selected.title}</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {selected.description}
            </p>
          </div>

          {selected.id === "overview" && (
            <>
              <Card className="min-w-0 space-y-4">
                <h3 className="font-semibold">Account details</h3>
                <dl className="grid gap-5 border-t pt-4 sm:grid-cols-2">
                  {[
                    ["Full name", name],
                    ["Email address", user?.email],
                    ["Phone number", user?.phone],
                    ["Account status", readable(user?.status)]
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-muted-foreground text-xs">{label}</dt>
                      <dd className="mt-1 text-sm [overflow-wrap:anywhere] break-words">
                        {value || "Not provided"}
                      </dd>
                    </div>
                  ))}
                </dl>
                <SettingsLink
                  icon={UserRound}
                  title="Personal profile"
                  description="Review your contact information and account identity."
                  to="/workspace/profile"
                  actionLabel="View profile"
                />
              </Card>
              <Card className="min-w-0 divide-y">
                <SettingsLink
                  icon={Bell}
                  title="Notification preferences"
                  description="Choose your delivery channels and the updates you receive."
                  to="?section=notifications"
                  actionLabel="Manage notifications"
                />
                <SettingsLink
                  icon={ShieldCheck}
                  title="Account security"
                  description="Change your password or end account sessions."
                  to="?section=security"
                  actionLabel="Review security"
                />
                {!platform && (
                  <SettingsLink
                    icon={Users}
                    title="Organization memberships"
                    description="Review your applications, roles and organization access."
                    to="/workspace/journey"
                    actionLabel="View memberships"
                  />
                )}
              </Card>
            </>
          )}

          {selected.id === "profile" && (
            <Card className="min-w-0 divide-y">
              <SettingsLink
                icon={UserRound}
                title="Personal profile"
                description="View the personal details associated with your account."
                to="/workspace/profile"
                actionLabel="View profile"
              />
              {!platform && (
                <SettingsLink
                  icon={FileText}
                  title="Professional profile & documents"
                  description="Manage your resume, certificates, qualifications and work experience before applying to organizations."
                  to="/workspace/professional-profile"
                  actionLabel="Manage documents"
                />
              )}
              <SettingsLink
                icon={Users}
                title="Memberships & applications"
                description="Check organization access, membership status and pending requests."
                to="/workspace/journey"
                actionLabel="View memberships"
              />
            </Card>
          )}

          {selected.id === "appearance" && (
            <Card className="space-y-5">
              <h3 className="font-semibold">Theme preference</h3>
              <p className="text-muted-foreground text-sm leading-6">
                Choose a comfortable appearance. Your choice is saved on this
                browser and applied immediately.
              </p>
              <div className="grid gap-3 xl:grid-cols-3">
                {[
                  {
                    value: "light",
                    label: "Light",
                    icon: Sun,
                    description: "A bright, clean appearance."
                  },
                  {
                    value: "dark",
                    label: "Dark",
                    icon: Moon,
                    description:
                      "A darker appearance for low-light environments."
                  },
                  {
                    value: "system",
                    label: "System",
                    icon: Monitor,
                    description: "Follow your device's appearance setting."
                  }
                ].map((option) => (
                  <ThemeOption
                    key={option.value}
                    {...option}
                    selected={theme === option.value}
                    onSelect={() => handleThemeChange(option.value)}
                  />
                ))}
              </div>
              <p className="text-muted-foreground text-xs">
                Current preference: {readable(theme)}
              </p>
            </Card>
          )}

          {selected.id === "display" && (
            <Card className="space-y-6">
              <div>
                <h3 className="font-semibold">Default collection view</h3>
                <p className="text-muted-foreground mt-1 text-sm leading-6">
                  Choose how tables and card collections open across the
                  workspace. A layout you choose on an individual page is
                  remembered until you reset page-specific choices.
                </p>
              </div>

              <DataViewToggle
                value={defaultView}
                onChange={handleDefaultViewChange}
                label="Default collection layout"
              />

              <div className="border-border space-y-3 border-t pt-5">
                <div>
                  <h3 className="font-semibold">Table row spacing</h3>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Comfortable shows more breathing room; Compact fits more
                    records on screen.
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Table row spacing"
                  className="grid gap-2 sm:grid-cols-2"
                >
                  {[
                    {
                      value: "comfortable",
                      title: "Comfortable",
                      description: "More room to scan each row."
                    },
                    {
                      value: "compact",
                      title: "Compact",
                      description: "More records visible at once."
                    }
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={tableDensity === option.value}
                      onClick={() => handleTableDensityChange(option.value)}
                      className={`focus-visible:ring-ring min-h-16 rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none ${
                        tableDensity === option.value
                          ? "border-primary bg-primary/5"
                          : "border-border bg-background hover:bg-muted/50"
                      }`}
                    >
                      <span className="text-foreground block text-sm font-semibold">
                        {option.title}
                      </span>
                      <span className="text-muted-foreground mt-1 block text-xs leading-5">
                        {option.description}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-border flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-muted-foreground text-sm">
                  Reset saved layout choices to the workspace default.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetCollectionViews}
                >
                  Apply default to all collections
                </Button>
              </div>
            </Card>
          )}

          {selected.id === "notifications" && (
            <Suspense
              fallback={
                <Card>
                  <SectionSkeleton
                    label="Loading notification preferences"
                    variant="notificationPreferenceRows"
                  />
                </Card>
              }
            >
              <NotificationPreferences embedded />
            </Suspense>
          )}

          {selected.id === "security" && (
            <>
              <Card className="min-w-0 space-y-4">
                <SettingsLink
                  icon={LockKeyhole}
                  title="Change password"
                  description="Changing your password revokes existing sessions. Sign in again with your new password afterward."
                  to="/workspace/change-password"
                  actionLabel="Change password"
                />
              </Card>
              <ActiveSessions />
              <Card className="space-y-5">
                <div>
                  <h3 className="font-semibold">Session controls</h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-6">
                    Sign out of this browser, or revoke all active sessions if
                    you used a shared device or suspect unexpected access.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <Button
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={handleSignOutCurrent}
                    disabled={signingOut}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    Sign out this browser
                  </Button>
                  <Button
                    variant="danger"
                    className="w-full sm:w-auto"
                    onClick={() => setConfirmSignOut(true)}
                    disabled={signingOut}
                  >
                    Sign out everywhere
                  </Button>
                </div>
              </Card>
            </>
          )}

          {selected.id === "help" && (
            <Card className="min-w-0 divide-y">
              <SettingsLink
                icon={HelpCircle}
                title="Account support"
                description="Get help with sign-in, profile information, notification delivery or account access."
                to="/workspace/support"
                actionLabel="Get support"
              />
              <SettingsLink
                icon={ShieldCheck}
                title="Privacy & security requests"
                description="Use a support case to report suspicious access or request help with your personal information. Include the details needed to investigate your request."
                to="/workspace/support"
                actionLabel="Open support"
              />
              <SettingsLink
                icon={Bell}
                title="Your notifications"
                description="Review account messages, reminders and support updates."
                to="/workspace/account-notifications"
                actionLabel="Open notifications"
              />
            </Card>
          )}
        </section>
      </div>

      <ResponsivePanel
        open={pictureOpen}
        onOpenChange={setPictureOpen}
        title="Change profile picture"
        description="Upload a profile picture for your account."
        size="md"
      >
        {pictureOpen && <ProfilePictureSettings />}
      </ResponsivePanel>
      <ConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        title="Sign out all sessions?"
        description="This signs your account out on all devices, including this browser. You will need to sign in again."
        cancelLabel="Back"
        confirmLabel="Sign out all sessions"
        destructive
        pending={signingOut}
        onConfirm={handleSignOutAll}
      />
    </div>
  );
}
