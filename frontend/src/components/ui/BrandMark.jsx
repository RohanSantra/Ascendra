import { cn } from "@/lib/utils/cn.js";

/** Ascendra's original ascending A, shared by public and signed-in pages. */
export function BrandMark({ className }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={cn("text-primary size-9 shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="12" fill="currentColor" />
      <g className="text-primary-foreground">
        <path
          d="M10 27.5L19.9 9.5L30 27.5H23.8L19.9 20.2L16 27.5H10Z"
          fill="currentColor"
        />
        <path
          d="M17.2 30.5H30"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
