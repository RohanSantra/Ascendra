import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { FileDetails } from "../components/FileDetails.jsx";
import {
  isVideoFile,
  usePrivateFileAccess
} from "../hooks/usePrivateFileAccess.js";

function DocumentPreview({ file }) {
  const [zoom, setZoom] = useState(100);
  const title = file.title || file.originalName || "Document";
  if (file.mimeType?.startsWith("image/"))
    return (
      <section className="space-y-3" aria-label="Document preview">
        <label className="text-muted-foreground flex items-center gap-2 text-sm">
          Image zoom
          <select
            aria-label="Image zoom"
            className="border-input bg-background text-foreground rounded-lg border p-2"
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          >
            {[100, 150, 200].map((value) => (
              <option key={value} value={value}>
                {value === 100 ? "Fit to screen" : `${value}%`}
              </option>
            ))}
          </select>
        </label>
        <div className="bg-muted/20 max-h-[78dvh] overflow-auto rounded-xl p-3">
          <img
            src={file.url}
            alt={title}
            style={{ width: `${zoom}%`, maxWidth: "none" }}
            className="mx-auto h-auto object-contain"
          />
        </div>
      </section>
    );
  if (file.mimeType === "application/pdf" || file.materialType === "pdf")
    return (
      <iframe
        title={title}
        src={file.url}
        referrerPolicy="no-referrer"
        className="border-border bg-card h-[75dvh] min-h-80 w-full rounded-xl border sm:h-[80dvh]"
      />
    );
  return (
    <Card className="py-14 text-center">
      <h2 className="font-semibold">
        Open this document in a compatible viewer
      </h2>
      <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">
        This format cannot be previewed here. Use Open document to read it in
        your browser or download it.
      </p>
    </Card>
  );
}

/** Content-first document viewing. Old video links continue to resolve to the dedicated player. */
export function DocumentViewerPage() {
  const { documentId } = useParams();
  const { query, params, invalidContext, needsOrganization } =
    usePrivateFileAccess(documentId);
  const file = query.data;
  if (file && isVideoFile(file))
    return (
      <Navigate
        replace
        to={`/workspace/videos/${documentId}?${params.toString()}`}
      />
    );
  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Document viewer"
        title={file?.title || file?.originalName || "Document"}
        description="Preview a private document shared with your current workspace."
        actions={
          file ? (
            <div className="flex max-w-full flex-wrap gap-2">
              <FileDetails file={file} />
              <Button
                variant="outline"
                size="sm"
                disabled={query.isFetching}
                onClick={() => query.refetch()}
              >
                {query.isFetching ? "Refreshing..." : "Refresh access"}
              </Button>
              <Button size="sm" asChild>
                <a href={file.url} target="_blank" rel="noopener noreferrer">
                  Open document
                </a>
              </Button>
            </div>
          ) : null
        }
      />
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
          label="Loading document preview"
          variant="documentViewer"
        >
          {file && <DocumentPreview key={documentId} file={file} />}
        </QueryState>
      )}
    </div>
  );
}
