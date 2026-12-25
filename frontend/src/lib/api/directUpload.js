import { apiClient } from "@/lib/api/apiClient.js";
import { uploadFileToCloudinary } from "@/features/courseMaterials/utils/cloudinaryUpload.js";

/** Retain the verified provider response so a failed confirmation can retry without sending the file again. */
export function createDirectUploadTask({
  file,
  metadata = {},
  initiatePath,
  confirmPath,
  includeResourceType = true,
  includeIntentId = false,
  organizationId
}) {
  let intent, asset;
  const body = {
    ...metadata,
    originalName: file.name,
    mimeType: file.type,
    size: file.size
  };
  return {
    async run({ signal, onProgress = () => {} } = {}) {
      if (!intent)
        intent = (
          await apiClient.post(initiatePath, body, { signal, organizationId })
        ).data.data;
      if (!asset) {
        try {
          asset = await uploadFileToCloudinary({
            file,
            upload: intent,
            signal,
            onProgress
          });
        } catch (error) {
          // An interrupted transfer may have reached storage without returning its result.
          // A fresh public ID lets a user retry without overwriting a possibly completed asset.
          intent = null;
          throw error;
        }
      }
      onProgress({ percent: 100, phase: "confirming" });
      return (
        await apiClient.post(
          confirmPath,
          {
            ...body,
            ...(includeIntentId && intent.intentId
              ? { intentId: intent.intentId }
              : {}),
            publicId: asset.public_id,
            ...(includeResourceType
              ? { resourceType: asset.resource_type }
              : {})
          },
          { signal, organizationId }
        )
      ).data.data;
    }
  };
}
