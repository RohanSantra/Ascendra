import { useState } from "react";
import { Button } from "@/components/ui/Button.jsx";
import { ResponsivePanel } from "./ResponsivePanel.jsx";

/** Secondary previews and optional tools use the same dialog/sheet as forms. */
export function PanelDisclosure({
  title,
  children,
  protectChanges = false,
  busy = false,
  size = "lg"
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {title}
      </Button>
      <ResponsivePanel
        open={open}
        onOpenChange={setOpen}
        title={title}
        protectChanges={protectChanges}
        busy={busy}
        size={size}
      >
        {children}
      </ResponsivePanel>
    </>
  );
}
