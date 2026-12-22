import { useEffect, useCallback } from "react";
import { useBeforeUnload, useBlocker } from "react-router";
import { ConfirmDialog } from "./ConfirmDialog.jsx";
import { useDraftNavigationStore } from "@/stores/draftNavigation.store.js";

export function UnsavedChangesGuard({ dirty }) {
  const blocker = useBlocker(dirty);
  useBeforeUnload(
    useCallback(
      (event) => {
        if (dirty) {
          event.preventDefault();
          event.returnValue = "";
        }
      },
      [dirty]
    )
  );
  useEffect(() => {
    useDraftNavigationStore.getState().setDirty(dirty);
    return () => useDraftNavigationStore.getState().setDirty(false);
  }, [dirty]);
  return (
    <ConfirmDialog
      open={blocker.state === "blocked"}
      onOpenChange={(open) => {
        if (!open && blocker.state === "blocked") blocker.reset();
      }}
      title="Leave with unsaved changes?"
      description="Leaving will discard your unsaved edits. Stay on this page to keep working or save them."
      cancelLabel="Stay here"
      confirmLabel="Discard and leave"
      destructive
      navigation
      onConfirm={() => blocker.proceed()}
    />
  );
}
