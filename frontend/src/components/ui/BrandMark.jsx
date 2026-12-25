import { useId } from "react";

import { cn } from "@/lib/utils/cn.js";

/**
 * Ascendra brand mark.
 *
 * Two swept blades rise into a single summit: the solid blade is the
 * trainer, the translucent one the trainee, climbing together. A spark
 * above the apex marks the outcome. Colours come from the theme, so the
 * mark follows light/dark mode and any future primary-colour change.
 */
export function BrandMark({ className }) {
  const sheenId = useId();

  return (
    <svg
      viewBox="0 0 40 40"
      className={cn("text-primary size-9 shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        {/* Diagonal sheen so the tile feels lit rather than flat. */}
        <linearGradient
          id={sheenId}
          x1="4"
          y1="2"
          x2="36"
          y2="38"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.15" />
        </linearGradient>
      </defs>

      {/* Tile */}
      <rect width="40" height="40" rx="12" fill="currentColor" />
      <rect width="40" height="40" rx="12" fill={`url(#${sheenId})`} />

      <g className="text-primary-foreground" fill="currentColor">
        {/* Trainer blade */}
        <path d="M19.2 8.2C18.5 16 13.5 22.5 8 33C12.6 30 16 30 19.2 33.2Z" />

        {/* Trainee blade */}
        <path
          d="M20.8 8.2C21.5 16 26.5 22.5 32 33C27.4 30 24 30 20.8 33.2Z"
          fillOpacity="0.58"
        />

        {/* Summit spark */}
        <path d="M20 2.6Q20.5 5.2 23 5.7Q20.5 6.2 20 8.8Q19.5 6.2 17 5.7Q19.5 5.2 20 2.6Z" />
      </g>
    </svg>
  );
}
