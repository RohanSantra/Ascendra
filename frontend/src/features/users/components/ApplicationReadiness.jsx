import { Link, useLocation } from "react-router";
import { useProfessionalReadiness } from "@/features/users/hooks/useProfessionalReadiness.js";
import { Button } from "@/components/ui/Button.jsx";

export function ApplicationReadiness() {
  const location = useLocation();
  const query = useProfessionalReadiness();
  return (
    <section className="border-border bg-muted/30 space-y-2 rounded-lg border p-4">
      <h3 className="text-sm font-semibold">Required application documents</h3>
      <p className="text-muted-foreground text-sm">
        Upload a resume and at least one qualification certificate before
        joining as a trainer or trainee. Identity and other supporting documents
        are optional.
      </p>
      <p className="text-sm" role="status">
        {query.isPending
          ? "Checking uploaded documents…"
          : query.isError
            ? "The document check could not be completed."
            : query.ready
              ? "Required documents are ready."
              : "Complete your professional profile documents to continue."}
      </p>
      {query.isError && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => query.refetch()}
        >
          Check again
        </Button>
      )}
      <Link
        to="/workspace/professional-profile"
        state={{
          returnTo: {
            pathname: location.pathname,
            search: location.search,
            hash: location.hash
          }
        }}
        className="text-primary inline-block text-sm font-medium hover:underline"
      >
        {query.ready
          ? "Review professional documents"
          : "Upload required documents"}
      </Link>
    </section>
  );
}
