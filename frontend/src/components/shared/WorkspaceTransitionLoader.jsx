import { cn } from "@/lib/utils/cn.js";

/** Minimal, unbranded indicator for route and session handoffs. */
export function WorkspaceTransitionLoader({ label = "Loading", className }) {
  return (
    <div
      className={cn("workspace-transition", className)}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <span className="workspace-transition-spinner" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
