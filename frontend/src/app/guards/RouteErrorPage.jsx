import { Link } from "react-router";
import { PageErrorFallback } from "@/components/shared/PageErrorFallback.jsx";
import { Button } from "@/components/ui/Button.jsx";

export function RouteErrorPage() {
  return (
    <PageErrorFallback>
      <Button asChild variant="outline">
        <Link to="/workspace">Return to workspace</Link>
      </Button>
    </PageErrorFallback>
  );
}
