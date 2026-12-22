import { useSyncExternalStore } from "react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import {
  getPendingConfirmation,
  resolveConfirmation,
  subscribeConfirmations
} from "@/lib/ui/confirmationQueue.js";

export function ConfirmationHost() {
  const confirmation = useSyncExternalStore(
    subscribeConfirmations,
    getPendingConfirmation,
    () => null
  );

  return (
    <ConfirmDialog
      open={Boolean(confirmation)}
      onOpenChange={(open) => {
        if (!open && confirmation) {
          resolveConfirmation(confirmation.id, false);
        }
      }}
      title={confirmation?.title ?? ""}
      description={confirmation?.description ?? ""}
      confirmLabel={confirmation?.confirmLabel ?? "Confirm"}
      cancelLabel={confirmation?.cancelLabel ?? "Cancel"}
      destructive={confirmation?.destructive ?? false}
      onConfirm={() => {
        if (confirmation) resolveConfirmation(confirmation.id, true);
      }}
    />
  );
}
