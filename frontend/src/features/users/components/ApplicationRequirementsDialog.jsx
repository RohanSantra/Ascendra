import { Link, useLocation } from "react-router";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { Button } from "@/components/ui/Button.jsx";

export function ApplicationRequirementsDialog({ open, onOpenChange, query }) {
  const location = useLocation();
  const checking = query.isPending || query.isFetching;
  return (
    <ResponsivePanel
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={
        query.ready && !checking
          ? "Your documents are ready"
          : "Complete your profile before applying"
      }
      description="Trainers and trainees need a resume and at least one qualification certificate in their professional profile before applying to an organization."
    >
      <div className="space-y-5">
        {checking ? (
          <p role="status" className="text-muted-foreground text-sm">
            Checking your uploaded documents. No application has been submitted.
          </p>
        ) : query.isError ? (
          <div className="space-y-3">
            <p role="alert" className="text-destructive text-sm">
              We couldn't check your documents. Try again before applying.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => query.refetch()}
            >
              Check documents again
            </Button>
          </div>
        ) : (
          <ul className="divide-border divide-y rounded-lg border px-4">
            {[
              ["resume", "Resume"],
              ["certificate", "Qualification certificate"]
            ].map(([type, label]) => {
              const uploaded = query.data?.some(
                (document) => document.type === type
              );
              return (
                <li
                  key={type}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <span className="font-medium">{label}</span>
                  <span
                    className={
                      uploaded ? "text-primary" : "text-muted-foreground"
                    }
                  >
                    {uploaded ? "Uploaded" : "Upload required"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-muted-foreground text-sm">
          {query.ready && !checking
            ? "Your required documents are available. Return to the application and select Request to join to submit it."
            : "Open your professional profile to upload the missing documents, then return here to apply. Identity documents and additional experience details are optional."}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link
              to="/workspace/professional-profile"
              state={{
                returnTo: {
                  pathname: location.pathname,
                  search: location.search,
                  hash: location.hash
                }
              }}
            >
              {query.ready
                ? "Review professional profile"
                : "Complete professional profile"}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Back to application
          </Button>
        </div>
      </div>
    </ResponsivePanel>
  );
}
