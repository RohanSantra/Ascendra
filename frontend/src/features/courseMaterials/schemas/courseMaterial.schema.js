import { z } from "zod";

/** MIME types accepted by course-material upload initiation. */
export const COURSE_MATERIAL_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-msvideo"
];

/** Material classifications derived from the uploaded file extension. */
export const COURSE_MATERIAL_TYPES = [
  "pdf",
  "document",
  "presentation",
  "video",
  "other"
];

export const COURSE_MATERIAL_STATUSES = ["active", "archived"];

export const COURSE_MATERIAL_SORT_FIELDS = [
  "displayOrder",
  "createdAt",
  "updatedAt",
  "title"
];

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid identifier.");
const resourceTypeSchema = z.enum(["raw", "video"]);
const materialTypeSchema = z.enum(COURSE_MATERIAL_TYPES);
const mimeTypeSchema = z.enum(COURSE_MATERIAL_MIME_TYPES);

/** Route parameters for operations scoped to a course. */
export const courseMaterialCourseParamsSchema = z
  .object({
    courseId: objectIdSchema
  })
  .strict();

/** Route parameters for operations scoped to one course material. */
export const courseMaterialParamsSchema = z
  .object({
    courseId: objectIdSchema,
    materialId: objectIdSchema
  })
  .strict();

/** Metadata sent to POST /courses/:courseId/materials/upload/initiate. */
export const initiateCourseMaterialUploadSchema = z
  .object({
    originalName: z.string().trim().min(1).max(255),
    mimeType: mimeTypeSchema,
    size: z
      .number()
      .int()
      .min(1)
      .max(500 * 1024 * 1024)
  })
  .strict();

/** Metadata sent to POST /courses/:courseId/materials/upload/confirm. */
export const confirmCourseMaterialUploadSchema = z
  .object({
    publicId: z.string().trim().min(1).max(500),
    resourceType: resourceTypeSchema,
    originalName: z.string().trim().min(1).max(255),
    mimeType: mimeTypeSchema,
    size: z
      .number()
      .int()
      .min(1)
      .max(500 * 1024 * 1024),
    title: z.string().trim().min(2).max(200),
    description: z.string().max(1500).optional(),
    materialType: materialTypeSchema,
    displayOrder: z.number().int().min(0).optional().default(0)
  })
  .strict();

/** Query filters for GET /courses/:courseId/materials. */
export const courseMaterialFiltersSchema = z
  .object({
    status: z.enum(COURSE_MATERIAL_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(COURSE_MATERIAL_SORT_FIELDS).default("displayOrder"),
    sortOrder: z.enum(["asc", "desc"]).default("asc")
  })
  .strict();

/** Editable metadata accepted by PATCH /courses/:courseId/materials/:materialId. */
export const updateCourseMaterialSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().max(1500).optional(),
    displayOrder: z.number().int().min(0).optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one editable field must be provided."
  });

/** Editable metadata checked before any upload bytes are sent. */
export const courseMaterialUploadMetadataSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    description: z.string().max(1500).default("")
  })
  .strict();

/** Response shape returned by the upload-initiate endpoint. */
export const courseMaterialUploadIntentSchema = z
  .object({
    upload: z
      .object({
        cloudName: z.string().min(1),
        apiKey: z.string().min(1),
        timestamp: z.number().int(),
        signature: z.string().min(1),
        assetFolder: z.string().min(1),
        publicId: z.string().min(1),
        resourceType: resourceTypeSchema,
        deliveryType: z.literal("authenticated"),
        maxFileSize: z.number().int().positive(),
        expiresAt: z.string().min(1)
      })
      .strict(),
    file: z
      .object({
        originalName: z.string().min(1),
        mimeType: mimeTypeSchema,
        size: z.number().int().positive(),
        materialType: materialTypeSchema
      })
      .strict()
  })
  .strict();

export const courseMaterialResourceTypes = ["raw", "video"];
