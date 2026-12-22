import { ErrorNotice } from "@/components/shared/ErrorNotice.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { RefreshCw } from "@/components/ui/icons.jsx";

export function PageErrorFallback({ children }) {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-3xl items-center px-4 py-10 sm:px-6">
      <ErrorNotice
        variant="page"
        className="w-full shadow-sm sm:p-8"
        title="This page could not be loaded"
        message="Try reloading the page. If the problem continues, contact support."
        actions={
          <>
            <Button onClick={() => window.location.reload()}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Reload page
            </Button>
            {children}
          </>
        }
      />
    </main>
  );
}
