import { ShieldCheck } from "lucide-react";
import { useAuthStore } from "@/stores/auth.store.js";

const labels = {
  organization_admin: "Organization administrator",
  trainer: "Trainer",
  trainee: "Trainee",
  platform_admin: "Platform administrator"
};

export function DemoWorkspaceBanner() {
  const user = useAuthStore((state) => state.user);
  if (!user?.isDemoSession) return null;
  return (
    <aside className="border-primary/20 bg-primary/5 mb-5 flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="bg-primary/10 text-primary mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl">
          <ShieldCheck size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-foreground text-sm font-semibold">
            Read-only demo workspace
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {`${labels[user.demoRole] ?? "Demo user"}${user.demoOrganizationId ? " · Isolated sample organization" : ""}`}
          </p>
        </div>
      </div>
    </aside>
  );
}
