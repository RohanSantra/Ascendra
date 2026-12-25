import { Skeleton } from "@/components/ui/Skeleton.jsx";
import { cn } from "@/lib/utils/cn.js";

function StatusRegion({ label, className, children }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
      className={className}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

function PageIntroSkeleton({ action = true, centered = false }) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-end",
        centered && "sm:items-center"
      )}
      aria-hidden="true"
    >
      <div className="min-w-0 flex-1 space-y-2.5">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-7 w-64 max-w-full sm:h-8" />
        <Skeleton className="h-3.5 w-full max-w-2xl" />
      </div>
      {action ? <Skeleton className="h-10 w-full rounded-xl sm:w-32" /> : null}
    </div>
  );
}

function DirectoryToolbarSkeleton({ filterCount = 2 }) {
  const gridColumns =
    filterCount === 0
      ? "sm:grid-cols-[minmax(12rem,1fr)_auto] 2xl:grid-cols-[minmax(14rem,1fr)_auto]"
      : filterCount === 1
        ? "sm:grid-cols-[minmax(12rem,1fr)_minmax(8rem,0.7fr)] 2xl:grid-cols-[minmax(14rem,1.3fr)_minmax(9rem,0.65fr)_auto]"
        : "sm:grid-cols-[minmax(12rem,1.25fr)_repeat(2,minmax(8rem,0.7fr))] 2xl:grid-cols-[minmax(14rem,1.3fr)_repeat(2,minmax(9rem,0.65fr))_auto]";
  return (
    <div
      className="border-border/70 bg-card min-w-0 rounded-2xl border p-3.5 sm:p-4"
      aria-hidden="true"
    >
      <div className={cn("grid min-w-0 gap-3", gridColumns)}>
        <Skeleton className="h-11 w-full rounded-xl sm:h-10" />
        {Array.from({ length: filterCount }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full rounded-xl" />
        ))}
        <div className="flex min-w-0 items-center justify-between gap-3 sm:col-span-2 2xl:col-span-1 2xl:justify-end">
          <Skeleton className="h-3 w-28 max-w-full" />
          <Skeleton className="h-9 w-28 shrink-0 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function SummaryCardsSkeleton({ count = 4 }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3",
        count === 3 ? "sm:grid-cols-3" : "sm:grid-cols-4"
      )}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-3 sm:p-4"
        >
          <Skeleton className="h-3 w-2/3 max-w-32" />
          <Skeleton className="h-7 w-1/2 max-w-20" />
          <Skeleton className="h-3 w-4/5 max-w-40" />
        </div>
      ))}
    </div>
  );
}

/** Table-shaped loading placeholder that keeps the surrounding page in place. */
export function TableSkeleton({
  label = "Loading records",
  rows = 5,
  columns = 5,
  className
}) {
  const gridStyle = {
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`
  };

  return (
    <StatusRegion label={label} className={cn("min-w-0", className)}>
      <div className="border-border bg-card overflow-x-auto rounded-xl border">
        <div
          className="min-w-[36rem]"
          style={{ minWidth: `max(100%, ${Math.min(columns * 8, 72)}rem)` }}
        >
          <div
            className="bg-muted/45 grid gap-4 border-b px-4 py-3"
            style={gridStyle}
            aria-hidden="true"
          >
            {Array.from({ length: columns }, (_, index) => (
              <Skeleton key={index} className="h-3 w-3/4" />
            ))}
          </div>
          <div className="divide-border divide-y" aria-hidden="true">
            {Array.from({ length: rows }, (_, row) => (
              <div
                key={row}
                className="grid min-h-16 items-center gap-4 px-4 py-3"
                style={gridStyle}
              >
                {Array.from({ length: columns }, (_, column) => (
                  <Skeleton
                    key={column}
                    className={cn(
                      "h-3",
                      column === 0 ? "w-4/5" : column % 2 ? "w-2/3" : "w-1/2"
                    )}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </StatusRegion>
  );
}

/** List-shaped loading placeholder for notifications, memberships, and feeds. */
export function ListSkeleton({ label = "Loading items", rows = 4, className }) {
  return (
    <StatusRegion label={label} className={cn("space-y-2.5", className)}>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="border-border/70 flex min-w-0 items-center gap-3 rounded-xl border px-3 py-3"
          aria-hidden="true"
        >
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3 max-w-52" />
            <Skeleton className="h-3 w-5/6 max-w-80" />
          </div>
          <Skeleton className="hidden h-3 w-14 sm:block" />
        </div>
      ))}
    </StatusRegion>
  );
}

/** Skeleton for one independently loading card, chart, or details section. */
export function SectionSkeleton({
  label = "Loading section",
  variant = "compact",
  rows = 3,
  columns = 4,
  className
}) {
  if (variant === "table") {
    return (
      <TableSkeleton
        label={label}
        rows={rows}
        columns={columns}
        className={className}
      />
    );
  }

  if (variant === "list") {
    return <ListSkeleton label={label} rows={rows} className={className} />;
  }

  if (variant === "directory") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <DirectoryToolbarSkeleton />
        <TableSkeleton label={label} rows={rows} columns={columns} />
      </StatusRegion>
    );
  }

  if (variant === "collectionDirectory") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <SummaryCardsSkeleton count={3} />
        <DirectoryToolbarSkeleton filterCount={1} />
        <TableSkeleton label={label} rows={rows} columns={columns} />
      </StatusRegion>
    );
  }

  if (variant === "workspaceDashboard") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <SummaryCardsSkeleton />
        <div className="grid min-w-0 gap-4 xl:grid-cols-2" aria-hidden="true">
          {Array.from({ length: 2 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-40 max-w-full" />
                <Skeleton className="size-8 shrink-0 rounded-lg" />
              </div>
              <Skeleton className="h-44 w-full rounded-xl" />
              <div className="grid gap-2 sm:grid-cols-2">
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "courseManagementDashboard") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3"
          aria-hidden="true"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-3 sm:p-4"
            >
              <Skeleton className="h-3 w-3/4 max-w-32" />
              <Skeleton className="h-7 w-12" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
        <div
          className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(17rem,0.8fr)]"
          aria-hidden="true"
        >
          <div className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
            <TableSkeleton label={label} rows={4} columns={4} />
          </div>
          <div className="border-border/70 bg-card space-y-4 rounded-2xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-40" />
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "matchingWorkspace") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <div
          className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
            <Skeleton className="h-10 w-full rounded-xl sm:w-36" />
          </div>
          <Skeleton className="h-11 w-full rounded-xl" />
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Skeleton className="h-10 w-full rounded-xl sm:w-28" />
            <Skeleton className="h-10 w-full rounded-xl sm:w-36" />
          </div>
        </div>
        <SummaryCardsSkeleton count={3} />
        <div className="grid min-w-0 gap-3 xl:grid-cols-2" aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            >
              <div className="flex items-start gap-3">
                <Skeleton className="size-11 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
              </div>
              <div className="flex justify-end">
                <Skeleton className="h-9 w-28 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "matchingHistory") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <div
          className="border-border/70 bg-card flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 sm:p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-3 w-28" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-28 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-xl" />
          </div>
        </div>
        <div className="border-border/70 bg-card min-w-0 overflow-hidden rounded-2xl border">
          {Array.from({ length: rows }, (_, index) => (
            <div
              key={index}
              className="border-border/70 flex min-w-0 items-center gap-3 border-b px-4 py-4 last:border-b-0 sm:px-5"
              aria-hidden="true"
            >
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3 max-w-64" />
                <Skeleton className="h-3 w-1/2 max-w-40" />
              </div>
              <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
            </div>
          ))}
        </div>
        <div
          className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(17rem,0.9fr)]"
          aria-hidden="true"
        >
          <div className="border-border/70 bg-card space-y-4 rounded-2xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
          <div className="border-border/70 bg-card space-y-3 rounded-2xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-36" />
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-11 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "memberDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <div
          className="border-border/70 bg-card flex min-w-0 flex-wrap items-center gap-4 rounded-2xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <Skeleton className="size-14 shrink-0 rounded-2xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-3 w-72 max-w-full" />
          </div>
          <Skeleton className="h-8 w-28 rounded-xl" />
        </div>
        <SummaryCardsSkeleton count={4} />
        <div
          className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
          <TableSkeleton label={label} rows={rows} columns={columns} />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "learningProgressPage") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton action={false} />
        <SummaryCardsSkeleton count={4} />
        <div
          className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]"
          aria-hidden="true"
        >
          <div className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-8 w-24 rounded-xl" />
            </div>
            <Skeleton className="h-3 w-full rounded-full" />
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-14 w-full rounded-xl" />
            ))}
          </div>
          <div className="border-border/70 bg-card space-y-4 rounded-2xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        </div>
        <TableSkeleton label={label} rows={rows} columns={columns} />
      </StatusRegion>
    );
  }

  if (variant === "accountSettingsWorkspace") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton action={false} />
        <div className="grid min-w-0 gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <div
            className="border-border/70 bg-card grid min-w-0 grid-cols-2 gap-2 rounded-2xl border p-3 lg:grid-cols-1"
            aria-hidden="true"
          >
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-10 rounded-xl" />
            ))}
          </div>
          <div
            className="border-border/70 bg-card min-w-0 space-y-5 rounded-2xl border p-4 sm:p-6"
            aria-hidden="true"
          >
            <div className="space-y-2">
              <Skeleton className="h-5 w-48 max-w-full" />
              <Skeleton className="h-3 w-full max-w-xl" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="space-y-2">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-11 w-full rounded-xl" />
                </div>
              ))}
            </div>
            <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
              <Skeleton className="h-10 w-full rounded-xl sm:w-24" />
              <Skeleton className="h-10 w-full rounded-xl sm:w-32" />
            </div>
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "supportWorkspace") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <div
          className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]"
          aria-hidden="true"
        >
          <div className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-9 w-24 rounded-xl" />
            </div>
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <div className="flex justify-end">
              <Skeleton className="h-10 w-full rounded-xl sm:w-32" />
            </div>
          </div>
          <div className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-44" />
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        </div>
        <TableSkeleton label={label} rows={3} columns={4} />
      </StatusRegion>
    );
  }

  if (variant === "notificationOperations") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <PageIntroSkeleton />
        <SummaryCardsSkeleton count={4} />
        <div
          className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
          <DirectoryToolbarSkeleton />
          <TableSkeleton label={label} rows={rows} columns={columns} />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "calendarCourseChoices") {
    return (
      <StatusRegion label={label} className={cn("space-y-2", className)}>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex items-center gap-3 rounded-xl border p-3"
            aria-hidden="true"
          >
            <Skeleton className="hidden size-9 shrink-0 rounded-lg min-[440px]:block" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="size-5 shrink-0 rounded-full" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "professionalDocumentRows") {
    return (
      <StatusRegion label={label} className={cn("space-y-3", className)}>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            aria-hidden="true"
          >
            <Skeleton className="size-10 rounded-lg" />
            <div className="min-w-0 space-y-2">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="hidden h-7 w-20 rounded-full sm:block" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "notificationPreferenceRows") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "divide-border/70 border-border/70 bg-card divide-y rounded-xl border px-4",
          className
        )}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex min-w-0 items-center gap-3 py-4"
            aria-hidden="true"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-48 max-w-full" />
              <Skeleton className="h-3 w-full max-w-sm" />
            </div>
            <Skeleton className="h-6 w-11 shrink-0 rounded-full" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "questionnaireAssignmentRows") {
    return (
      <StatusRegion label={label} className={cn("space-y-2.5", className)}>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-xl border p-3"
            aria-hidden="true"
          >
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <div className="hidden space-y-2 sm:block">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-14" />
            </div>
            <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "assessmentCourseRows") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-2 sm:grid-cols-2", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-xl border p-3"
            aria-hidden="true"
          >
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="size-5 shrink-0 rounded-full" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "certificateCourseRows") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card divide-border/70 divide-y rounded-xl border px-3",
          className
        )}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 py-3"
            aria-hidden="true"
          >
            <Skeleton className="size-4 shrink-0 rounded-full" />
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "certificateLearnerRows") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card divide-border/70 divide-y rounded-xl border px-3",
          className
        )}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex min-w-0 items-center gap-3 py-3"
            aria-hidden="true"
          >
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-40 max-w-full" />
              <Skeleton className="h-3 w-56 max-w-full" />
            </div>
            <Skeleton className="size-4 shrink-0 rounded" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "membershipDocumentRows") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-2 sm:grid-cols-2", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-lg border p-3"
            aria-hidden="true"
          >
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="h-6 w-14 shrink-0 rounded-full" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "memberActivityRows") {
    return (
      <StatusRegion label={label} className={cn("space-y-0", className)}>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="relative flex min-w-0 gap-3 pb-5 last:pb-0"
            aria-hidden="true"
          >
            <div className="flex flex-col items-center">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              {index < rows - 1 && (
                <span className="bg-border mt-1 h-full w-px" />
              )}
            </div>
            <div className="border-border/70 bg-card min-w-0 flex-1 space-y-2 rounded-xl border p-3">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-full max-w-sm" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "upcomingActivityRows") {
    return (
      <StatusRegion label={label} className={cn("space-y-2.5", className)}>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-xl border p-3"
            aria-hidden="true"
          >
            <div className="border-border flex size-11 shrink-0 flex-col items-center justify-center rounded-lg border">
              <Skeleton className="h-2 w-5" />
              <Skeleton className="mt-1 h-3 w-6" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="hidden h-6 w-16 rounded-full sm:block" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "curriculumMaterialRows") {
    return (
      <StatusRegion label={label} className={cn("space-y-2", className)}>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 items-center gap-2.5 rounded-lg border p-3"
            aria-hidden="true"
          >
            <Skeleton className="h-5 w-3 shrink-0 rounded" />
            <Skeleton className="size-8 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="size-4 shrink-0 rounded" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "curriculumAssessmentRows") {
    return (
      <StatusRegion label={label} className={cn("space-y-2", className)}>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-lg border p-3"
            aria-hidden="true"
          >
            <Skeleton className="size-4 shrink-0 rounded" />
            <Skeleton className="size-9 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-7 w-16 shrink-0 rounded-lg" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "studyResourceRows") {
    return (
      <StatusRegion label={label} className={cn("space-y-3", className)}>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] gap-3 rounded-xl border p-3 sm:grid-cols-[8rem_minmax(0,1fr)]"
            aria-hidden="true"
          >
            <Skeleton className="h-16 w-full rounded-lg sm:h-20" />
            <div className="min-w-0 space-y-2 py-1">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-full max-w-sm" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "compact") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card flex min-h-16 min-w-0 items-center gap-3 rounded-xl border p-3 sm:p-4",
          className
        )}
      >
        <Skeleton className="size-9 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1 space-y-2" aria-hidden="true">
          <Skeleton className="h-3.5 w-2/5 max-w-44" />
          <Skeleton className="h-3 w-3/4 max-w-72" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "auditAccessCheck") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-lg border p-3",
          className
        )}
      >
        <Skeleton className="size-8 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1 space-y-2" aria-hidden="true">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-48 max-w-full" />
        </div>
        <Skeleton className="h-7 w-16 shrink-0 rounded-full" />
      </StatusRegion>
    );
  }

  if (variant === "studyProgressRestore") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-4",
          className
        )}
      >
        <div className="flex items-center gap-3" aria-hidden="true">
          <Skeleton className="size-9 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
      </StatusRegion>
    );
  }

  if (variant === "metrics") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid grid-cols-2 gap-3 sm:grid-cols-4", className)}
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-7 w-1/2" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "courseCompletionMetrics") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", className)}
      >
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "learningOutcomeMetrics") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid grid-cols-2 gap-3 sm:grid-cols-4", className)}
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card space-y-3 rounded-xl border p-3 sm:p-4"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="size-7 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-14" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "operationsMetrics") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 items-start gap-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-24 max-w-full" />
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "courseStudyProgressMetrics") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4",
          className
        )}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-3"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-5 w-14" />
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="grid gap-3 sm:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="bg-muted/30 flex items-center gap-2 rounded-lg p-3"
            >
              <Skeleton className="size-7 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-10" />
              </div>
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "panel") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-5",
          className
        )}
      >
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-4 w-40 max-w-full" />
          <Skeleton className="h-3 w-3/4 max-w-80" />
        </div>
        <Skeleton className="h-28 w-full rounded-lg" />
      </StatusRegion>
    );
  }

  if (variant === "evidenceAccess") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4",
          className
        )}
      >
        <div className="flex items-center gap-3" aria-hidden="true">
          <Skeleton className="size-10 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-12 rounded-lg" />
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "announcementAccess") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-4",
          className
        )}
      >
        <div className="flex items-center gap-3" aria-hidden="true">
          <Skeleton className="size-9 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-52 max-w-full" />
          </div>
        </div>
        <div className="divide-border divide-y" aria-hidden="true">
          {Array.from({ length: 2 }, (_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-3 py-3"
            >
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "supportContext") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card grid min-w-0 gap-4 rounded-xl border p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center",
          className
        )}
      >
        <Skeleton className="size-11 rounded-xl" />
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-3 w-full max-w-md" />
        </div>
        <Skeleton className="h-9 w-full rounded-lg sm:w-28" />
      </StatusRegion>
    );
  }

  if (variant === "cards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <Skeleton className="h-16 w-full rounded-lg" />
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "certificateCards") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "collection-grid grid sm:grid-cols-2 xl:grid-cols-3",
          className
        )}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 rounded-xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 gap-3">
                <Skeleton className="size-11 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3 w-28 max-w-full" />
                  <Skeleton className="h-5 w-44 max-w-full" />
                  <Skeleton className="h-3 w-36 max-w-full" />
                </div>
              </div>
              <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <div className="bg-muted/30 space-y-2 rounded-lg p-3">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-4 w-32 max-w-full" />
              </div>
              <div className="bg-muted/30 space-y-2 rounded-lg p-3">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-24" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
              <Skeleton className="h-9 w-32 rounded-lg" />
              <Skeleton className="h-9 w-28 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "trainerApprovalCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-4 lg:grid-cols-2", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 rounded-xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex min-w-0 items-start gap-3.5">
              <Skeleton className="size-12 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Skeleton className="h-4 w-36 max-w-full" />
                  <Skeleton className="h-6 w-24 rounded-full" />
                </div>
                <Skeleton className="h-3 w-52 max-w-full" />
                <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
                  <Skeleton className="h-3 w-36 max-w-full" />
                  <Skeleton className="h-3 w-28 max-w-full" />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end border-t pt-4">
              <Skeleton className="h-9 w-28 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "assignmentCards") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "collection-grid grid sm:grid-cols-2 xl:grid-cols-3",
          className
        )}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-muted/30 space-y-2 rounded-lg p-3">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-20" />
              </div>
              <div className="bg-muted/30 space-y-2 rounded-lg p-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-16" />
              </div>
            </div>
            <div className="flex justify-between gap-3 border-t pt-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "auditCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("collection-grid grid", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-2/5" />
              </div>
              <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
            </div>
            <div className="border-border space-y-2 border-t pt-3">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "professionalDocumentCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("collection-grid grid", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <div className="border-border grid gap-2 border-t pt-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-32 max-w-full" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-9 w-24 rounded-lg" />
              <Skeleton className="h-9 w-20 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "invitationCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("collection-grid grid", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
            </div>
            <div className="border-border grid grid-cols-2 gap-3 border-t pt-3">
              <div className="space-y-2">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-3 w-20" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <Skeleton className="h-9 w-28 rounded-lg" />
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "evidenceCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("collection-grid grid", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
            </div>
            <div className="bg-muted/30 space-y-2 rounded-xl p-3">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "platformUserCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("collection-grid grid", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Skeleton className="size-11 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
            <div className="border-border flex flex-wrap gap-2 border-t pt-3">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
            <Skeleton className="h-9 w-full rounded-lg" />
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "organizationCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("collection-grid grid", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex min-w-0 items-start gap-3">
              <Skeleton className="size-11 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-2/5" />
              </div>
              <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
            </div>
            <Skeleton className="h-12 w-full" />
            <div className="border-border flex items-center justify-between gap-3 border-t pt-3">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "trainingRequirementCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("collection-grid grid", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-2/5" />
              </div>
              <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
            </div>
            <Skeleton className="h-10 w-full rounded-lg" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <div className="border-border flex justify-end border-t pt-3">
              <Skeleton className="h-9 w-28 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "matchingRunCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("collection-grid grid", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <article
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5"
            aria-hidden="true"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-14 rounded-lg" />
              <Skeleton className="h-14 rounded-lg" />
            </div>
            <div className="border-border flex items-center justify-between gap-3 border-t pt-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
          </article>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "enrollmentCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-11 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
            </div>
            <div className="bg-muted/35 space-y-2 rounded-lg p-3">
              <div className="flex justify-between gap-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-10" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <div className="flex justify-between gap-3">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
            <div className="flex justify-between gap-3">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "notificationCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="size-2.5 shrink-0 rounded-full" />
            </div>
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-12 w-full rounded-lg" />
            <div className="flex justify-between gap-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-8 w-20 rounded-lg" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "announcementCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-5 w-4/5" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <div className="border-border/70 flex items-center justify-between gap-3 border-t pt-3">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="size-8 rounded-lg" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "assessmentCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <Skeleton className="h-3 w-full" />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
            <div className="flex justify-between gap-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-9 w-24 rounded-lg" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "attemptCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <Skeleton className="size-10 shrink-0 rounded-full" />
            </div>
            <div className="bg-muted/35 flex items-center justify-between gap-3 rounded-lg p-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-5 w-14" />
            </div>
            <div className="flex justify-between gap-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "feedbackCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-9 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-6 w-14 rounded-full" />
            </div>
            <Skeleton className="h-3 w-28" />
            <div className="bg-muted/35 space-y-2 rounded-lg p-3">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "materialCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 overflow-hidden rounded-xl border"
            aria-hidden="true"
          >
            <Skeleton className="h-36 w-full rounded-none sm:h-40" />
            <div className="space-y-3 p-4">
              <div className="flex items-start gap-3">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-3 w-full" />
              <div className="flex justify-between gap-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "questionnaireCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <div className="bg-muted/30 space-y-2 rounded-lg p-3">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-6 w-16 rounded-full" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "courseCatalogueCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 overflow-hidden rounded-xl border"
            aria-hidden="true"
          >
            <Skeleton className="h-32 w-full rounded-none sm:h-36" />
            <div className="space-y-3 p-4">
              <div className="flex justify-between gap-3">
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
              <div className="flex justify-between gap-3 pt-1">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-9 w-24 rounded-lg" />
              </div>
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "curriculumHubCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <Skeleton className="h-3 w-full" />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
            <div className="flex justify-between gap-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-8 w-20 rounded-lg" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "myCourseCards") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card min-w-0 space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <div className="bg-muted/30 space-y-2 rounded-lg p-3">
              <div className="flex justify-between">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-10" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
            </div>
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "chart") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-5",
          className
        )}
      >
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-4 w-40 max-w-full" />
          <Skeleton className="h-3 w-3/5 max-w-72" />
        </div>
        <Skeleton className="h-48 w-full rounded-lg sm:h-56" />
      </StatusRegion>
    );
  }

  if (variant === "details") {
    return (
      <StatusRegion
        label={label}
        className={cn("grid gap-4 sm:grid-cols-2", className)}
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="space-y-2" aria-hidden="true">
            <Skeleton className="h-3 w-24 max-w-full" />
            <Skeleton className="h-4 w-full max-w-72" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "evidenceDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(16rem,0.75fr)]",
          className
        )}
      >
        <div
          className="border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40 max-w-full" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <Skeleton className="h-5 w-3/4 max-w-sm" />
          <Skeleton className="h-28 w-full rounded-lg" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-14 rounded-lg" />
            <Skeleton className="h-14 rounded-lg" />
          </div>
        </div>
        <div
          className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <Skeleton className="h-5 w-32" />
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex gap-3">
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "questionnaireDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="h-3 w-full max-w-2xl" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-7 w-28 rounded-full" />
            <Skeleton className="h-7 w-20 rounded-full" />
          </div>
        </div>
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex gap-3">
              <Skeleton className="size-7 shrink-0 rounded-lg" />
              <Skeleton className="h-4 w-4/5" />
            </div>
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "questionnaireAssignmentDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-5",
          className
        )}
      >
        <div className="flex items-center gap-3" aria-hidden="true">
          <Skeleton className="size-11 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-52 max-w-full" />
            <Skeleton className="h-3 w-36" />
          </div>
          <Skeleton className="h-7 w-20 rounded-full" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="bg-muted/30 space-y-2 rounded-lg p-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
        <div className="space-y-2" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-lg border p-3"
            >
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="h-3 min-w-0 flex-1" />
              <Skeleton className="h-3 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "announcementDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-6",
          className
        )}
      >
        <div className="flex flex-wrap items-center gap-2" aria-hidden="true">
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="ml-auto h-3 w-28" />
        </div>
        <Skeleton className="h-6 w-4/5 max-w-xl" />
        <div
          className="bg-muted/25 space-y-3 rounded-lg p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-4/5" />
          <Skeleton className="h-3 w-2/3" />
        </div>
        <div
          className="border-border/70 flex items-center gap-3 border-t pt-4"
          aria-hidden="true"
        >
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "assessmentDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex flex-wrap justify-between gap-3">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-28" />
              </div>
            ))}
          </div>
        </div>
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "auditEventDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card flex flex-wrap items-center gap-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="size-10 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-60 max-w-full" />
            <Skeleton className="h-3 w-36" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <div
          className="border-border/70 bg-card grid gap-4 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-hidden="true"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-full max-w-48" />
            </div>
          ))}
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-36 w-full rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "feedbackDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card flex flex-wrap items-start gap-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex gap-1">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="size-4 rounded-sm" />
            ))}
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-3 w-28" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "matchingRunDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-2 rounded-xl border p-3"
              aria-hidden="true"
            >
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ))}
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <div className="flex justify-between gap-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-lg border p-3"
            >
              <Skeleton className="size-8 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "notificationDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-5",
          className
        )}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-3"
          aria-hidden="true"
        >
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-3 w-28" />
        </div>
        <Skeleton className="h-5 w-3/4 max-w-lg" />
        <div
          className="bg-muted/25 space-y-3 rounded-lg p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-2/3" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2" aria-hidden="true">
          <Skeleton className="h-12 rounded-lg" />
          <Skeleton className="h-12 rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "notificationDeliveryDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card grid gap-3 rounded-xl border p-4 sm:grid-cols-3"
          aria-hidden="true"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-full" />
            </div>
          ))}
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-28 w-full rounded-lg" />
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "organizationApplicationDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]",
          className
        )}
      >
        <div
          className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-52 max-w-full" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "supportReportDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <div className="flex flex-wrap justify-between gap-3">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
        <div
          className="border-border/70 bg-card space-y-4 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-36" />
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex gap-3">
              <Skeleton className="size-7 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "trainerProfileDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card flex flex-wrap items-center gap-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="size-14 rounded-2xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-20 w-full rounded-lg" />
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-3 w-4/5" />
            ))}
          </div>
          <div
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg" />
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "organizationAccess") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card flex min-w-0 items-center gap-3 rounded-xl border p-4",
          className
        )}
      >
        <Skeleton className="size-9 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1 space-y-2" aria-hidden="true">
          <Skeleton className="h-4 w-36 max-w-full" />
          <Skeleton className="h-3 w-full max-w-sm" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "professionalProfileForm") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        </div>
        <div
          className="border-border/70 bg-card grid gap-3 rounded-xl border p-4 sm:grid-cols-2"
          aria-hidden="true"
        >
          {Array.from({ length: 2 }, (_, index) => (
            <Skeleton key={index} className="h-16 rounded-lg" />
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "applicationReadiness") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]",
          className
        )}
      >
        <div
          className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <Skeleton className="h-5 w-56 max-w-full" />
          <Skeleton className="h-3 w-full max-w-lg" />
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-lg border p-3"
            >
              <Skeleton className="size-8 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="size-5 rounded-full" />
            </div>
          ))}
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "enrollmentPolicyForm") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-5 rounded-xl border p-4 sm:p-5",
          className
        )}
      >
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3 w-full max-w-md" />
        </div>
        <div className="space-y-3" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-lg border p-3"
            >
              <Skeleton className="size-5 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-3/4" />
              </div>
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "organizationSettingsForm") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card flex items-center gap-4 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="size-16 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
        <div
          className="border-border/70 bg-card grid gap-4 rounded-xl border p-4 sm:grid-cols-2"
          aria-hidden="true"
        >
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <Skeleton className="h-10 w-28 rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "notificationPreferencesForm") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div className="border-border/70 bg-card overflow-hidden rounded-xl border">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 flex items-center gap-3 border-b px-4 py-4 last:border-b-0"
              aria-hidden="true"
            >
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-40 max-w-full" />
                <Skeleton className="h-3 w-full max-w-sm" />
              </div>
              <Skeleton className="h-6 w-11 shrink-0 rounded-full" />
            </div>
          ))}
        </div>
        <div
          className="border-border/70 bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-10 w-44 rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "form") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "border-border/70 bg-card min-w-0 space-y-5 rounded-xl border p-4 sm:p-6",
          className
        )}
      >
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-5 w-48 max-w-full" />
          <Skeleton className="h-3.5 w-full max-w-lg" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
          {Array.from({ length: rows }, (_, index) => (
            <div key={index} className="min-w-0 space-y-2">
              <Skeleton className="h-3 w-28 max-w-full" />
              <Skeleton className="h-11 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <Skeleton className="h-24 w-full rounded-lg" />
        <div className="flex justify-end">
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "videoPlayer") {
    return (
      <StatusRegion
        label={label}
        className={cn("mx-auto w-full max-w-6xl space-y-4", className)}
      >
        <div className="bg-foreground/95 relative aspect-video overflow-hidden rounded-2xl">
          <Skeleton className="absolute inset-0 h-full w-full rounded-none opacity-10" />
          <div className="absolute inset-x-0 bottom-0 space-y-3 bg-gradient-to-t from-black/70 to-transparent p-4 sm:p-6">
            <Skeleton className="h-1.5 w-full rounded-full" />
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-8 w-8 rounded-full" />
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3 max-w-lg" />
            <Skeleton className="h-3 w-1/2 max-w-sm" />
          </div>
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "documentViewer") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-3", className)}
      >
        <div
          className="border-border/70 bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"
          aria-hidden="true"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-lg" />
            <Skeleton className="h-4 w-40 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </div>
        <div className="border-border/70 bg-muted/30 flex min-h-[24rem] justify-center rounded-xl border p-3 sm:p-6">
          <div
            className="border-border bg-card min-h-[22rem] w-full max-w-3xl space-y-5 rounded-lg border p-5 shadow-sm sm:p-8"
            aria-hidden="true"
          >
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
            <div className="space-y-3 pt-4">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton
                  key={index}
                  className={cn("h-3", index % 3 === 0 ? "w-5/6" : "w-full")}
                />
              ))}
            </div>
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "curriculumPreview") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]",
          className
        )}
      >
        <div
          className="border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="flex flex-wrap justify-between gap-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
          <Skeleton className="aspect-video w-full rounded-xl" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-full" />
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-32" />
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex gap-3 rounded-lg border p-2.5">
              <Skeleton className="size-8 shrink-0 rounded" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "resumeResource") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card flex flex-wrap items-center gap-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="size-11 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
        <div className="bg-foreground/95 relative aspect-video overflow-hidden rounded-2xl">
          <div className="absolute inset-x-0 bottom-0 space-y-3 bg-gradient-to-t from-black/70 to-transparent p-4">
            <Skeleton className="h-1.5 w-full rounded-full" />
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "studyResource") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]",
          className
        )}
      >
        <div
          className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5"
          aria-hidden="true"
        >
          <div className="space-y-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-40" />
          </div>
          <Skeleton className="aspect-video w-full rounded-xl" />
          <div className="flex justify-between gap-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-32" />
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "media") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div className="flex min-w-0 items-center gap-3" aria-hidden="true">
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3 max-w-72" />
            <Skeleton className="h-3 w-1/3 max-w-40" />
          </div>
        </div>
        <Skeleton className="aspect-video w-full rounded-xl" />
        <div className="flex items-center gap-3" aria-hidden="true">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <Skeleton className="h-2 min-w-0 flex-1 rounded-full" />
          <Skeleton className="h-3 w-10 shrink-0" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "courseDetails") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]",
          className
        )}
      >
        <div className="border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-6">
          <Skeleton className="aspect-[16/7] w-full rounded-xl" />
          <Skeleton className="h-6 w-3/4 max-w-xl" />
          <Skeleton className="h-4 w-full max-w-2xl" />
          <Skeleton className="h-4 w-5/6 max-w-xl" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-16 rounded-lg" />
            ))}
          </div>
        </div>
        <div className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "publishedCoursePreview") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card overflow-hidden rounded-xl border"
          aria-hidden="true"
        >
          <Skeleton className="h-36 w-full rounded-none sm:h-52" />
          <div className="space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <Skeleton className="h-7 w-3/4 max-w-xl" />
            <Skeleton className="h-3 w-full max-w-2xl" />
            <Skeleton className="h-3 w-5/6 max-w-xl" />
            <div className="grid gap-3 sm:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => (
                <Skeleton key={index} className="h-14 rounded-lg" />
              ))}
            </div>
          </div>
        </div>
        <div
          className="border-border/70 bg-card grid gap-4 rounded-xl border p-4 sm:grid-cols-2"
          aria-hidden="true"
        >
          <Skeleton className="h-20 rounded-lg" />
          <Skeleton className="h-20 rounded-lg" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "courseStudyOverview") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="flex min-w-0 flex-wrap items-center justify-between gap-3"
          aria-hidden="true"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3 max-w-md" />
            <Skeleton className="h-3 w-1/3 max-w-48" />
          </div>
          <Skeleton className="h-10 w-28 rounded-lg" />
        </div>
        <div className="grid min-w-0 gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
          <div className="border-border/70 bg-card space-y-3 rounded-xl border p-3 sm:p-4">
            <Skeleton className="h-4 w-2/3" />
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-11 w-full rounded-lg" />
            ))}
          </div>
          <div className="min-w-0 space-y-4">
            <Skeleton className="aspect-video w-full rounded-xl" />
            <div className="border-border/70 bg-card space-y-3 rounded-xl border p-4 sm:p-5">
              <Skeleton className="h-5 w-2/3 max-w-md" />
              <Skeleton className="h-3 w-full max-w-2xl" />
              <Skeleton className="h-3 w-4/5 max-w-xl" />
            </div>
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "curriculumOutline") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(15rem,0.75fr)_minmax(0,1.25fr)]">
          <div
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-4 w-32" />
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-2 rounded-lg border p-3">
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
          <div
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-5 w-56 max-w-full" />
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="bg-muted/30 flex items-center gap-3 rounded-lg p-3"
              >
                <Skeleton className="size-8 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "skillsCatalog") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <div
          className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-end"
          aria-hidden="true"
        >
          <div className="min-w-0 flex-1 space-y-2.5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-7 w-64 max-w-full" />
            <Skeleton className="h-4 w-full max-w-xl" />
          </div>
          <Skeleton className="h-11 w-full rounded-xl sm:w-32" />
        </div>
        <div className="border-border/70 bg-card space-y-3 rounded-xl border p-3 sm:p-4">
          <Skeleton className="h-11 w-full rounded-lg" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-9 w-24 rounded-lg" />
            ))}
          </div>
        </div>
        <TableSkeleton label={label} rows={5} columns={5} />
      </StatusRegion>
    );
  }

  if (variant === "competencyCatalog") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <div
          className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"
          aria-hidden="true"
        >
          <div className="space-y-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-7 w-64 max-w-full" />
            <Skeleton className="h-3 w-full max-w-xl" />
          </div>
          <Skeleton className="h-10 w-full rounded-lg sm:w-36" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-2 rounded-xl border p-4"
              aria-hidden="true"
            >
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-12" />
              <Skeleton className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <div className="flex flex-wrap justify-between gap-3">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-9 w-40 rounded-lg" />
          </div>
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(8rem,0.7fr)_auto]"
            >
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-56 max-w-full" />
              </div>
              <Skeleton className="hidden h-7 w-24 rounded-full sm:block" />
              <Skeleton className="size-8 rounded-lg" />
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "userProfile") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div className="border-border/70 bg-card overflow-hidden rounded-xl border">
          <Skeleton className="h-24 w-full rounded-none sm:h-32" />
          <div className="flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-end sm:gap-4 sm:p-5">
            <Skeleton className="border-card -mt-10 size-20 shrink-0 rounded-2xl border-4 sm:-mt-12 sm:size-24" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-56 max-w-full" />
              <Skeleton className="h-3.5 w-40 max-w-full" />
            </div>
            <Skeleton className="h-10 w-full rounded-lg sm:w-32" />
          </div>
        </div>
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)]">
          <div className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-40" />
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="space-y-2">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-4 w-full max-w-52" />
                </div>
              ))}
            </div>
          </div>
          <div className="border-border/70 bg-card space-y-3 rounded-xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="h-14 w-full rounded-lg" />
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "organizationProfile") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card overflow-hidden rounded-xl border"
          aria-hidden="true"
        >
          <Skeleton className="h-24 w-full rounded-none sm:h-32" />
          <div className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
            <Skeleton className="size-16 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-56 max-w-full" />
              <Skeleton className="h-3 w-40" />
            </div>
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-2 rounded-xl border p-4"
              aria-hidden="true"
            >
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-14" />
            </div>
          ))}
        </div>
        <div
          className="border-border/70 bg-card grid gap-4 rounded-xl border p-4 sm:grid-cols-2"
          aria-hidden="true"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-full" />
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "accountWorkspace") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(17rem,0.8fr)]",
          className
        )}
      >
        <div
          className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-6"
          aria-hidden="true"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 2 }, (_, index) => (
              <Skeleton key={index} className="h-20 rounded-xl" />
            ))}
          </div>
        </div>
        <div
          className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <Skeleton className="h-4 w-36" />
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="size-6 rounded-full" />
              <Skeleton className="h-3 min-w-0 flex-1" />
            </div>
          ))}
        </div>
      </StatusRegion>
    );
  }

  if (variant === "certificate") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div className="border-primary/25 bg-card relative mx-auto aspect-[1.414] w-full max-w-4xl overflow-hidden rounded-xl border-2 p-4 sm:p-8">
          <div className="border-primary/15 pointer-events-none absolute inset-2 rounded-lg border sm:inset-4" />
          <div className="relative flex h-full flex-col items-center justify-center gap-3 text-center sm:gap-5">
            <Skeleton className="h-3 w-36 max-w-full" />
            <Skeleton className="h-7 w-3/4 max-w-xl sm:h-9" />
            <Skeleton className="h-3 w-48 max-w-full" />
            <Skeleton className="h-5 w-2/3 max-w-lg sm:h-7" />
            <div className="mt-auto flex w-full items-end justify-between gap-4">
              <div className="space-y-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-px w-28 max-w-full" />
              </div>
              <Skeleton className="size-12 shrink-0 rounded-lg sm:size-16" />
            </div>
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "learning") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-3 rounded-xl border p-3 sm:p-4"
            >
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-7 w-1/2" />
            </div>
          ))}
        </div>
        <div className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5">
          <div
            className="flex flex-wrap items-center justify-between gap-3"
            aria-hidden="true"
          >
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>
          <Skeleton className="h-3 w-full rounded-full" />
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 2 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-full rounded-lg" />
            ))}
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)]">
          <div className="border-border/70 bg-card space-y-3 rounded-xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-40" />
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-full rounded-lg" />
            ))}
          </div>
          <div className="border-border/70 bg-card space-y-3 rounded-xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-36" />
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-11 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "assessment") {
    return (
      <StatusRegion
        label={label}
        className={cn("mx-auto w-full max-w-4xl space-y-4", className)}
      >
        <div className="border-border/70 bg-card flex min-w-0 items-center justify-between gap-4 rounded-xl border p-4">
          <div className="min-w-0 flex-1 space-y-2" aria-hidden="true">
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="h-3 w-32 max-w-full" />
          </div>
          <Skeleton className="size-11 shrink-0 rounded-full" />
        </div>
        <div className="border-border/70 bg-card space-y-5 rounded-xl border p-4 sm:p-6">
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-5 w-4/5 max-w-2xl" />
          <div className="space-y-3">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="border-border flex min-h-12 items-center gap-3 rounded-xl border px-3"
                aria-hidden="true"
              >
                <Skeleton className="size-4 shrink-0 rounded-full" />
                <Skeleton className="h-3.5 w-3/4" />
              </div>
            ))}
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "calendar") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-3"
          aria-hidden="true"
        >
          <Skeleton className="h-6 w-44 max-w-full" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <Skeleton className="h-10 w-24 rounded-lg" />
          </div>
        </div>
        <div className="border-border/70 bg-card overflow-hidden rounded-xl border">
          <div
            className="bg-border/70 grid grid-cols-7 gap-px"
            aria-hidden="true"
          >
            {Array.from({ length: 42 }, (_, index) => (
              <div
                key={index}
                className="bg-card min-h-16 p-1.5 sm:min-h-24 sm:p-2"
              >
                <Skeleton className="h-3 w-5" />
                {index % 5 === 0 && (
                  <Skeleton className="mt-3 h-5 w-full rounded" />
                )}
              </div>
            ))}
          </div>
        </div>
      </StatusRegion>
    );
  }

  if (variant === "curriculumWorkspace") {
    return (
      <StatusRegion
        label={label}
        className={cn(
          "grid min-w-0 gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]",
          className
        )}
      >
        <div className="border-border/70 bg-card space-y-3 rounded-xl border p-4">
          <Skeleton className="h-5 w-2/3" />
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full rounded-lg" />
          ))}
        </div>
        <div className="border-border/70 bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-6">
          <Skeleton className="h-6 w-2/3 max-w-md" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      </StatusRegion>
    );
  }

  if (variant === "curriculumSections") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-4", className)}
      >
        <div
          className="border-border/70 bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
          aria-hidden="true"
        >
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-40" />
          </div>
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
        {Array.from({ length: 3 }, (_, section) => (
          <div
            key={section}
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="size-8 rounded-lg" />
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="ml-auto size-8 rounded-lg" />
            </div>
            {Array.from({ length: 2 }, (_, lesson) => (
              <div
                key={lesson}
                className="bg-muted/25 ml-3 flex items-center gap-3 rounded-lg p-3 sm:ml-8"
              >
                <Skeleton className="size-7 rounded" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </StatusRegion>
    );
  }

  if (variant === "learningInsightsPage") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <div
          className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-end"
          aria-hidden="true"
        >
          <div className="min-w-0 flex-1 space-y-2.5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-7 w-64 max-w-full" />
            <Skeleton className="h-4 w-full max-w-xl" />
          </div>
          <Skeleton className="h-10 w-full rounded-lg sm:w-40" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-3 rounded-xl border p-3 sm:p-4"
            >
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-7 w-1/2" />
            </div>
          ))}
        </div>
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {Array.from({ length: 2 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5"
            >
              <Skeleton className="h-5 w-40 max-w-full" />
              <Skeleton className="h-48 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <TableSkeleton label={label} rows={4} columns={5} />
      </StatusRegion>
    );
  }

  if (variant === "learningAnalyticsPanel") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-3 rounded-xl border p-3"
              aria-hidden="true"
            >
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-6 w-1/2" />
            </div>
          ))}
        </div>
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.8fr)]">
          <div
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-44 w-full rounded-lg" />
          </div>
          <div
            className="border-border/70 bg-card space-y-3 rounded-xl border p-4"
            aria-hidden="true"
          >
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
        <TableSkeleton label={label} rows={5} columns={6} />
      </StatusRegion>
    );
  }

  if (variant === "platformDashboard") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-5", className)}
      >
        <div
          className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-end"
          aria-hidden="true"
        >
          <div className="min-w-0 flex-1 space-y-2.5">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-8 w-72 max-w-full" />
            <Skeleton className="h-4 w-full max-w-xl" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-24 rounded-lg" />
            <Skeleton className="h-10 w-28 rounded-lg" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="border-border/70 bg-card space-y-3 rounded-xl border p-3 sm:p-4"
            >
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-7 w-1/2" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          ))}
        </div>
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <div className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-40 max-w-full" />
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="size-8 shrink-0 rounded-lg" />
                <Skeleton className="h-3 min-w-0 flex-1" />
                <Skeleton className="h-3 w-10 shrink-0" />
              </div>
            ))}
          </div>
          <div className="border-border/70 bg-card space-y-4 rounded-xl border p-4 sm:p-5">
            <Skeleton className="h-5 w-40 max-w-full" />
            <Skeleton className="h-44 w-full rounded-lg" />
          </div>
        </div>
        <TableSkeleton label={label} rows={4} columns={5} />
      </StatusRegion>
    );
  }

  if (variant === "timeline") {
    return (
      <StatusRegion
        label={label}
        className={cn("min-w-0 space-y-3", className)}
      >
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-border/70 bg-card flex min-w-0 gap-3 rounded-xl border p-3 sm:p-4"
          >
            <div className="flex flex-col items-center" aria-hidden="true">
              <Skeleton className="size-9 shrink-0 rounded-full" />
              {index < rows - 1 && (
                <Skeleton className="my-1 min-h-7 w-0.5 flex-1" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2 pt-1" aria-hidden="true">
              <Skeleton className="h-4 w-2/3 max-w-sm" />
              <Skeleton className="h-3 w-full max-w-xl" />
              <Skeleton className="h-3 w-1/3 max-w-48" />
            </div>
          </div>
        ))}
      </StatusRegion>
    );
  }

  return <ListSkeleton label={label} rows={rows} className={className} />;
}

/**
 * Mirrors the selected layout while a collection is initially loading.
 * Background refetches keep existing records visible.
 */
export function CollectionSkeleton({
  label = "Loading records",
  view = "list",
  rows = 5,
  columns = 5,
  cardVariant = "cards",
  className
}) {
  return view === "grid" ? (
    <SectionSkeleton
      label={label}
      variant={cardVariant}
      rows={rows}
      className={className}
    />
  ) : (
    <TableSkeleton
      label={label}
      rows={rows}
      columns={columns}
      className={className}
    />
  );
}
