import { cn } from "@/lib/utils/cn.js";

/**
 * Shared card surface.
 *
 * Uses semantic theme tokens so cards adapt automatically
 * to light and dark appearance preferences.
 */
export function Card({ className, children, ...props }) {
  return (
    <section
      data-slot="card"
      className={cn(
        "border-border/80 bg-card text-card-foreground min-w-0 rounded-2xl border shadow-xs",
        className
      )}
      {...props}
    >
      {children}
    </section>
  );
}
