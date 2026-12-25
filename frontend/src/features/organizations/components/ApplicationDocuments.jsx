import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button.jsx";
import { DirectUploadField } from "@/components/shared/DirectUploadField.jsx";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";
import {
  listOrganizationApplicationDocuments,
  organizationApplicationDocumentKeys
} from "@/features/organizations/api/organizationApplicationDocuments.api.js";
import { useDeleteOrganizationApplicationDocument } from "@/features/organizations/hooks/useOrganizationApplications.js";
import { confirmAction } from "@/lib/ui/confirmationQueue.js";

export function ApplicationDocuments({ organizationId, status = "pending" }) {
  const client = useQueryClient();
  const key = organizationApplicationDocumentKeys.list(organizationId);
  const deleteDocument = useDeleteOrganizationApplicationDocument();
  const query = useQuery({
    queryKey: key,
    enabled: Boolean(organizationId),
    queryFn: () => listOrganizationApplicationDocuments(organizationId)
  });
  const base = `/organizations/applications/${organizationId}/documents/upload`;
  const canUpload = status === "pending";
  return (
    <section className="border-border space-y-4 border-t pt-5">
      <div>
        <h2 className="text-sm font-semibold">Supporting documents</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          {canUpload
            ? "Add optional registration records, accreditation, authorization letters, or other supporting evidence while the application is pending review."
            : "Submitted documents are read-only after the application has been reviewed."}
        </p>
      </div>
      {canUpload ? (
        <DirectUploadField
          label="Upload organization documents"
          createTask={(file) =>
            createDirectUploadTask({
              file,
              metadata: { title: file.name.slice(0, 120) },
              initiatePath: `${base}/initiate`,
              confirmPath: `${base}/confirm`
            })
          }
          onComplete={() => client.invalidateQueries({ queryKey: key })}
          clearCompletedOnSuccess
        />
      ) : null}
      {query.isError && (
        <p role="alert" className="text-destructive text-sm">
          {query.error.message}
        </p>
      )}
      <ul className="space-y-2">
        {query.data?.map((document) => (
          <li
            key={document.id}
            className="flex flex-wrap justify-between gap-2 text-sm"
          >
            <span className="min-w-0 break-words">{document.title}</span>
            <div className="flex items-center gap-3">
              <Link
                className="text-primary hover:underline"
                to={`/workspace/documents/${document.id}?applicationId=${organizationId}`}
              >
                View document
              </Link>
              {canUpload ? (
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deleteDocument.isPending}
                  onClick={async () => {
                    const confirmed = await confirmAction(
                      `“${document.title}” will be removed from this pending application.`,
                      {
                        title: "Remove this application document?",
                        confirmLabel: "Remove document",
                        destructive: true
                      }
                    );

                    if (!confirmed) return;

                    try {
                      const result = await deleteDocument.mutateAsync({
                        organizationId,
                        documentId: document.id
                      });
                      if (result?.cleanupPending) {
                        toast.error(
                          "The document was removed, but stored-file cleanup is pending."
                        );
                      } else {
                        toast.success("Application document removed.");
                      }
                    } catch (error) {
                      toast.error(
                        error?.message || "Unable to remove the document."
                      );
                    }
                  }}
                >
                  Remove
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
