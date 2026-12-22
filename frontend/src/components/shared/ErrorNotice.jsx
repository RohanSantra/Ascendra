import { Button } from "@/components/ui/Button.jsx";
import {
  AlertTriangle,
  CircleAlert,
  RefreshCw
} from "@/components/ui/icons.jsx";
import { cn } from "@/lib/utils/cn.js";
import { getRequestErrorMessage } from "@/lib/api/apiError.js";

export function ErrorNotice({
  title,
  message,
  actions,
  warning = false,
  variant = "panel",
  className
}) {
  const Icon = warning ? AlertTriangle : CircleAlert;
  const Heading = variant === "page" ? "h1" : "h2";
  const inline = variant === "inline";

  return (
    <div
      className={cn(
        "flex min-w-0 items-start gap-3 rounded-xl border",
        inline ? "p-3" : "gap-4 p-4 sm:p-6",
        warning ? "border-warning/25 bg-warning/5" : "border-border bg-card",
        inline && !warning && "border-destructive/20 bg-destructive/5",
        className
      )}
    >
      <span
        className={cn(
          "grid shrink-0 place-items-center rounded-lg",
          inline ? "size-7" : "size-10",
          warning
            ? "bg-warning/10 text-warning"
            : "bg-destructive/10 text-destructive"
        )}
      >
        <Icon className={inline ? "size-4" : "size-5"} aria-hidden="true" />
      </span>
      <div
        className={cn(
          "min-w-0 flex-1",
          variant !== "page" &&
            actions &&
            "flex flex-wrap items-center gap-x-4 gap-y-3"
        )}
      >
        <div
          role={warning ? "status" : "alert"}
          className="min-w-0 flex-1 basis-56"
        >
          {title ? (
            <Heading
              className={cn(
                "text-foreground font-semibold tracking-tight [overflow-wrap:anywhere]",
                variant === "page"
                  ? "text-xl sm:text-2xl"
                  : "text-sm sm:text-base"
              )}
            >
              {title}
            </Heading>
          ) : null}
          <p
            className={cn(
              "text-muted-foreground max-w-[65ch] text-sm leading-relaxed [overflow-wrap:anywhere]",
              title && "mt-1",
              inline && !title && "pt-1"
            )}
          >
            {message}
          </p>
        </div>
        {actions ? (
          <div
            className={cn(
              "flex max-w-full flex-wrap gap-2",
              variant === "page" && "mt-4"
            )}
          >
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function RequestErrorNotice({
  title = "This section couldn’t load",
  error,
  onRetry,
  retrying = false,
  stale = false,
  className
}) {
  return (
    <ErrorNotice
      title={stale ? "Couldn’t refresh this section" : title}
      message={
        stale
          ? "You can still use the last loaded information."
          : getRequestErrorMessage(error)
      }
      warning={stale}
      variant={stale ? "inline" : "panel"}
      className={className}
      actions={
        onRetry ? (
          <Button
            size="sm"
            variant="outline"
            loading={retrying}
            onClick={() => onRetry()}
          >
            {!retrying && <RefreshCw className="size-4" aria-hidden="true" />}
            {retrying ? "Trying again…" : "Try again"}
          </Button>
        ) : null
      }
    />
  );
}
