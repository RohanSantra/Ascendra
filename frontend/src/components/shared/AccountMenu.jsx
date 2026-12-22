import { ProfileAvatar } from "./ProfilePicture.jsx";
import { Bell, FileText, HelpCircle, Palette } from "@/components/ui/icons.jsx";
import { useState } from "react";
import { Link } from "react-router";
import { useWorkspaceScope } from "@/stores/workspaceScope.store.js";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ChevronDown,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserRound,
  Settings2,
  Building2
} from "@/components/ui/icons.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { useAuthActions } from "@/features/auth/hooks/useAuthActions.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";

const itemClass =
  "flex min-h-11 cursor-pointer items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm outline-none data-[highlighted]:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50";

export function AccountMenu() {
  const { isPlatformWorkspace } = useWorkspaceScope();
  const user = useAuthStore((state) => state.user);
  const { role, isPlatformAdmin } = useCurrentOrganizationMembership();
  const { signOut, signOutAll } = useAuthActions();
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const name =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || "Your account";
  const roleLabel = isPlatformWorkspace
    ? "Platform administrator"
    : role === "admin"
      ? "Organization admin"
      : role
        ? role.charAt(0).toUpperCase() + role.slice(1)
        : isPlatformAdmin
          ? "Platform administrator"
          : "Personal account";
  async function endSession(all = false) {
    setBusy(true);
    try {
      await (all ? signOutAll() : signOut());
    } finally {
      setBusy(false);
      setConfirmAll(false);
    }
  }
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          disabled={busy}
          aria-label="Open account menu"
          className="hover:bg-accent focus-visible:ring-ring flex min-h-10 items-center gap-2 rounded-xl px-1.5 py-1 transition-colors outline-none focus-visible:ring-2 sm:min-h-10"
        >
          <ProfileAvatar className="size-8 text-xs" />
          <span className="hidden min-w-0 text-left min-[1400px]:block">
            <span className="text-foreground block max-w-32 truncate text-sm font-semibold">
              {name}
            </span>
            <span className="text-muted-foreground mt-0.5 block max-w-36 truncate text-xs">
              {roleLabel}
            </span>
          </span>
          <ChevronDown
            size={13}
            className="text-muted-foreground hidden sm:block"
            aria-hidden="true"
          />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={10}
            collisionPadding={12}
            className="border-border bg-popover text-popover-foreground z-50 max-h-[min(80dvh,42rem)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border p-2 shadow-xl outline-none"
          >
            <DropdownMenu.Label className="px-3 py-3">
              <span className="block truncate text-sm font-semibold">
                {name}
              </span>
              <span className="text-muted-foreground mt-1 block truncate text-xs font-normal">
                {user.email}
              </span>
              {isPlatformAdmin && (
                <span className="bg-primary/10 text-primary mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium">
                  <ShieldCheck size={12} />
                  Platform administrator
                </span>
              )}
            </DropdownMenu.Label>
            <DropdownMenu.Separator className="bg-border my-1 h-px" />
            <DropdownMenu.Label className="text-muted-foreground px-3 py-2 text-xs font-semibold tracking-wide uppercase">
              Profile & preferences
            </DropdownMenu.Label>
            {[
              [UserRound, "My profile", "/workspace/profile"],
              [
                FileText,
                "Professional profile",
                "/workspace/professional-profile"
              ],
              [Building2, "My journey", "/workspace/journey"],
              [Settings2, "Account settings", "/workspace/account-settings"],
              [
                Palette,
                "Appearance",
                "/workspace/account-settings?section=appearance"
              ],
              [
                Bell,
                "Notification preferences",
                "/workspace/account-settings?section=notifications"
              ]
            ]
              .filter(
                ([, , to]) =>
                  !isPlatformWorkspace ||
                  ![
                    "/workspace/journey",
                    "/workspace/professional-profile"
                  ].includes(to)
              )
              .map(([Icon, label, to]) => (
                <DropdownMenu.Item asChild key={to} className={itemClass}>
                  <Link to={to}>
                    <Icon
                      size={15}
                      className="text-muted-foreground"
                      aria-hidden="true"
                    />
                    {label}
                  </Link>
                </DropdownMenu.Item>
              ))}
            <DropdownMenu.Separator className="bg-border my-1 h-px" />
            <DropdownMenu.Label className="text-muted-foreground px-3 py-2 text-xs font-semibold tracking-wide uppercase">
              Security & help
            </DropdownMenu.Label>
            {[
              [
                KeyRound,
                "Security & sessions",
                "/workspace/account-settings?section=security"
              ],
              [KeyRound, "Change password", "/workspace/change-password"],
              [
                HelpCircle,
                "Help & privacy",
                "/workspace/account-settings?section=help"
              ]
            ].map(([Icon, label, to]) => (
              <DropdownMenu.Item asChild key={to} className={itemClass}>
                <Link to={to}>
                  <Icon
                    size={15}
                    className="text-muted-foreground"
                    aria-hidden="true"
                  />
                  {label}
                </Link>
              </DropdownMenu.Item>
            ))}
            <DropdownMenu.Separator className="bg-border my-1 h-px" />
            <DropdownMenu.Item
              className={itemClass}
              disabled={busy}
              onSelect={() => {
                void endSession();
              }}
            >
              <LogOut size={15} aria-hidden="true" />
              Sign out
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={
                itemClass +
                " text-destructive data-[highlighted]:bg-destructive/10"
              }
              disabled={busy}
              onSelect={() => setConfirmAll(true)}
            >
              <ShieldCheck size={15} aria-hidden="true" />
              Sign out all sessions
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Sign out all sessions?"
        description="This signs your account out on every device, including this browser. You will need to sign in again."
        cancelLabel="Back"
        confirmLabel="Sign out all sessions"
        destructive
        pending={busy}
        onConfirm={() => endSession(true)}
      />
    </>
  );
}
