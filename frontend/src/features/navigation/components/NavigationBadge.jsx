import { cn } from "@/lib/utils/cn.js";

export function NavigationBadge({ badge, collapsed = false, id }) {
  if (!badge || !Number.isInteger(badge.value) || badge.value <= 0) return null;
  const description = `${new Intl.NumberFormat().format(badge.value)} ${badge.label}`;
  return (
    <>
      <span id={id} className="sr-only">
        {description}
      </span>
      <span
        aria-hidden="true"
        title={description}
        data-navigation-count={badge.value}
        className={cn(
          "pointer-events-none shrink-0 rounded-md px-1.5 py-0.5 text-center font-mono text-[11px] leading-4 tabular-nums",
          badge.attention
            ? "bg-primary/10 text-primary"
            : "bg-muted text-muted-foreground",
          collapsed
            ? "ring-sidebar absolute -right-0.5 -bottom-0.5 min-w-4 ring-2"
            : "ml-auto min-w-5",
          "group-aria-[current=page]/link:bg-primary/15 group-aria-[current=page]/link:text-primary"
        )}
      >
        {badge.value > 99 ? "99+" : badge.value}
      </span>
    </>
  );
}
