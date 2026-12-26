import { useEffect, useMemo, useRef, useState } from "react";
import { FilePlus2, Search, Upload, X } from "@/components/ui/icons.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import {
  useCourseMaterials,
  useUploadCourseMaterial
} from "@/features/courseMaterials/hooks/useCourseMaterials.js";

const ACCEPTED_EXTENSIONS = ".pdf,.doc,.docx,.ppt,.pptx,.mp4,.webm,.mov,.avi";

/** Choose an existing course resource or upload one without leaving the curriculum draft. */
export function CourseResourceDialog({
  open,
  onOpenChange,
  organizationId,
  courseId,
  selectedMaterialIds,
  onSelectMaterial
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const inputRef = useRef(null);
  const controllerRef = useRef(null);
  const materials = useCourseMaterials({
    organizationId,
    courseId,
    status: "active",
    page,
    limit: 20,
    enabled: open && Boolean(organizationId && courseId)
  });
  const upload = useUploadCourseMaterial(organizationId, courseId);
  const items = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (materials.data?.items ?? []).filter((item) =>
      item.title.toLowerCase().includes(term)
    );
  }, [materials.data?.items, search]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  function close() {
    if (upload.isPending) return;
    setFile(null);
    setError("");
    setProgress(null);
    onOpenChange(false);
  }

  function select(materialId) {
    onSelectMaterial(materialId);
    close();
  }

  async function uploadAndSelect() {
    if (!file || upload.isPending) return;
    setError("");
    setProgress(null);
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const material = await upload.mutateAsync({
        organizationId,
        courseId,
        file,
        metadata: { title: file.name.trim().slice(0, 200), description: "" },
        signal: controller.signal,
        onProgress: (result) => setProgress(result.percent ?? null)
      });
      onSelectMaterial(material.id);
      setFile(null);
      onOpenChange(false);
    } catch (failure) {
      if (failure?.name !== "AbortError")
        setError(failure?.message || "The resource could not be uploaded.");
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  return (
    <ResponsivePanel
      open={open}
      onOpenChange={(nextOpen) => (nextOpen ? onOpenChange(true) : close())}
      title="Add a learning resource"
      description="Select an authorized resource or upload a new file. Your curriculum edits stay in place."
      size="lg"
      busy={upload.isPending}
    >
      <div className="mt-5 space-y-5">
        <Card className="space-y-3 p-4">
          <div className="flex items-start gap-3">
            <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
              <Upload size={17} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">Upload a new resource</h3>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                PDF, document, presentation or video. File validation and secure
                upload use the existing course resource workflow.
              </p>
            </div>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            className="sr-only"
            disabled={upload.isPending}
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null;
              setFile(next);
              setError("");
              setProgress(null);
              event.target.value = "";
            }}
          />
          {file ? (
            <div className="border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-muted-foreground text-xs">
                  {(file.size / (1024 * 1024)).toFixed(1)} MB
                </p>
              </div>
              {upload.isPending ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => controllerRef.current?.abort()}
                >
                  <X size={14} aria-hidden="true" />
                  Cancel upload
                </Button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFile(null)}
                  >
                    Remove file
                  </Button>
                  <Button type="button" size="sm" onClick={uploadAndSelect}>
                    Upload and attach
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={upload.isPending}
              onClick={() => inputRef.current?.click()}
            >
              <FilePlus2 size={15} aria-hidden="true" />
              Choose file
            </Button>
          )}
          {upload.isPending && (
            <div className="space-y-1.5" role="status" aria-live="polite">
              <div className="flex justify-between text-xs">
                <span>Uploading resource</span>
                <span>
                  {progress == null
                    ? "Preparing secure upload…"
                    : `${progress}%`}
                </span>
              </div>
              {progress != null && (
                <div
                  className="bg-muted h-1.5 overflow-hidden rounded-full"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                  aria-label="Resource upload progress"
                >
                  <div
                    className="bg-primary h-full rounded-full transition-[width] motion-reduce:transition-none"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
        </Card>

        <section className="space-y-3" aria-label="Existing course resources">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Existing resources</h3>
              <p className="text-muted-foreground mt-1 text-xs">
                Choose a resource already uploaded to this course.
              </p>
            </div>
            <label className="relative w-full sm:w-64">
              <Search
                size={14}
                aria-hidden="true"
                className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search existing course resources"
                placeholder="Search resources"
                className="border-input bg-background focus-visible:ring-ring min-h-10 w-full rounded-lg border pr-3 pl-9 text-sm outline-none focus-visible:ring-2"
              />
            </label>
          </div>
          {materials.isLoading ? (
            <p
              role="status"
              className="text-muted-foreground py-5 text-center text-sm"
            >
              Loading course resources…
            </p>
          ) : materials.isError ? (
            <div className="space-y-2 rounded-lg border p-4">
              <p role="alert" className="text-destructive text-sm">
                {materials.error?.message || "Unable to load course resources."}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => materials.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : items.length ? (
            <ul className="divide-border divide-y rounded-xl border">
              {items.map((material) => {
                const attached = selectedMaterialIds.has(material.id);
                return (
                  <li
                    key={material.id}
                    className="flex min-w-0 items-center justify-between gap-3 px-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {material.title}
                      </p>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        {material.materialType} ·{" "}
                        {material.file?.originalName || "File name unavailable"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={attached || upload.isPending}
                      onClick={() => select(material.id)}
                    >
                      {attached ? "Attached" : "Attach"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="border-border rounded-xl border border-dashed px-4 py-7 text-center">
              <p className="text-sm font-medium">
                {search ? "No matching resources" : "No active resources yet"}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                Upload a resource above to attach it to this lesson.
              </p>
            </div>
          )}
          {materials.data?.pagination &&
            materials.data.pagination.totalPages > 1 && (
              <Pagination
                page={page}
                {...materials.data.pagination}
                onChange={setPage}
                busy={materials.isFetching}
              />
            )}
        </section>
        <div className="border-border border-t pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={upload.isPending}
            onClick={close}
          >
            Close
          </Button>
        </div>
      </div>
    </ResponsivePanel>
  );
}
