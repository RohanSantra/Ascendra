import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";

/** Warns before leaving a submitted request or discarding a local draft. */
export function CancelOnboardingDialog({
  isOpen,
  onClose,
  onConfirmDiscard,
  isSubmitted = false,
  isDiscarding = false,
  title,
  className
}) {
  return (
    <ConfirmDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose?.();
      }}
      title={
        title ?? (isSubmitted ? "Leave this journey?" : "Discard your draft?")
      }
      description={
        isSubmitted
          ? "Your request has already been submitted. Leaving won’t cancel it, and you can return to check its status."
          : "This will remove the draft saved in this browser. You can stay here to keep working."
      }
      cancelLabel="Stay here"
      confirmLabel={isSubmitted ? "Leave journey" : "Discard draft"}
      pendingLabel={isSubmitted ? "Leaving…" : "Discarding…"}
      pending={isDiscarding}
      destructive={!isSubmitted}
      navigation
      className={className}
      onConfirm={onConfirmDiscard}
    />
  );
}
