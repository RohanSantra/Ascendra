import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { DirectUploadField } from "@/components/shared/DirectUploadField.jsx";
import { createDirectUploadTask } from "@/lib/api/directUpload.js";
import { listOrganizationApplicationDocuments } from "@/features/organizations/api/organizationApplicationDocuments.api.js";

export function ApplicationDocuments({ organizationId }) {
  const client = useQueryClient();
  const key = ["organization-application-documents", organizationId];
  const query = useQuery({
    queryKey: key,
    enabled: Boolean(organizationId),
    queryFn: () => listOrganizationApplicationDocuments(organizationId)
  });
  const base = `/organizations/applications/${organizationId}/documents/upload`;
  return (
    <section className="border-border space-y-4 border-t pt-5">
      <div>
        <h2 className="text-sm font-semibold">Optional supporting documents</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Add registration records, accreditation, authorization letters, or
          other supporting evidence for the platform administrator. Documents
          are optional and can be attached while the application awaits review.
        </p>
      </div>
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
      />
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
            <Link
              className="text-primary hover:underline"
              to={`/workspace/documents/${document.id}?applicationId=${organizationId}`}
            >
              View document
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
