import { Children } from "react";
import { cn } from "@/lib/utils/cn.js";
import {
  Activity,
  Archive,
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Clock3,
  CircleAlert,
  FileEdit,
  GraduationCap,
  Info,
  ShieldCheck,
  UserRound,
  Users
} from "@/components/ui/icons.jsx";

/**
 * Semantic badge variants.
 *
 * Status colors use the existing theme palette instead of introducing
 * independent color definitions.
 */
const tones = {
  neutral: "border-border bg-muted/45 text-muted-foreground",
  primary: "border-primary/30 bg-primary/10 text-primary",
  secondary: "border-secondary/30 bg-secondary/10 text-secondary",
  success: "border-success-border bg-success-surface text-success",
  warning: "border-warning-border bg-warning-surface text-warning",
  info: "border-info-border bg-info-surface text-info",
  violet: "badge-tone-violet",
  cyan: "badge-tone-cyan",
  danger: "border-destructive/30 bg-destructive/10 text-destructive",
  error: "border-destructive/30 bg-destructive/10 text-destructive"
};

const solidTones = {
  neutral: "border-foreground bg-foreground text-background",
  primary: "border-primary bg-primary text-primary-foreground",
  secondary: "border-secondary bg-secondary text-secondary-foreground",
  success: "border-success bg-success text-success-foreground",
  warning: "border-warning bg-warning text-warning-foreground",
  info: "border-info bg-info text-info-foreground",
  violet: "badge-tone-violet-solid",
  cyan: "badge-tone-cyan-solid",
  danger: "border-destructive bg-destructive text-destructive-foreground",
  error: "border-destructive bg-destructive text-destructive-foreground"
};

const legacyTones = {
  default: "primary",
  outline: "neutral",
  secondary: "secondary",
  destructive: "danger"
};

const statusIcons = {
  success: CheckCircle2,
  warning: AlertTriangle,
  info: Info,
  danger: CircleAlert,
  error: CircleAlert
};

const badgeLabelIcons = [
  [/\b(trainer|instructor)\b/i, GraduationCap],
  [/\b(trainee|learner)\b/i, UserRound],
  [/\b(admin|administrator)\b/i, ShieldCheck],
  [/\b(member|members|users|people)\b/i, Users],
  [/\b(pending|scheduled|upcoming|waiting)\b/i, Clock3],
  [/\b(in progress|processing|running)\b/i, Activity],
  [/\b(draft|editing|unpublished)\b/i, FileEdit],
  [/\b(archived|archive)\b/i, Archive],
  [/\b(unread|new notification)\b/i, BellRing],
  [
    /\b(issued|approved|verified|completed|published|active|delivered|sent|closed|connected|done)\b/i,
    Check
  ],
  [/\b(rejected|declined|failed|error|overdue|expired|revoked)\b/i, CircleAlert]
];

const badgeLabelTones = [
  [
    /\b(rejected|declined|failed|error|overdue|expired|revoked|cancelled|canceled|blocked|deleted|removed|suspended|spam)\b/i,
    "danger"
  ],
  [
    /\b(pending|waiting|needs review|in review|awaiting|scheduled|upcoming|on hold|paused)\b/i,
    "warning"
  ],
  [/\b(in progress|ongoing|processing|running|unread|live|open)\b/i, "info"],
  [
    /\b(issued|approved|verified|completed|published|active|delivered|sent|passed|success|resolved|closed|connected|done)\b/i,
    "success"
  ],
  [/\b(draft|archived|inactive|disabled|not started)\b/i, "neutral"],
  [/\b(new|alpha|beta|early access)\b/i, "violet"],
  [/\b(admin|administrator|owner)\b/i, "violet"],
  [/\b(trainer|instructor)\b/i, "secondary"],
  [/\b(trainee|learner|student)\b/i, "info"],
  [/\b(member|organization|organisation|team)\b/i, "cyan"],
  [/\b(required|urgent|critical|high priority|high)\b/i, "warning"],
  [/\b(optional|low priority|low)\b/i, "info"],
  [/\b(assessment|quiz|exam)\b/i, "primary"],
  [/\b(video|webinar|recording)\b/i, "violet"],
  [/\b(document|pdf|file)\b/i, "cyan"]
];

function getBadgeIcon(label, tone) {
  const labelIcon = badgeLabelIcons.find(([pattern]) =>
    pattern.test(label)
  )?.[1];
  return labelIcon ?? statusIcons[tone];
}

function getBadgeTone(label) {
  return badgeLabelTones.find(([pattern]) => pattern.test(label))?.[1];
}

function BadgeStatusIcon({ icon: Icon }) {
  if (!Icon) return null;

  return (
    <Icon
      size={13}
      strokeWidth={1.8}
      className="shrink-0 opacity-90"
      aria-hidden="true"
    />
  );
}

/**
 * Compact status and metadata indicator.
 */
export function Badge({
  children,
  tone,
  variant,
  appearance = "subtle",
  className,
  ...props
}) {
  const hasPlainLabel = typeof children === "string";
  const requestedTone = tone ?? legacyTones[variant] ?? variant;
  const inferredTone = hasPlainLabel ? getBadgeTone(children) : undefined;
  const resolvedTone =
    requestedTone && requestedTone !== "neutral"
      ? requestedTone
      : (inferredTone ?? requestedTone ?? "neutral");
  const StatusIcon = hasPlainLabel
    ? getBadgeIcon(children, resolvedTone)
    : null;
  const labelParts = [];
  for (const child of Children.toArray(children)) {
    if (typeof child === "string" || typeof child === "number") {
      if (typeof labelParts.at(-1) === "string")
        labelParts[labelParts.length - 1] += child;
      else labelParts.push(String(child));
    } else {
      labelParts.push(child);
    }
  }
  return (
    <span
      data-slot="badge"
      data-tone={resolvedTone}
      data-appearance={appearance}
      className={cn(
        "inline-flex min-h-6 max-w-full min-w-0 items-center gap-1.5 rounded-md border px-2 py-0.5 align-middle text-xs leading-4 font-semibold whitespace-normal",
        (appearance === "solid" ? solidTones : tones)[resolvedTone] ??
          tones.neutral,
        className
      )}
      {...props}
    >
      {StatusIcon ? <BadgeStatusIcon icon={StatusIcon} /> : null}
      <span
        data-slot="badge-label"
        className="inline-flex min-w-0 flex-nowrap items-center gap-1.5"
      >
        {Children.map(labelParts, (child) =>
          typeof child === "string" ? (
            <span data-slot="badge-text">{child}</span>
          ) : (
            child
          )
        )}
      </span>
    </span>
  );
}
