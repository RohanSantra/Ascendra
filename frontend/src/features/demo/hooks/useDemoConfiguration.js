import { useQuery } from "@tanstack/react-query";
import {
  demoQueryKeys,
  getDemoConfiguration
} from "@/features/demo/api/demo.api.js";

export function useDemoConfiguration() {
  return useQuery({
    queryKey: demoQueryKeys.configuration,
    queryFn: getDemoConfiguration,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: 1
  });
}
