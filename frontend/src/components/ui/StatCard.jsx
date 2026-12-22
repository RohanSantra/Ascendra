import { createElement } from "react";
import { Card } from "./Card.jsx";
import { getMetricIcon } from "./featureIcons.js";

export function StatCard({
  label,
  value,
  change,
  description,
  icon,
  className
}) {
  const Icon = icon ?? getMetricIcon(label);
  return (
    <Card className={["stat-card", className].filter(Boolean).join(" ")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground min-w-0 text-sm leading-5 font-medium break-words">
          {label}
        </p>
        <span className="border-primary/10 bg-primary/10 text-primary stat-icon grid size-9 shrink-0 place-items-center rounded-xl border">
          {createElement(Icon, {
            size: 19,
            strokeWidth: 1.8,
            "aria-hidden": true
          })}
        </span>
      </div>
      <p className="text-foreground mt-2 text-2xl leading-tight font-semibold tracking-[-0.03em] break-words tabular-nums sm:text-3xl">
        {value}
      </p>
      {change ? (
        <p className="mt-2 text-[0.8125rem] leading-5">{change}</p>
      ) : null}
      {description ? (
        <p className="text-muted-foreground mt-1.5 text-[0.8125rem] leading-5">
          {description}
        </p>
      ) : null}
    </Card>
  );
}
