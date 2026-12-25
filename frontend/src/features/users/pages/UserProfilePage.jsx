import { Link } from "react-router";
import {
  ArrowRight,
  BriefcaseBusiness,
  Camera,
  CheckCircle2,
  CircleUserRound,
  Fingerprint,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  UserRound
} from "@/components/ui/icons.jsx";

import {
  ProfileAvatar,
  ProfilePictureSettings
} from "@/components/shared/ProfilePicture.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { useCurrentUserProfile } from "@/features/users/hooks/useCurrentUserProfile.js";

/**
 * Displays a profile field with a contextual icon and readable value.
 *
 * @param {{ label: string, value?: React.ReactNode, icon: React.ElementType }} props
 * @returns {JSX.Element}
 */
function ProfileField({ label, value, icon: Icon }) {
  return (
    <div className="border-border/70 bg-muted/20 hover:bg-muted/40 flex min-w-0 gap-3 rounded-lg border p-3.5 transition-colors">
      <div className="bg-background text-muted-foreground ring-border flex size-9 shrink-0 items-center justify-center rounded-md ring-1">
        <Icon className="size-4" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1 self-center">
        <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
        <dd className="text-foreground mt-1 text-sm font-medium break-words">
          {value || "Not provided"}
        </dd>
      </div>
    </div>
  );
}

/**
 * Formats backend enum values for display without changing their stored values.
 *
 * @param {string | undefined} value
 * @returns {string}
 */
function formatLabel(value) {
  if (!value) return "Not provided";

  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Displays the current user's account profile and profile-management options.
 *
 * @returns {JSX.Element}
 */
export function UserProfilePage() {
  const {
    data: user,
    isPending,
    isError,
    error,
    refetch,
    isFetching
  } = useCurrentUserProfile();

  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    "Ascendra user";

  const accountStatus = formatLabel(user?.status);
  const platformRole = formatLabel(user?.platformRole);
  const isPlatformAdmin = user?.platformRole === "platform_admin";

  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Your personal identity and account settings in Ascendra."
        actions={
          <Link
            to="/workspace/change-password"
            className="border-border bg-card text-foreground hover:bg-muted focus-visible:ring-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium shadow-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:w-auto"
          >
            <LockKeyhole className="size-4" />
            Change password
          </Link>
        }
      />

      {isPending ? (
        <Card>
          <SectionSkeleton label="Loading your profile" variant="userProfile" />
        </Card>
      ) : isError ? (
        <Card className="border-destructive/30 bg-destructive/5 space-y-3">
          <div>
            <h2 className="text-foreground font-semibold">
              Unable to load your profile
            </h2>
            <p role="alert" className="text-muted-foreground mt-1 text-sm">
              {error?.message ||
                "Your account information could not be loaded."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="border-border text-foreground hover:bg-accent focus-visible:ring-ring inline-flex min-h-10 items-center justify-center rounded-xl border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isFetching ? "Retrying..." : "Try again"}
          </button>
        </Card>
      ) : user ? (
        <div className="space-y-6">
          {/* Profile overview */}
          <Card className="relative overflow-hidden p-0">
            <div className="flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                <div className="relative shrink-0">
                  <ProfileAvatar className="ring-background size-20 text-2xl shadow-md ring-4 sm:size-24" />
                  <span className="border-card bg-primary text-primary-foreground absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full border-2">
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  </span>
                </div>

                <div className="min-w-0">
                  <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    Account overview
                  </p>
                  <h2 className="text-foreground mt-1 text-2xl font-semibold tracking-tight break-words sm:text-3xl">
                    {fullName}
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm break-all">
                    {user.email || "No email address provided"}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="border-border bg-muted/50 text-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium">
                      <ShieldCheck className="text-primary size-3.5" />
                      {platformRole}
                    </span>
                    <span className="border-border bg-muted/50 text-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium">
                      <span className="bg-primary size-1.5 rounded-full" />
                      {accountStatus}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-border flex shrink-0 flex-col gap-2 border-t pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                <p className="text-muted-foreground text-xs font-medium">
                  Account security
                </p>
                <Link
                  to="/workspace/change-password"
                  className="text-primary focus-visible:ring-ring inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-semibold hover:underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  <LockKeyhole className="size-4" />
                  Update password
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            {/* Personal information */}
            <div className="min-w-0 space-y-6">
              <Card className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                      <UserRound className="size-5" />
                    </div>
                    <div>
                      <h2 className="text-foreground font-semibold">
                        Personal information
                      </h2>
                      <p className="text-muted-foreground mt-0.5 text-sm">
                        Your basic account details
                      </p>
                    </div>
                  </div>
                </div>

                <dl className="grid gap-3 sm:grid-cols-2">
                  <ProfileField
                    label="First name"
                    value={user.firstName}
                    icon={UserRound}
                  />
                  <ProfileField
                    label="Last name"
                    value={user.lastName}
                    icon={UserRound}
                  />
                  <ProfileField
                    label="Email address"
                    value={user.email}
                    icon={Mail}
                  />
                  <ProfileField
                    label="Phone number"
                    value={user.phone}
                    icon={Phone}
                  />
                </dl>
              </Card>

              {!isPlatformAdmin && (
                <Card className="border-primary/20 bg-primary/[0.03] relative overflow-hidden">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-xl">
                        <BriefcaseBusiness className="size-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-foreground font-semibold">
                          Professional profile
                        </h2>
                        <p className="text-muted-foreground mt-1 max-w-lg text-sm leading-relaxed">
                          Showcase your qualifications, work experience, and
                          skills to build your professional identity on
                          Ascendra.
                        </p>
                      </div>
                    </div>

                    <Link
                      to="/workspace/professional-profile"
                      className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:w-auto"
                    >
                      Manage profile
                      <ArrowRight className="size-4" />
                    </Link>
                  </div>
                </Card>
              )}
            </div>

            {/* Account settings sidebar */}
            <aside className="min-w-0 space-y-6">
              <Card className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-lg">
                    <Fingerprint className="size-5" />
                  </div>
                  <div>
                    <h2 className="text-foreground font-semibold">
                      Account details
                    </h2>
                    <p className="text-muted-foreground text-xs">
                      Access information
                    </p>
                  </div>
                </div>

                <div className="border-border space-y-4 border-t pt-4">
                  <div>
                    <p className="text-muted-foreground text-xs">
                      Account status
                    </p>
                    <p className="text-foreground mt-1 text-sm font-semibold">
                      {accountStatus}
                    </p>
                  </div>

                  <div>
                    <p className="text-muted-foreground text-xs">
                      Platform role
                    </p>
                    <p className="text-foreground mt-1 text-sm font-semibold">
                      {platformRole}
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-lg">
                    <Camera className="size-5" />
                  </div>
                  <div>
                    <h2 className="text-foreground font-semibold">
                      Profile picture
                    </h2>
                    <p className="text-muted-foreground text-xs">
                      Personalize your account
                    </p>
                  </div>
                </div>

                <div className="border-border border-t pt-4">
                  <ProfilePictureSettings />
                </div>
              </Card>
            </aside>
          </div>
        </div>
      ) : (
        <Card className="text-muted-foreground text-sm">
          No profile information is available for this account.
        </Card>
      )}
    </div>
  );
}
