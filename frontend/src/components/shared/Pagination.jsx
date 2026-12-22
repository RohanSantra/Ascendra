import { Button } from "@/components/ui/Button.jsx";

export function Pagination({
  page,
  totalPages = 0,
  total = 0,
  busy = false,
  onChange
}) {
  return (
    <nav
      aria-label="Result pages"
      className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
    >
      <p className="text-muted-foreground text-sm tabular-nums">
        {total} {total === 1 ? "record" : "records"} · Page {page} of{" "}
        {Math.max(1, totalPages)}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={busy || page <= 1}
          onClick={() => onChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
