import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  archiveCourseMaterial,
  confirmCourseMaterialUpload,
  getCourseMaterial,
  getCourseMaterialAccess,
  getCourseMaterials,
  initiateCourseMaterialUpload,
  updateCourseMaterial
} from "@/features/courseMaterials/api/courseMaterials.api.js";
import { uploadFileToCloudinary } from "@/features/courseMaterials/utils/cloudinaryUpload.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { courseMaterialUploadMetadataSchema } from "@/features/courseMaterials/schemas/courseMaterial.schema.js";

/**
 * Centralized query keys isolate material data by organization, course,
 * status and pagination options.
 */
export const courseMaterialQueryKeys = {
  all: ["course-materials"],

  lists: () => [...courseMaterialQueryKeys.all, "list"],

  courseLists: (organizationId, courseId) => [
    ...courseMaterialQueryKeys.lists(),
    organizationId,
    courseId
  ],

  list: ({
    organizationId,
    courseId,
    status = "active",
    page = 1,
    limit = 20,
    sortBy = "displayOrder",
    sortOrder = "asc",
    viewerId = null,
    viewerRole = null
  }) => [
    ...courseMaterialQueryKeys.courseLists(organizationId, courseId),
    viewerId,
    viewerRole,
    status,
    page,
    limit,
    sortBy,
    sortOrder
  ],

  details: () => [...courseMaterialQueryKeys.all, "detail"],

  courseMaterialDetails: (organizationId, courseId) => [
    ...courseMaterialQueryKeys.details(),
    organizationId,
    courseId
  ],

  detail: ({
    organizationId,
    courseId,
    materialId,
    viewerId = null,
    viewerRole = null
  }) => [
    ...courseMaterialQueryKeys.courseMaterialDetails(organizationId, courseId),
    viewerId,
    viewerRole,
    materialId
  ]
};

/**
 * Supports both the positional signature used by the current page and
 * the object-based signature used by newer feature callers.
 */
function resolveListOptions(
  organizationOrOptions,
  courseIdArg,
  statusArg = "active",
  optionsArg = {}
) {
  if (organizationOrOptions && typeof organizationOrOptions === "object") {
    return {
      ...organizationOrOptions,
      status: organizationOrOptions.status ?? "active",
      page: organizationOrOptions.page ?? 1,
      limit: organizationOrOptions.limit ?? 20,
      sortBy: organizationOrOptions.sortBy ?? "displayOrder",
      sortOrder: organizationOrOptions.sortOrder ?? "asc",
      enabled: organizationOrOptions.enabled ?? true
    };
  }

  return {
    organizationId: organizationOrOptions,
    courseId: courseIdArg,
    status: statusArg,
    page: 1,
    limit: 20,
    sortBy: "displayOrder",
    sortOrder: "asc",
    enabled: optionsArg.enabled ?? true
  };
}

/** Retrieves paginated materials for the selected course. */
export function useCourseMaterials(
  organizationOrOptions,
  courseIdArg,
  statusArg = "active",
  optionsArg = {}
) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();
  const options = resolveListOptions(
    organizationOrOptions,
    courseIdArg,
    statusArg,
    optionsArg
  );
  options.viewerId = viewerId;
  options.viewerRole = viewerRole;

  return useQuery({
    queryKey: courseMaterialQueryKeys.list(options),
    queryFn: () => getCourseMaterials(options),
    enabled: Boolean(
      options.enabled && options.organizationId && options.courseId
    )
  });
}

/** Retrieves material metadata without requesting a temporary storage URL. */
export function useCourseMaterial({
  organizationId,
  courseId,
  materialId,
  enabled = true
}) {
  const viewerId = useAuthStore(
    (state) => state.user?.id ?? state.user?._id ?? state.user?.userId ?? null
  );
  const { role: viewerRole } = useCurrentOrganizationMembership();
  return useQuery({
    queryKey: courseMaterialQueryKeys.detail({
      organizationId,
      courseId,
      materialId,
      viewerId,
      viewerRole
    }),
    queryFn: () =>
      getCourseMaterial({
        organizationId,
        courseId,
        materialId
      }),
    enabled: Boolean(enabled && organizationId && courseId && materialId)
  });
}

/**
 * Executes the complete signed upload lifecycle:
 * 1. Request a short-lived backend upload intent.
 * 2. Transfer file bytes directly to Cloudinary.
 * 3. Submit the completed asset metadata for backend verification.
 *
 * The intent is requested immediately before the transfer, not when the
 * file is initially added to the page's upload queue.
 */
export function useUploadCourseMaterial(
  defaultOrganizationId,
  defaultCourseId
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["course-materials", "upload"],

    mutationFn: async ({
      organizationId = defaultOrganizationId,
      courseId = defaultCourseId,
      file,
      metadata = {},
      signal,
      onProgress,
      onRetry
    }) => {
      if (!organizationId || !courseId) {
        throw new Error("Select an organization and course before uploading.");
      }

      if (!file) {
        throw new Error("Choose a file to upload.");
      }

      const uploadMetadata = courseMaterialUploadMetadataSchema.parse({
        title: metadata.title?.trim() || file.name.trim().slice(0, 200),
        description: metadata.description?.trim() || ""
      });

      if (signal?.aborted) {
        throw new DOMException("Upload cancelled.", "AbortError");
      }

      // The backend's upload intent expires after 15 minutes.
      const intent = await initiateCourseMaterialUpload({
        organizationId,
        courseId,
        file
      });

      if (
        !intent?.upload ||
        !intent?.file?.materialType ||
        intent.file.originalName !== file.name.trim() ||
        intent.file.mimeType !== file.type ||
        intent.file.size !== file.size
      ) {
        throw new Error("The server returned an invalid upload authorization.");
      }

      if (
        metadata.materialType &&
        metadata.materialType !== intent.file.materialType
      ) {
        throw new Error(
          "The backend derives the material type from the uploaded file format."
        );
      }

      if (signal?.aborted) {
        throw new DOMException("Upload cancelled.", "AbortError");
      }

      // File bytes bypass Express and travel directly to Cloudinary.
      const cloudinaryResult = await uploadFileToCloudinary({
        file,
        upload: intent.upload,
        signal,
        onProgress,
        onRetry
      });

      if (!cloudinaryResult?.public_id || !cloudinaryResult?.resource_type) {
        const resultError = new Error(
          "Cloudinary returned an incomplete upload result. The storage outcome cannot be safely retried automatically."
        );

        resultError.code = "CLOUDINARY_UPLOAD_RESULT_INVALID";
        resultError.uploadCompleted = true;

        throw resultError;
      }

      /*
       * Do not abort here merely because the signal was cancelled after
       * Cloudinary completed. The asset already exists, so confirmation
       * must still be attempted to avoid leaving it unregistered.
       */
      const confirmationPayload = {
        publicId: cloudinaryResult.public_id,
        resourceType: cloudinaryResult.resource_type,
        originalName: file.name,
        mimeType: file.type,
        size: file.size,
        title: uploadMetadata.title,
        description: uploadMetadata.description,
        materialType: intent.file.materialType,
        displayOrder: Number.isInteger(Number(metadata.displayOrder))
          ? Math.max(0, Number(metadata.displayOrder))
          : 0
      };

      try {
        return await confirmCourseMaterialUpload({
          organizationId,
          courseId,
          payload: confirmationPayload
        });
      } catch (error) {
        /*
         * Cloudinary has accepted the file, but the backend did not confirm
         * the material record. Do not silently repeat the complete upload.
         */
        const confirmationError = new Error(
          "The file uploaded to Cloudinary, but registration failed. Retry registration to use the existing uploaded file.",
          { cause: error }
        );

        confirmationError.code = "COURSE_MATERIAL_CONFIRMATION_FAILED";
        confirmationError.uploadCompleted = true;
        confirmationError.publicId = cloudinaryResult.public_id;
        confirmationError.resourceType = cloudinaryResult.resource_type;
        confirmationError.confirmationPayload = confirmationPayload;

        throw confirmationError;
      }
    },

    onSuccess: async (_material, variables) => {
      const organizationId = variables.organizationId ?? defaultOrganizationId;
      const courseId = variables.courseId ?? defaultCourseId;

      await queryClient.invalidateQueries({
        queryKey: courseMaterialQueryKeys.courseLists(organizationId, courseId),
        exact: false
      });
    }
  });
}

/** Retries registration of an already uploaded asset without transferring bytes again. */
export function useConfirmCourseMaterialUpload() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: confirmCourseMaterialUpload,
    onSuccess: async (_result, { organizationId, courseId }) => {
      await client.invalidateQueries({
        queryKey: courseMaterialQueryKeys.courseLists(organizationId, courseId)
      });
    }
  });
}

/**
 * Retrieves a temporary access URL.
 *
 * Supports both mutateAsync(materialId) and
 * mutateAsync({ organizationId, courseId, materialId }).
 */
export function useCourseMaterialAccess(
  defaultOrganizationId,
  defaultCourseId
) {
  return useMutation({
    mutationKey: ["course-materials", "access"],

    mutationFn: (variables) => {
      const materialId =
        typeof variables === "string" ? variables : variables?.materialId;

      const organizationId =
        typeof variables === "string"
          ? defaultOrganizationId
          : (variables?.organizationId ?? defaultOrganizationId);

      const courseId =
        typeof variables === "string"
          ? defaultCourseId
          : (variables?.courseId ?? defaultCourseId);

      if (!organizationId || !courseId || !materialId) {
        throw new Error(
          "Organization, course and material identifiers are required."
        );
      }

      return getCourseMaterialAccess({
        organizationId,
        courseId,
        materialId
      });
    }
  });
}

/** Backwards-compatible alias for earlier page implementations. */
export const useGetCourseMaterialAccess = useCourseMaterialAccess;

/**
 * Updates editable metadata only. The backend remains responsible for
 * validating allowed fields and enforcing organization/course ownership.
 */
export function useUpdateCourseMaterial(
  defaultOrganizationId,
  defaultCourseId
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["course-materials", "update"],

    mutationFn: ({
      organizationId = defaultOrganizationId,
      courseId = defaultCourseId,
      materialId,
      updates,
      payload
    }) => {
      const updatePayload = updates ?? payload;

      if (!organizationId || !courseId || !materialId) {
        throw new Error(
          "Organization, course and material identifiers are required."
        );
      }

      if (!updatePayload || !Object.keys(updatePayload).length) {
        throw new Error("Provide at least one material field to update.");
      }

      return updateCourseMaterial({
        organizationId,
        courseId,
        materialId,
        payload: updatePayload
      });
    },

    onSuccess: async (_material, variables) => {
      const organizationId = variables.organizationId ?? defaultOrganizationId;
      const courseId = variables.courseId ?? defaultCourseId;

      await queryClient.invalidateQueries({
        queryKey: courseMaterialQueryKeys.courseLists(organizationId, courseId),
        exact: false
      });

      await queryClient.invalidateQueries({
        queryKey: courseMaterialQueryKeys.courseMaterialDetails(
          organizationId,
          courseId
        )
      });
    }
  });
}

/**
 * Archives a material without deleting its underlying Cloudinary asset.
 * Supports both mutateAsync(materialId) and object-based callers.
 */
export function useArchiveCourseMaterial(
  defaultOrganizationId,
  defaultCourseId
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["course-materials", "archive"],

    mutationFn: (variables) => {
      const materialId =
        typeof variables === "string" ? variables : variables?.materialId;

      const organizationId =
        typeof variables === "string"
          ? defaultOrganizationId
          : (variables?.organizationId ?? defaultOrganizationId);

      const courseId =
        typeof variables === "string"
          ? defaultCourseId
          : (variables?.courseId ?? defaultCourseId);

      if (!organizationId || !courseId || !materialId) {
        throw new Error(
          "Organization, course and material identifiers are required."
        );
      }

      return archiveCourseMaterial({
        organizationId,
        courseId,
        materialId
      });
    },

    onSuccess: async (_material, variables) => {
      const organizationId =
        typeof variables === "string"
          ? defaultOrganizationId
          : (variables.organizationId ?? defaultOrganizationId);

      const courseId =
        typeof variables === "string"
          ? defaultCourseId
          : (variables.courseId ?? defaultCourseId);

      await queryClient.invalidateQueries({
        queryKey: courseMaterialQueryKeys.courseLists(organizationId, courseId),
        exact: false
      });

      await queryClient.invalidateQueries({
        queryKey: courseMaterialQueryKeys.courseMaterialDetails(
          organizationId,
          courseId
        )
      });
    }
  });
}
