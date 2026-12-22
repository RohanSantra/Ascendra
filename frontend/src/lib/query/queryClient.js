import { QueryClient } from "@tanstack/react-query";

/** Retries interrupted reads while rejecting permanent request errors immediately. */
export function shouldRetryQuery(failureCount, error) {
  const code = error?.cause?.code ?? error?.code;
  if (code === "ERR_CANCELED" || error?.name === "AbortError") return false;

  const status = error?.status ?? error?.response?.status;
  if (status >= 400 && status < 500 && ![408, 429].includes(status))
    return false;

  const networkFailure =
    status === 0 || ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"].includes(code);
  return failureCount < (networkFailure ? 2 : 1);
}

/**
 * Shared query cache defaults.
 *
 * Feature hooks should override staleTime and retry only when their data
 * freshness or failure semantics require it.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: shouldRetryQuery
    },
    mutations: {
      retry: 0
    }
  }
});
