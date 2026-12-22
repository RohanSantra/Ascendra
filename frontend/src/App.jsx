import { AppProviders } from "@/app/providers/AppProviders.jsx";
import { AppRouter } from "@/app/router/AppRouter.jsx";

/**
 * Composes application-wide providers and the route tree.
 */
export default function App() {
  return (
    <AppProviders>
      <AppRouter />
    </AppProviders>
  );
}
