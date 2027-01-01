import { lazy, Suspense, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  Image as ImageIcon
} from "@/components/ui/icons.jsx";
import { FileDetails } from "../components/FileDetails.jsx";
import {
  isVideoFile,
  usePrivateFileAccess
} from "../hooks/usePrivateFileAccess.js";

const PdfDocumentReader = lazy(
  () => import("../components/PdfDocumentReader.jsx")
);

function ImageReader({ file, onRefreshAccess, refreshing }) {
  const [zoom, setZoom] = useState(1);
  const [imageState, setImageState] = useState("loading");
  const title = file.title || file.originalName || "Document image";

  return (
    <section
      className="border-border bg-card flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border"
      aria-label="Image reader"
    >
      <div className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-4">
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <ImageIcon className="size-4" aria-hidden="true" />
          Image preview
        </p>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            aria-label="Zoom out"
            disabled={zoom <= 0.5}
            onClick={() => setZoom((value) => Math.max(0.5, value - 0.25))}
          >
            −
          </Button>
          <span className="text-muted-foreground min-w-12 text-center text-xs tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            size="sm"
            variant="outline"
            aria-label="Zoom in"
            disabled={zoom >= 3}
            onClick={() => setZoom((value) => Math.min(3, value + 0.25))}
          >
            +
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setZoom(1)}
            disabled={zoom === 1}
          >
            Fit image
          </Button>
        </div>
      </div>
      <div className="bg-muted/20 relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-3 sm:p-6">
        {imageState === "loading" && (
          <p className="text-muted-foreground absolute text-sm" role="status">
            Loading image…
          </p>
        )}
        {imageState === "error" ? (
          <div className="max-w-sm text-center" role="alert">
            <p className="font-medium">This image could not be displayed.</p>
            <p className="text-muted-foreground mt-1 text-sm">
              Refresh private access and try again.
            </p>
            <Button
              className="mt-4"
              size="sm"
              variant="outline"
              loading={refreshing}
              onClick={onRefreshAccess}
            >
              Refresh access
            </Button>
          </div>
        ) : (
          <img
            key={file.url}
            src={file.url}
            alt={title}
            onLoad={() => setImageState("loaded")}
            onError={() => setImageState("error")}
            className="h-auto shrink-0 object-contain"
            style={{
              width: `${zoom * 100}%`,
              maxWidth: zoom === 1 ? "100%" : "none",
              maxHeight: zoom === 1 ? "100%" : "none"
            }}
          />
        )}
      </div>
    </section>
  );
}

function UnsupportedDocument({ file }) {
  const format =
    file.mimeType || file.originalName?.split(".").pop()?.toUpperCase();

  return (
    <Card className="flex min-h-64 flex-col items-center justify-center px-5 py-12 text-center">
      <span className="bg-muted text-muted-foreground mb-4 grid size-12 place-items-center rounded-xl">
        <FileText className="size-6" aria-hidden="true" />
      </span>
      <h2 className="text-base font-semibold">In-app preview is unavailable</h2>
      <p className="text-muted-foreground mt-2 max-w-lg text-sm leading-6">
        Ascendra does not preview {format || "this file format"} in the reader.
        Open the authorized original to let your browser handle the file, or
        download it if your browser offers that option.
      </p>
    </Card>
  );
}

function DocumentContent({ file, accessVersion, onRefreshAccess, refreshing }) {
  if (file.mimeType?.startsWith("image/"))
    return (
      <ImageReader
        key={accessVersion}
        file={file}
        onRefreshAccess={onRefreshAccess}
        refreshing={refreshing}
      />
    );

  if (file.mimeType === "application/pdf" || file.materialType === "pdf")
    return (
      <Suspense
        fallback={
          <div className="bg-card border-border grid min-h-0 flex-1 place-items-center rounded-xl border">
            <p className="text-muted-foreground text-sm" role="status">
              Preparing PDF reader…
            </p>
          </div>
        }
      >
        <PdfDocumentReader
          file={file}
          accessVersion={accessVersion}
          onRefreshAccess={onRefreshAccess}
          refreshing={refreshing}
        />
      </Suspense>
    );

  return <UnsupportedDocument file={file} />;
}

/** Secure, content-first document reading with backward-compatible video redirects. */
export function DocumentViewerPage() {
  const { documentId } = useParams();
  const { query, back, params, invalidContext, needsOrganization } =
    usePrivateFileAccess(documentId);
  const [readerRevision, setReaderRevision] = useState(0);
  const file = query.data;

  if (file && isVideoFile(file))
    return (
      <Navigate
        replace
        to={`/workspace/videos/${documentId}?${params.toString()}`}
      />
    );

  async function refreshAccess() {
    const result = await query.refetch();
    if (!result.error) setReaderRevision((revision) => revision + 1);
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-screen-2xl min-w-0 flex-1 flex-col gap-4 overflow-hidden">
      <header className="border-border flex min-w-0 flex-col gap-3 border-b pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Button asChild size="sm" variant="ghost" className="-ml-2 shrink-0">
            <Link to={back} aria-label="Back to document source">
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Back</span>
            </Link>
          </Button>
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Document reader
            </p>
            <h1 className="text-foreground mt-0.5 text-base leading-6 font-semibold break-words sm:text-lg">
              {file?.title || file?.originalName || "Document"}
            </h1>
          </div>
        </div>

        {file ? (
          <div className="flex max-w-full flex-wrap items-center gap-2 sm:justify-end">
            <FileDetails file={file} />
            <Button
              size="sm"
              variant="outline"
              disabled={query.isFetching}
              loading={query.isFetching}
              onClick={refreshAccess}
            >
              {query.isFetching ? "Refreshing…" : "Refresh access"}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={file.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
                <span>Open original</span>
              </a>
            </Button>
          </div>
        ) : null}
      </header>

      {invalidContext ? (
        <Card>
          <p role="alert">
            This document link is invalid. Open the file again from its records.
          </p>
        </Card>
      ) : needsOrganization ? (
        <Card>
          <p>Select the organisation that owns this file to view it.</p>
        </Card>
      ) : (
        <QueryState
          query={query}
          label="Loading document"
          variant="documentViewer"
        >
          {file ? (
            <DocumentContent
              key={`${documentId}:${file.url}`}
              file={file}
              accessVersion={query.dataUpdatedAt + readerRevision}
              onRefreshAccess={refreshAccess}
              refreshing={query.isFetching}
            />
          ) : null}
        </QueryState>
      )}
    </div>
  );
}
