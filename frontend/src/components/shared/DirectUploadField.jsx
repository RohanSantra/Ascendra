import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button.jsx";
import { CircleAlert, FileUp } from "@/components/ui/icons.jsx";

/** A bounded direct upload queue shared by profile and application documents. */
export function DirectUploadField({
  label,
  createTask,
  onComplete,
  clearCompletedOnSuccess = false,
  accept = ".pdf,.doc,.docx,.jpg,.jpeg,.png",
  maxBytes = 20 * 1024 * 1024,
  multiple = true
}) {
  const [rows, setRows] = useState([]);
  const entries = useRef([]),
    active = useRef(0);
  const update = (entry, values) => {
    Object.assign(entry, values);
    setRows(
      entries.current.map(({ id, name, status, percent, error }) => ({
        id,
        name,
        status,
        percent,
        error
      }))
    );
  };
  const start = (entry) => {
    active.current += 1;
    entry.controller = new AbortController();
    update(entry, { status: "uploading", error: null });
    entry.task
      .run({
        signal: entry.controller.signal,
        onProgress: (progress) =>
          update(entry, {
            percent: Math.round(
              typeof progress === "number"
                ? progress
                : (progress.percent ?? progress.percentage ?? 0)
            ),
            ...(progress.phase === "confirming" ? { status: "confirming" } : {})
          })
      })
      .then(async (result) => {
        update(entry, { status: "done", percent: 100 });
        await onComplete?.(result);
        entry.task = null;
        if (clearCompletedOnSuccess) {
          entries.current = entries.current.filter(
            (current) => current.id !== entry.id
          );
          setRows(
            entries.current.map(({ id, name, status, percent, error }) => ({
              id,
              name,
              status,
              percent,
              error
            }))
          );
        }
      })
      .catch((error) =>
        update(entry, {
          status:
            error.name === "AbortError" || error.code === "ERR_CANCELED"
              ? "cancelled"
              : "failed",
          error: error.message
        })
      )
      .finally(() => {
        active.current -= 1;
        pump();
      });
  };
  const pump = () => {
    for (const entry of entries.current) {
      if (active.current >= 2) break;
      if (entry.status === "queued") start(entry);
    }
  };
  return (
    <div className="min-w-0 space-y-3">
      <label className="border-border bg-card hover:border-primary/35 hover:bg-accent/55 focus-within:ring-ring inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-4 text-sm font-medium shadow-xs transition-colors focus-within:ring-2">
        <FileUp size={17} strokeWidth={1.8} aria-hidden="true" />
        {label}
        <input
          type="file"
          aria-label={label}
          multiple={multiple}
          accept={accept}
          className="sr-only"
          onChange={(event) => {
            const files = Array.from(event.target.files || []);
            event.target.value = "";
            for (const file of files) {
              const tooLarge = file.size < 1 || file.size > maxBytes;
              let task = null,
                validationError = tooLarge
                  ? `Choose a non-empty file up to ${maxBytes / 1024 / 1024} MB.`
                  : null;
              if (!tooLarge) {
                try {
                  task = createTask(file);
                } catch (error) {
                  validationError = error.message;
                }
              }
              const entry = {
                id: crypto.randomUUID(),
                name: file.name,
                task,
                status: validationError ? "invalid" : "queued",
                percent: 0,
                error: validationError
              };
              entries.current.push(entry);
              update(entry, {});
            }
            pump();
          }}
        />
      </label>
      {rows.length > 0 && (
        <ul aria-label={`${label} upload progress`} className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className="border-border/75 bg-card grid min-w-0 gap-2 rounded-xl border p-3 text-xs shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 font-medium break-all">
                  {row.name}
                </span>
                <span
                  role="status"
                  className={
                    row.status === "done"
                      ? "text-success inline-flex items-center gap-1.5 font-medium"
                      : row.error
                        ? "text-destructive inline-flex items-center gap-1.5 font-medium"
                        : "text-muted-foreground inline-flex items-center gap-1.5"
                  }
                >
                  {row.error ? (
                    <CircleAlert size={13} aria-hidden="true" />
                  ) : null}
                  {row.status === "confirming"
                    ? "Saving record…"
                    : row.status === "done"
                      ? "Uploaded"
                      : row.status === "uploading"
                        ? `${row.percent}%`
                        : row.status}
                </span>
              </div>
              {["uploading", "confirming"].includes(row.status) && (
                <>
                  <progress
                    aria-label={`Upload ${row.name}`}
                    value={row.percent}
                    max={100}
                    className="my-2 h-1 w-full"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      entries.current
                        .find((entry) => entry.id === row.id)
                        .controller.abort()
                    }
                  >
                    Cancel
                  </Button>
                </>
              )}
              {row.error && (
                <p role="alert" className="text-destructive mt-1">
                  {row.error}
                </p>
              )}
              {["failed", "cancelled"].includes(row.status) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    update(
                      entries.current.find((entry) => entry.id === row.id),
                      { status: "queued" }
                    );
                    pump();
                  }}
                >
                  Retry upload
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
