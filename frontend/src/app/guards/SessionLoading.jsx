import { WorkspaceTransitionLoader } from "@/components/shared/WorkspaceTransitionLoader.jsx";

/** Accessible page-shaped fallback while the initial session is resolved. */
export function SessionLoading() {
  return (
    <main className="min-h-dvh p-4 sm:p-6 lg:p-8">
      <WorkspaceTransitionLoader label="Restoring your session" />
    </main>
  );
}
