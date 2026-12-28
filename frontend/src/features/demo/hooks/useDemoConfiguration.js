import { useQuery } from "@tanstack/react-query";
import { getDemoConfiguration } from "@/features/demo/api/demo.api.js";

export function useDemoConfiguration() {
  return useQuery({
    queryKey: ["demo", "configuration"],
    queryFn: getDemoConfiguration,
    staleTime: 30_000,
    retry: 1
  });
}
