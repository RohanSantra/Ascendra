import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "@/components/ui/icons.jsx";
import { ConfirmDialog } from "./ConfirmDialog.jsx";
import "./responsive-panel.css";

/** One accessible surface for secondary tasks: desktop dialog, mobile sheet. */
export function ResponsivePanel({
  open,
  onOpenChange,
  title,
  description = "Review the details below.",
  children,
  size = "lg",
  busy = false,
  protectChanges = false,
  footer
}) {
  const previousFocus = useRef(null);
  const gesture = useRef(null);
  const [changed, setChanged] = useState(false);
  const [discard, setDiscard] = useState(false);

  function requestClose() {
    if (busy) return;
    if (protectChanges && changed) setDiscard(true);
    else onOpenChange(false);
  }

  return (
    <>
      <Dialog.Root
        open={open}
        onOpenChange={(value) => (value ? onOpenChange(true) : requestClose())}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="responsive-panel-overlay" />
          <Dialog.Content
            className="responsive-panel"
            data-size={size}
            onOpenAutoFocus={() => {
              previousFocus.current = document.activeElement;
              setChanged(false);
            }}
            onCloseAutoFocus={(event) => {
              if (previousFocus.current?.isConnected) {
                event.preventDefault();
                previousFocus.current.focus({ preventScroll: true });
              }
            }}
            onEscapeKeyDown={(event) => {
              event.preventDefault();
              requestClose();
            }}
            onPointerDownOutside={(event) => {
              event.preventDefault();
              requestClose();
            }}
          >
            <div
              className="responsive-panel-handle"
              aria-hidden="true"
              onPointerDown={(event) => {
                gesture.current = { x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerUp={(event) => {
                const start = gesture.current;
                gesture.current = null;
                if (
                  start &&
                  event.clientY - start.y > 72 &&
                  Math.abs(event.clientX - start.x) < 72
                )
                  requestClose();
              }}
              onPointerCancel={() => {
                gesture.current = null;
              }}
            >
              <span />
            </div>
            <header className="responsive-panel-header">
              <div className="min-w-0">
                <Dialog.Title asChild>
                  <p className="text-foreground text-lg font-semibold tracking-tight sm:text-xl">
                    {title}
                  </p>
                </Dialog.Title>
                <Dialog.Description className="text-muted-foreground mt-1.5 text-sm leading-6">
                  {description}
                </Dialog.Description>
              </div>
              <button
                type="button"
                className="responsive-panel-close"
                aria-label="Close panel"
                disabled={busy}
                onClick={requestClose}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            <div
              className="responsive-panel-body"
              onSubmit={(event) => event.stopPropagation()}
              onChangeCapture={() => {
                if (protectChanges) setChanged(true);
              }}
            >
              {typeof children === "function"
                ? children({ markSaved: () => setChanged(false) })
                : children}
            </div>
            {footer && (
              <footer className="responsive-panel-footer">{footer}</footer>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Close without saving?"
        description="Your changes have not been saved. Keep editing, or close this panel without saving."
        cancelLabel="Back"
        confirmLabel="Close without saving"
        destructive
        onConfirm={() => {
          setDiscard(false);
          setChanged(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
