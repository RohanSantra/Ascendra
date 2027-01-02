function SkeletonBar({ className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-muted animate-pulse rounded motion-reduce:animate-none ${className}`}
    />
  );
}

function HeroSkeleton() {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <SkeletonBar className="mx-auto h-7 w-36 rounded-full" />
      <SkeletonBar className="mx-auto mt-6 h-11 w-4/5 max-w-xl" />
      <SkeletonBar className="mx-auto mt-3 h-5 w-full max-w-2xl" />
      <SkeletonBar className="mx-auto mt-2 h-5 w-3/4 max-w-xl" />
    </div>
  );
}

function RoleSummarySkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-7 flex flex-wrap justify-center gap-2.5"
    >
      <SkeletonBar className="h-8 w-28 rounded-full" />
      <SkeletonBar className="h-8 w-36 rounded-full" />
      <SkeletonBar className="h-8 w-32 rounded-full" />
    </div>
  );
}

function AccountCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="border-border bg-card min-w-0 animate-pulse rounded-2xl border p-5 shadow-sm motion-reduce:animate-none"
    >
      <div className="flex items-start justify-between gap-3">
        <SkeletonBar className="size-11 rounded-2xl" />
        <SkeletonBar className="h-5 w-24 rounded-full" />
      </div>
      <SkeletonBar className="mt-5 h-4 w-2/3" />
      <SkeletonBar className="mt-2.5 h-3 w-4/5" />
      <SkeletonBar className="mt-5 h-6 w-28 rounded-full" />
      <SkeletonBar className="mt-4 h-3 w-full" />
      <SkeletonBar className="mt-2 h-3 w-3/4" />
      <SkeletonBar className="mt-6 h-10 rounded-xl" />
    </div>
  );
}

function RecommendedSectionSkeleton() {
  return (
    <section className="mt-14" aria-hidden="true">
      <div className="mb-5">
        <SkeletonBar className="h-3 w-36" />
        <SkeletonBar className="mt-2 h-7 w-64" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <AccountCardSkeleton key={index} />
        ))}
      </div>
    </section>
  );
}

function SearchFilterSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="border-border bg-card grid gap-3 rounded-2xl border p-3 shadow-sm sm:grid-cols-[minmax(14rem,1.4fr)_minmax(12rem,0.8fr)_minmax(12rem,0.8fr)] sm:p-4"
    >
      <SkeletonBar className="h-11 rounded-xl" />
      <SkeletonBar className="h-11 rounded-xl" />
      <OrganizationFilterSkeleton />
    </div>
  );
}

function OrganizationFilterSkeleton() {
  return <SkeletonBar className="h-11 rounded-xl" />;
}

function PaginationSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-6 flex flex-col items-center justify-between gap-3 sm:flex-row"
    >
      <SkeletonBar className="h-4 w-52" />
      <div className="flex gap-2">
        <SkeletonBar className="h-10 w-24 rounded-lg" />
        <SkeletonBar className="h-10 w-24 rounded-lg" />
      </div>
    </div>
  );
}

function ExplorerFooterSkeleton() {
  return (
    <div aria-hidden="true" className="mt-16 grid gap-4 sm:grid-cols-3">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="border-border bg-card/70 rounded-2xl border p-5"
        >
          <SkeletonBar className="size-10 rounded-xl" />
          <SkeletonBar className="mt-4 h-4 w-2/3" />
          <SkeletonBar className="mt-2 h-3 w-full" />
          <SkeletonBar className="mt-2 h-3 w-4/5" />
        </div>
      ))}
    </div>
  );
}

export function DemoExplorerSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading demo accounts"
      className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8"
    >
      <span className="sr-only">Loading the demo explorer.</span>
      <HeroSkeleton />
      <RoleSummarySkeleton />
      <div className="mx-auto mt-12 max-w-6xl">
        <RecommendedSectionSkeleton />
        <section className="mt-14" aria-hidden="true">
          <SkeletonBar className="h-7 w-64" />
          <SkeletonBar className="mt-2 mb-5 h-4 w-96 max-w-full" />
          <SearchFilterSkeleton />
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <AccountCardSkeleton key={index} />
            ))}
          </div>
          <PaginationSkeleton />
        </section>
        <ExplorerFooterSkeleton />
      </div>
    </div>
  );
}
