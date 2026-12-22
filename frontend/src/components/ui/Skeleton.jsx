import { cn } from "@/lib/utils/cn.js";

/** Quiet, reduced-motion-aware placeholder for content that is still loading. */
export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "bg-muted/80 max-w-full animate-pulse rounded-lg motion-reduce:animate-none",
        className
      )}
      {...props}
    />
  );
}
