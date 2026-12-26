import { DirectUploadField } from "@/components/shared/DirectUploadField.jsx";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button.jsx";
import { confirmAction } from "@/lib/ui/confirmationQueue.js";
import {
  getEvidenceAttachmentAccess,
  createEvidenceAttachmentUploadTask,
  removeEvidenceAttachment
} from "../api/evidence.api.js";
import { evidenceKeys } from "../hooks/useEvidence.js";

export function EvidenceAttachment({
  organizationId,
  evidenceId,
  file,
  editable = false,
  compact = false
}) {
  const client = useQueryClient();
  const [access, setAccess] = useState(null);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!access) return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(access.expiresAt) - Date.now())
    );
    return () => clearTimeout(timer);
  }, [access]);
  const download = useMutation({
    mutationFn: () =>
      getEvidenceAttachmentAccess({ organizationId, evidenceId }),
    onSuccess: (data) => {
      setAccess(data);
      setExpired(false);
    }
  });
  const remove = useMutation({
    mutationFn: () => removeEvidenceAttachment({ organizationId, evidenceId }),
    onSuccess: () => {
      setAccess(null);
      client.invalidateQueries({
        queryKey: evidenceKeys.organization(organizationId)
      });
    }
  });
  async function confirmRemove() {
    if (
      await confirmAction("Remove this supporting document from the draft?", {
        title: "Remove attachment?",
        confirmLabel: "Remove attachment",
        destructive: true
      })
    ) {
      remove.mutate();
    }
  }
  return (
    <section
      className={
        compact
          ? "min-w-0 space-y-2"
          : "border-border mt-4 space-y-3 rounded-lg border p-3"
      }
      aria-label="Supporting document"
    >
      {!compact && (
        <h4 className="text-sm font-semibold">Supporting document</h4>
      )}
      {file ? (
        <>
          <p
            className={compact ? "text-xs" : "text-sm"}
            title={file.originalName}
          >
            <span className="block truncate">{file.originalName}</span>
            <span className="text-muted-foreground">
              {(file.size / 1024).toFixed(1)} KB
            </span>
          </p>
          {file.available ? (
            <>
              <Button
                type="button"
                variant="outline"
                size={compact ? "sm" : "md"}
                disabled={download.isPending}
                onClick={() => download.mutate()}
              >
                {download.isPending ? "Preparing link..." : "Get document link"}
              </Button>
              {access && !expired && (
                <p>
                  <a
                    className="text-primary underline"
                    href={access.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Download supporting document
                  </a>
                  <span className="text-muted-foreground ml-2 text-xs">
                    Link expires in five minutes.
                  </span>
                </p>
              )}
              {expired && (
                <p role="status">Link expired. Request a new document link.</p>
              )}
              {download.isError && (
                <p role="alert" className="text-destructive text-sm">
                  {download.error.message}
                </p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground text-sm">
              This older attachment is unavailable for secure download.
            </p>
          )}
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="danger"
                size={compact ? "sm" : "md"}
                disabled={remove.isPending}
                onClick={confirmRemove}
              >
                {remove.isPending ? "Removing..." : "Remove attachment"}
              </Button>
              {remove.isError && (
                <p role="alert" className="text-destructive text-sm">
                  {remove.error.message}
                </p>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            {editable
              ? "Optional PDF, PNG or JPEG, up to 10 MB. Attachments are locked after review."
              : "No document attached."}
          </p>
          {editable && (
            <DirectUploadField
              label="Upload attachment"
              multiple={false}
              accept=".pdf,.png,.jpg,.jpeg"
              maxBytes={10 * 1024 * 1024}
              createTask={(uploadFile) =>
                createEvidenceAttachmentUploadTask({
                  organizationId,
                  evidenceId,
                  file: uploadFile
                })
              }
              onComplete={() =>
                client.invalidateQueries({
                  queryKey: evidenceKeys.organization(organizationId)
                })
              }
            />
          )}
        </>
      )}
    </section>
  );
}
