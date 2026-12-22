/** Public exports for the Course Materials feature. */
export {
  initiateCourseMaterialUpload,
  confirmCourseMaterialUpload,
  getCourseMaterials,
  getCourseMaterial,
  getCourseMaterialAccess,
  updateCourseMaterial,
  archiveCourseMaterial
} from "./api/courseMaterials.api.js";

export {
  COURSE_MATERIAL_MIME_TYPES,
  COURSE_MATERIAL_TYPES,
  COURSE_MATERIAL_STATUSES,
  COURSE_MATERIAL_SORT_FIELDS,
  courseMaterialResourceTypes,
  courseMaterialCourseParamsSchema,
  courseMaterialParamsSchema,
  initiateCourseMaterialUploadSchema,
  confirmCourseMaterialUploadSchema,
  courseMaterialFiltersSchema,
  updateCourseMaterialSchema,
  courseMaterialUploadMetadataSchema,
  courseMaterialUploadIntentSchema
} from "./schemas/courseMaterial.schema.js";

export { getMyCourseEnrollments } from "./api/courseMaterialEnrollments.api.js";

export { useMyCourseEnrollments } from "./hooks/useMyCourseEnrollments.js";

export {
  courseMaterialQueryKeys,
  useCourseMaterials,
  useCourseMaterial,
  useUploadCourseMaterial,
  useCourseMaterialAccess,
  useGetCourseMaterialAccess,
  useUpdateCourseMaterial,
  useArchiveCourseMaterial
} from "./hooks/useCourseMaterials.js";

export {
  uploadFileToCloudinary,
  CLOUDINARY_UPLOAD_LIMITS
} from "./utils/cloudinaryUpload.js";

export { CourseMaterialsPage } from "./pages/CourseMaterialsPage.jsx";
