import { LayoutGrid, List } from "@/components/ui/icons.jsx";
import { cn } from "@/lib/utils/cn.js";

/** Accessible, consistent switch between compact rows and visual cards. */
export function DataViewToggle({
  value,
  onChange,
  label = "Result layout",
  disabled = false,
  className
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "border-border bg-background inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border p-1",
        className
      )}
    >
      <button
        type="button"
        aria-label="List view"
        aria-pressed={value === "list"}
        title="List view"
        disabled={disabled}
        onClick={() => onChange("list")}
        className={cn(
          "focus-visible:ring-ring inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
          value === "list"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        <List size={15} strokeWidth={1.8} aria-hidden="true" />
        <span>List</span>
      </button>
      <button
        type="button"
        aria-label="Grid view"
        aria-pressed={value === "grid"}
        title="Grid view"
        disabled={disabled}
        onClick={() => onChange("grid")}
        className={cn(
          "focus-visible:ring-ring inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
          value === "grid"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        <LayoutGrid size={15} strokeWidth={1.8} aria-hidden="true" />
        <span>Grid</span>
      </button>
    </div>
  );
}
