import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { Button } from "@/components/ui/Button.jsx";

/** Await the current resource's final checkpoint before SPA navigation or lesson changes. */
export function StudyNavigationGuard({
  flush,
  routePath,
  saveLabel = "playback",
  confirmBeforeLeave = false,
  active = false,
  hasPendingChanges = false
}) {
  const blocker = useBlocker(
    ({ currentLocation }) =>
      (!routePath || currentLocation.pathname === routePath) &&
      (confirmBeforeLeave ? active : Boolean(flush.current))
  );
  const running = useRef(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (
      confirmBeforeLeave ||
      blocker.state !== "blocked" ||
      running.current ||
      error
    )
      return;
    running.current = true;
    Promise.resolve()
      .then(() => flush.current?.())
      .then(() => blocker.proceed())
      .catch((failure) =>
        setError(failure?.message || `Unable to save ${saveLabel}.`)
      )
      .finally(() => {
        running.current = false;
      });
  }, [blocker, confirmBeforeLeave, error, flush, saveLabel]);

  async function confirmLeave() {
    if (running.current || blocker.state !== "blocked") return;
    running.current = true;
    setPending(true);
    try {
      await flush.current?.();
      blocker.proceed();
    } catch (failure) {
      setError(failure?.message || `Unable to save ${saveLabel}.`);
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  const assessmentDescription = hasPendingChanges
    ? "Your latest answers will be saved before you leave. Your timer will keep running."
    : "Leaving won’t submit your assessment. Your saved answers will be kept, and your timer will keep running.";

  return (
    <ConfirmDialog
      open={
        blocker.state === "blocked" && (confirmBeforeLeave || Boolean(error))
      }
      onOpenChange={(open) => {
        if (!open && blocker.state === "blocked") {
          setError("");
          blocker.reset();
        }
      }}
      title={error ? `Couldn’t save ${saveLabel}` : "Leave this assessment?"}
      description={
        error
          ? "Retry to save your latest changes, or leave and keep your last saved progress."
          : assessmentDescription
      }
      detail={error}
      cancelLabel="Stay here"
      confirmLabel={
        error
          ? "Retry and leave"
          : hasPendingChanges
            ? "Save and leave"
            : "Leave assessment"
      }
      navigation
      pending={pending}
      pendingLabel="Saving…"
      extraAction={
        error ? (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setError("");
              blocker.proceed();
            }}
          >
            Leave without saving
          </Button>
        ) : null
      }
      onConfirm={confirmLeave}
    />
  );
}
