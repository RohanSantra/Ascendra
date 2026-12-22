import {
  Building2,
  GraduationCap,
  LearningPath,
  ShieldCheck
} from "@/components/ui/icons.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { useWorkspaceScope } from "@/stores/workspaceScope.store.js";

const roles = {
  admin: { label: "Organization admin", Icon: ShieldCheck },
  trainer: { label: "Trainer", Icon: GraduationCap },
  trainee: { label: "Learner", Icon: LearningPath }
};

/** Shows the verified role in the selected organization, never a global membership. */
export function SidebarWorkspaceContext() {
  const { isPlatformWorkspace } = useWorkspaceScope();
  const {
    membership: organizationMembership,
    role,
    isPlatformAdmin
  } = useCurrentOrganizationMembership();
  const membership = isPlatformWorkspace ? null : organizationMembership;
  const personal = !membership?.organization && !isPlatformAdmin;
  const { label, Icon } = membership
    ? (roles[role] ?? { label: "Member", Icon: Building2 })
    : personal
      ? { label: "Personal account", Icon: LearningPath }
      : { label: "Platform admin", Icon: ShieldCheck };

  return (
    <div
      aria-label="Sidebar workspace context"
      className="border-sidebar-border/60 bg-card mx-3 mt-4 shrink-0 rounded-xl border px-3 py-3"
    >
      <p className="text-muted-foreground text-xs font-medium">
        {membership?.organization
          ? "Organization workspace"
          : personal
            ? "Account workspace"
            : "Platform workspace"}
      </p>
      <p
        className="text-foreground mt-1 truncate text-[13px] font-semibold"
        title={membership?.organization?.name}
      >
        {membership?.organization?.name ??
          (personal ? "Your next chapter" : "Ascendra platform")}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="bg-primary/10 text-primary inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold">
          <Icon size={13} aria-hidden="true" />
          {label}
        </span>
        {membership && isPlatformAdmin && (
          <span className="text-muted-foreground text-xs font-medium">
            Platform admin
          </span>
        )}
      </div>
    </div>
  );
}
