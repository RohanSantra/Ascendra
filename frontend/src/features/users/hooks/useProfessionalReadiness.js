import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth.store.js";
import { listProfessionalDocuments } from "@/features/users/api/professionalDocuments.api.js";

export function useProfessionalReadiness() {
  const userId = useAuthStore((state) => state.user?.id || state.user?._id);
  const query = useQuery({
    queryKey: ["professional-documents", userId],
    enabled: Boolean(userId),
    queryFn: listProfessionalDocuments
  });
  return {
    ...query,
    ready:
      query.isSuccess &&
      ["resume", "certificate"].every((type) =>
        query.data.some((document) => document.type === type)
      )
  };
}
