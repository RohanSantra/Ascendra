import { QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "react-error-boundary";
import { queryClient } from "@/lib/query/queryClient.js";
import { ConfirmationHost } from "@/components/shared/ConfirmationHost.jsx";
import { PageErrorFallback } from "@/components/shared/PageErrorFallback.jsx";
import { AppToaster } from "./AppToaster.jsx";
import { AuthSessionProvider } from "./AuthSessionProvider.jsx";
import { ThemeSync } from "./ThemeSync.jsx";
import { OrganizationContextProvider } from "./OrganizationContextProvider.jsx";

/**
 * Composes providers whose state is shared across route boundaries.
 */
export function AppProviders({ children }) {
  return (
    <ErrorBoundary fallback={<PageErrorFallback />}>
      <QueryClientProvider client={queryClient}>
        <ThemeSync />
        <AuthSessionProvider>
          <OrganizationContextProvider>{children}</OrganizationContextProvider>
        </AuthSessionProvider>
        <ConfirmationHost />
        <AppToaster />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
