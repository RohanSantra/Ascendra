import { ChevronDown, CircleHelp } from "@/components/ui/icons.jsx";

/** Keeps workflow guidance available without taking space from the task. */
export function PageGuide({
  title = "How this page works",
  children,
  className = ""
}) {
  return (
    <details className={`group mt-2 max-w-3xl ${className}`}>
      <summary className="text-secondary focus-visible:ring-ring inline-flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-md py-1 text-[13px] font-medium transition-colors outline-none hover:underline focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
        <CircleHelp
          size={15}
          strokeWidth={1.8}
          className="shrink-0"
          aria-hidden="true"
        />
        <span>{title}</span>
        <ChevronDown
          size={14}
          strokeWidth={1.8}
          className="shrink-0 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="border-border text-muted-foreground bg-muted/40 mt-1 rounded-lg border px-4 py-3 text-sm leading-6">
        {children}
      </div>
    </details>
  );
}
