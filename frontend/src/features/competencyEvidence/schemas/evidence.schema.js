import { z } from "zod";

/**
 * Supported evidence categories. These values must remain aligned with
 * the backend evidence model and its request validation schema.
 */
export const evidenceTypes = [
  "qualification",
  "certification",
  "experience",
  "teaching",
  "assessment"
];

export const evidenceTypeLabels = {
  qualification: "Qualification",
  certification: "Certification",
  experience: "Professional experience",
  teaching: "Teaching experience",
  assessment: "Assessment"
};

/**
 * Defines all possible detail fields. Type-specific rules below determine
 * which of these fields may be sent for a particular evidence category.
 */
const evidenceDetailsSchema = z
  .object({
    qualificationName: z.string().trim().min(2).max(200).optional(),
    institution: z.string().trim().min(2).max(200).optional(),
    fieldOfStudy: z.string().trim().max(150).optional(),
    issuedAt: z.coerce.date().optional(),

    certificateName: z.string().trim().min(2).max(200).optional(),
    issuer: z.string().trim().min(2).max(200).optional(),
    credentialNumber: z.string().trim().max(150).optional(),
    expiresAt: z.coerce.date().optional(),

    organizationName: z.string().trim().min(2).max(200).optional(),
    designation: z.string().trim().min(2).max(150).optional(),
    industry: z.string().trim().max(150).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    isOngoing: z.boolean().optional(),

    subject: z.string().trim().min(2).max(150).optional(),
    teachingStartDate: z.coerce.date().optional(),
    teachingEndDate: z.coerce.date().optional(),
    isTeachingOngoing: z.boolean().optional(),

    assessmentName: z.string().trim().min(2).max(200).optional(),
    score: z.number().min(0).optional(),
    maximumScore: z.number().positive().optional(),
    takenAt: z.coerce.date().optional()
  })
  .strict();

/**
 * Maps each evidence category to its permitted detail fields.
 * Sending a field from another category is rejected by the backend.
 */
const allowedDetailFields = {
  qualification: [
    "qualificationName",
    "institution",
    "fieldOfStudy",
    "issuedAt"
  ],
  certification: ["certificateName", "issuer", "credentialNumber", "expiresAt"],
  experience: [
    "organizationName",
    "designation",
    "industry",
    "startDate",
    "endDate",
    "isOngoing"
  ],
  teaching: [
    "subject",
    "teachingStartDate",
    "teachingEndDate",
    "isTeachingOngoing"
  ],
  assessment: ["assessmentName", "score", "maximumScore", "takenAt"]
};

/**
 * Defines the mandatory detail fields for each evidence category.
 */
const requiredDetailFields = {
  qualification: ["qualificationName", "institution"],
  certification: ["certificateName", "issuer"],
  experience: ["organizationName", "designation", "startDate"],
  teaching: ["subject", "teachingStartDate"],
  assessment: ["assessmentName", "score", "maximumScore", "takenAt"]
};

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/);
export const evidenceIdSchema = objectIdSchema;
const dateTimeSchema = z.string().datetime();
const nullableDateTimeSchema = dateTimeSchema.nullable();

export const evidenceListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    type: z.enum(evidenceTypes).optional(),
    verificationStatus: z
      .enum(["draft", "self_reported", "verified", "rejected", "all"])
      .default("all"),
    search: z.string().trim().max(200).optional()
  })
  .strict();

export const pendingEvidenceQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    type: z.enum(evidenceTypes).optional(),
    search: z
      .string()
      .trim()
      .min(1, "Search cannot be empty.")
      .max(200)
      .optional()
  })
  .strict();

const responseDetailsSchema = z
  .object({
    qualificationName: z.string().nullable().optional(),
    institution: z.string().nullable().optional(),
    fieldOfStudy: z.string().nullable().optional(),
    issuedAt: dateTimeSchema.nullable().optional(),
    certificateName: z.string().nullable().optional(),
    issuer: z.string().nullable().optional(),
    credentialNumber: z.string().nullable().optional(),
    expiresAt: dateTimeSchema.nullable().optional(),
    organizationName: z.string().nullable().optional(),
    designation: z.string().nullable().optional(),
    industry: z.string().nullable().optional(),
    startDate: dateTimeSchema.nullable().optional(),
    endDate: dateTimeSchema.nullable().optional(),
    isOngoing: z.boolean().optional(),
    subject: z.string().nullable().optional(),
    teachingStartDate: dateTimeSchema.nullable().optional(),
    teachingEndDate: dateTimeSchema.nullable().optional(),
    isTeachingOngoing: z.boolean().optional(),
    assessmentName: z.string().nullable().optional(),
    score: z.number().optional(),
    maximumScore: z.number().positive().optional(),
    takenAt: dateTimeSchema.nullable().optional()
  })
  .strict();

const submissionFileResponseSchema = z.object({
  originalName: z.string(),
  storageProvider: z.enum(["local", "cloudinary", "s3"]),
  mimeType: z.string(),
  size: z.number().positive(),
  available: z.boolean().optional(),
  uploadedAt: dateTimeSchema
});

const reviewFileResponseSchema = z.object({
  originalName: z.string(),
  mimeType: z.string(),
  size: z.number().positive(),
  available: z.boolean().optional(),
  uploadedAt: dateTimeSchema
});

const evidenceVerificationResponseSchema = z.object({
  status: z.enum(["self_reported", "verified", "rejected"]),
  verifiedBy: objectIdSchema.nullable(),
  verifiedAt: nullableDateTimeSchema,
  rejectedBy: objectIdSchema.nullable().optional(),
  rejectedAt: nullableDateTimeSchema.optional(),
  rejectionReason: z.string().nullable()
});

/** DTO returned by trainer evidence create/list/detail/delete endpoints. */
export const evidenceResponseSchema = z.object({
  id: objectIdSchema,
  org: objectIdSchema,
  user: objectIdSchema,
  trainerProfile: objectIdSchema,
  type: z.enum(evidenceTypes),
  competencies: z.array(objectIdSchema),
  skills: z.array(objectIdSchema),
  competencyNames: z.array(z.string()).optional(),
  skillNames: z.array(z.string()).optional(),
  title: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  details: responseDetailsSchema,
  file: submissionFileResponseSchema.nullable(),
  submissionStatus: z.enum(["draft", "submitted"]).default("submitted"),
  submittedAt: nullableDateTimeSchema.optional(),
  verification: evidenceVerificationResponseSchema,
  isDeleted: z.boolean(),
  deletedAt: nullableDateTimeSchema,
  supersededBy: objectIdSchema.nullable(),
  supersededAt: nullableDateTimeSchema,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema
});

const reviewReferenceResponseSchema = z.object({
  id: objectIdSchema,
  name: z.string().optional(),
  slug: z.string().optional(),
  category: z.string().nullable().optional()
});

/** DTO returned by administrator evidence review endpoints. */
export const evidenceReviewResponseSchema = z.object({
  id: objectIdSchema,
  user: z
    .object({
      id: objectIdSchema,
      firstName: z.string().optional(),
      lastName: z.string().optional(),
      email: z.string().optional()
    })
    .nullable(),
  trainerProfile: objectIdSchema,
  type: z.enum(evidenceTypes),
  title: z.string(),
  description: z.string().nullable().optional(),
  competencies: z.array(reviewReferenceResponseSchema),
  skills: z.array(reviewReferenceResponseSchema),
  details: responseDetailsSchema,
  file: reviewFileResponseSchema.nullable(),
  verification: z.object({
    status: z.enum(["self_reported", "verified", "rejected"]),
    verifiedBy: objectIdSchema.nullable(),
    verifiedAt: nullableDateTimeSchema,
    rejectedBy: objectIdSchema.nullable(),
    rejectedAt: nullableDateTimeSchema,
    rejectionReason: z.string().nullable()
  }),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema
});

export const evidencePaginationSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative()
});

export const evidenceListResultSchema = z.object({
  items: z.array(evidenceResponseSchema),
  pagination: evidencePaginationSchema
});

export const pendingEvidenceListResultSchema = z.object({
  items: z.array(evidenceReviewResponseSchema),
  pagination: evidencePaginationSchema
});

/**
 * Validates a trainer evidence submission against the backend contract.
 *
 * The server assigns organization, user, trainer profile, file metadata
 * and verification fields. None of those values are accepted from clients.
 */
export const createEvidenceSchema = z
  .object({
    type: z.enum(evidenceTypes),
    title: z.string().trim().max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    competencies: z
      .array(z.string().regex(/^[a-fA-F0-9]{24}$/))
      .max(50)
      .default([]),
    skills: z
      .array(z.string().regex(/^[a-fA-F0-9]{24}$/))
      .max(50)
      .default([]),
    details: evidenceDetailsSchema,
    submissionStatus: z.enum(["draft", "submitted"]).default("submitted")
  })
  .strict()
  .superRefine((data, context) => {
    const details = data.details ?? {};
    const allowed = allowedDetailFields[data.type];
    const required = requiredDetailFields[data.type];

    // Reject fields that are valid in the schema but invalid for this type.
    for (const field of Object.keys(details)) {
      if (!allowed.includes(field)) {
        context.addIssue({
          code: "custom",
          path: ["details", field],
          message: `${field} is not allowed for ${data.type} evidence.`
        });
      }
    }

    // Require complete details only when submitting the evidence for review.
    for (const field of data.submissionStatus === "submitted" ? required : []) {
      if (details[field] === undefined) {
        context.addIssue({
          code: "custom",
          path: ["details", field],
          message: `${field} is required.`
        });
      }
    }

    if (data.type === "experience") {
      if (details.isOngoing && details.endDate) {
        context.addIssue({
          code: "custom",
          path: ["details", "endDate"],
          message: "An ongoing experience cannot have an end date."
        });
      }

      if (
        data.submissionStatus === "submitted" &&
        !details.isOngoing &&
        !details.endDate
      ) {
        context.addIssue({
          code: "custom",
          path: ["details", "endDate"],
          message: "End date is required for completed experience."
        });
      }

      if (
        details.startDate &&
        details.endDate &&
        details.endDate < details.startDate
      ) {
        context.addIssue({
          code: "custom",
          path: ["details", "endDate"],
          message: "End date cannot be earlier than start date."
        });
      }
    }

    if (data.type === "teaching") {
      if (details.isTeachingOngoing && details.teachingEndDate) {
        context.addIssue({
          code: "custom",
          path: ["details", "teachingEndDate"],
          message: "Ongoing teaching cannot have an end date."
        });
      }

      if (
        data.submissionStatus === "submitted" &&
        !details.isTeachingOngoing &&
        !details.teachingEndDate
      ) {
        context.addIssue({
          code: "custom",
          path: ["details", "teachingEndDate"],
          message: "Teaching end date is required."
        });
      }

      if (
        details.teachingStartDate &&
        details.teachingEndDate &&
        details.teachingEndDate < details.teachingStartDate
      ) {
        context.addIssue({
          code: "custom",
          path: ["details", "teachingEndDate"],
          message: "Teaching end date cannot be earlier than start date."
        });
      }
    }

    if (
      data.submissionStatus === "submitted" &&
      (data.title ?? "").length < 2
    ) {
      context.addIssue({
        code: "custom",
        path: ["title"],
        message: "Title must contain at least 2 characters."
      });
    }

    if (
      data.type === "assessment" &&
      details.score !== undefined &&
      details.maximumScore !== undefined &&
      details.score > details.maximumScore
    ) {
      context.addIssue({
        code: "custom",
        path: ["details", "score"],
        message: "Score cannot exceed maximum score."
      });
    }

    // Duplicate references are not accepted by the backend.
    for (const field of ["competencies", "skills"]) {
      if (new Set(data[field]).size !== data[field].length) {
        context.addIssue({
          code: "custom",
          path: [field],
          message: "Duplicate selections are not allowed."
        });
      }
    }
  });

/**
 * Validates rejection feedback before calling the administrator API.
 */
export const rejectEvidenceSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, "Enter at least 3 characters.")
      .max(1000, "The reason cannot exceed 1,000 characters.")
  })
  .strict();

/**
 * Removes empty optional form values before Zod date coercion.
 * Empty strings must not be converted into invalid Date instances.
 */
export function cleanEvidenceDetails(details) {
  return Object.fromEntries(
    Object.entries(details).filter(
      ([, value]) => value !== "" && value !== undefined && value !== null
    )
  );
}
