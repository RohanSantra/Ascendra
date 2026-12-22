import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Button } from "@/components/ui/Button.jsx";
import { AlertTriangle, LogOut } from "@/components/ui/icons.jsx";
import "./responsive-panel.css";

/** Keeps failed actions open for retry and prevents repeated submissions. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  pending = false,
  pendingLabel = "Working…",
  destructive = false,
  navigation = false,
  detail,
  className = "",
  onConfirm,
  extraAction
}) {
  const Icon = destructive || detail ? AlertTriangle : LogOut;

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!pending) onOpenChange?.(value);
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[70] bg-[var(--overlay)] backdrop-blur-sm" />
        <AlertDialog.Content
          className={`responsive-confirm confirm-dialog border-border bg-card text-card-foreground border shadow-xl outline-none ${className}`}
        >
          <div className="space-y-4 px-5 py-5 sm:p-6">
            {(destructive || navigation) && (
              <span
                className={`grid size-10 place-items-center rounded-xl ${destructive ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
              >
                <Icon size={19} aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0">
              <AlertDialog.Title className="text-foreground text-lg leading-snug font-semibold tracking-tight">
                {title}
              </AlertDialog.Title>
              <AlertDialog.Description className="text-muted-foreground mt-2 text-sm leading-6">
                {description}
              </AlertDialog.Description>
            </div>
            {detail ? (
              <p className="border-border text-muted-foreground bg-muted/40 rounded-lg border px-3 py-2.5 text-xs leading-relaxed break-words">
                {detail}
              </p>
            ) : null}
          </div>
          <div className="confirm-dialog-actions border-border bg-muted/20 border-t">
            {extraAction}
            <div className="confirm-dialog-buttons">
              <AlertDialog.Cancel asChild>
                <Button variant="outline" disabled={pending}>
                  {cancelLabel}
                </Button>
              </AlertDialog.Cancel>
              <Button
                variant={destructive ? "danger" : "primary"}
                loading={pending}
                disabled={pending || !onConfirm}
                onClick={onConfirm}
              >
                {pending ? pendingLabel : confirmLabel}
              </Button>
            </div>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
