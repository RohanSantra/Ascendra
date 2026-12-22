import { useQuery } from "@tanstack/react-query";
import { getLearningHome } from "../api/learningHome.api.js";
import { useAuthStore } from "@/stores/auth.store.js";

export function useLearningHome({ organizationId, page = 1, view = "all" }) {
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  return useQuery({
    queryKey: ["learning-home", organizationId, viewer, { page, view }],
    queryFn: ({ signal }) =>
      getLearningHome({ organizationId, page, view, signal }),
    enabled: Boolean(organizationId && viewer)
  });
}
