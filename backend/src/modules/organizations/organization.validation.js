/**
 * @file organization.validation.js
 * @module organizations/organization.validation.js
 * @description
 * Defines Zod validation schemas for organization route parameters,
 * query values, and request bodies.
 *
 * These schemas describe the public HTTP input contracts. They validate
 * request data before controller execution and reject unexpected fields
 * where strict object validation is required.
 */

import mongoose from "mongoose";
import { z } from "zod";

/**
 * @name objectIdSchema
 * @description Validates a MongoDB ObjectId string.
 */
const objectIdSchema = z
    .string()
    .refine(
        (value) => mongoose.isValidObjectId(value),
        "Invalid organization identifier."
    );

/**
 * @name organizationSlugSchema
 * @description
 * Validates organization slugs using lowercase alphanumeric segments
 * separated by single hyphens.
 */
const organizationSlugSchema = z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(160)
    .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Organization slug must contain only lowercase letters, numbers, and single hyphens."
    );

/**
 * @name organizationNameSchema
 * @description Validates organization names.
 */
const organizationNameSchema = z.string().trim().min(2).max(150);

/**
 * @name organizationDescriptionSchema
 * @description Validates optional organization descriptions.
 */
const organizationDescriptionSchema = z.string().trim().max(2000).optional();

/**
 * @name organizationContactEmailSchema
 * @description Validates optional organization contact email addresses.
 */
const organizationContactEmailSchema = z
    .string()
    .trim()
    .toLowerCase()
    .email()
    .max(254)
    .optional();

/**
 * @name organizationContactPhoneSchema
 * @description Validates optional organization contact phone numbers.
 */
const organizationContactPhoneSchema = z
    .string()
    .trim()
    .min(7)
    .max(20)
    .optional();

/**
 * @name organizationAddressSchema
 * @description Validates optional organization addresses.
 */
const organizationAddressSchema = z.string().trim().max(1000).optional();

const organizationLogoMimeTypeSchema = z.enum([
    "image/jpeg",
    "image/png",
    "image/webp"
]);

const organizationLogoMetadataSchema = z
    .object({
        intentId: objectIdSchema,
        publicId: z.string().uuid(),
        resourceType: z.literal("image"),
        originalName: z.string().trim().min(1).max(255),
        mimeType: organizationLogoMimeTypeSchema,
        size: z
            .number()
            .int()
            .min(1)
            .max(5 * 1024 * 1024)
    })
    .strict();

/**
 * @name organizationListingQuerySchema
 * @description
 * Shared pagination and search parameters for organization listings.
 */
const organizationListingQuerySchema = z
    .object({
        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(20),

        search: z.string().trim().max(120).optional()
    })
    .strict();

/**
 * @name platformOrganizationListingQuerySchema
 * @description
 * Validates platform organization listing filters, including lifecycle
 * status filtering.
 *
 * @route GET /api/v1/organizations/platform
 * @access Platform Administrator
 */
export const platformOrganizationListingQuerySchema = z.object({
    query: organizationListingQuerySchema
        .extend({
            status: z
                .enum([
                    "pending",
                    "active",
                    "rejected",
                    "suspended",
                    "deactivated"
                ])
                .optional()
        })
        .strict()
});

/**
 * Validates organization-logo upload initiation metadata.
 */
export const initiateOrganizationLogoUploadSchema = z.object({
    body: z
        .object({
            originalName: z.string().trim().min(1).max(255),
            mimeType: organizationLogoMimeTypeSchema,
            size: z
                .number()
                .int()
                .min(1)
                .max(5 * 1024 * 1024)
        })
        .strict()
});

/**
 * Validates an uploaded organization logo before it can be selected for
 * application submission. The upload service independently verifies its
 * intent ownership and actual Cloudinary resource metadata.
 */
export const confirmOrganizationLogoUploadSchema = z.object({
    body: organizationLogoMetadataSchema
});

/**
 * @name discoverOrganizationsQuerySchema
 * @description Validates public organization discovery query parameters.
 *
 * @route GET /api/v1/organizations
 * @access Public
 */
export const discoverOrganizationsQuerySchema = z.object({
    query: organizationListingQuerySchema
});

/**
 * @name pendingOrganizationApplicationsQuerySchema
 * @description Validates pending organization application listing parameters.
 *
 * @route GET /api/v1/organizations/applications/pending
 * @access Platform Administrator
 */
export const pendingOrganizationApplicationsQuerySchema = z.object({
    query: organizationListingQuerySchema
        .extend({
            applicationId: objectIdSchema.optional()
        })
        .strict()
});

/**
 * @name createOrganizationApplicationSchema
 * @description
 * Validates organization application submission.
 *
 * Applicants may submit basic organization details only. The applicant's
 * identity must come from authenticated request context, never the body.
 *
 * @route POST /api/v1/organizations/applications
 * @access Authenticated User
 */
export const createOrganizationApplicationSchema = z.object({
    body: z
        .object({
            name: organizationNameSchema,
            slug: organizationSlugSchema,
            logo: organizationLogoMetadataSchema,
            description: organizationDescriptionSchema,
            contactEmail: organizationContactEmailSchema,
            contactPhone: organizationContactPhoneSchema,
            address: organizationAddressSchema
        })
        .strict()
});

/**
 * Validates applicant edits made after a rejected application. The
 * submitted logo is deliberately immutable and cannot be supplied here.
 */
export const resubmitOrganizationApplicationSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),
    body: z
        .object({
            name: organizationNameSchema,
            slug: organizationSlugSchema,
            description: organizationDescriptionSchema,
            contactEmail: organizationContactEmailSchema,
            contactPhone: organizationContactPhoneSchema,
            address: organizationAddressSchema
        })
        .strict()
});

/**
 * @name organizationIdParamsSchema
 * @description Validates organization ID route parameters.
 */
export const organizationIdParamsSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict()
});

/**
 * @name rejectOrganizationApplicationSchema
 * @description
 * Validates organization application rejection requests.
 * A reason is required for auditability.
 *
 * @route PATCH /api/v1/organizations/applications/:id/reject
 * @access Platform Administrator
 */
export const rejectOrganizationApplicationSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),

    body: z
        .object({
            reason: z.string().trim().min(3).max(500)
        })
        .strict()
});

/**
 * @name suspendOrganizationSchema
 * @description Validates organization suspension requests.
 *
 * @route PATCH /api/v1/organizations/:id/suspend
 * @access Platform Administrator
 */
export const suspendOrganizationSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),

    body: z
        .object({
            reason: z.string().trim().min(3).max(500)
        })
        .strict()
});

/**
 * @name reactivateOrganizationSchema
 * @description Validates organization reactivation requests.
 *
 * @route PATCH /api/v1/organizations/:id/reactivate
 * @access Platform Administrator
 */
export const reactivateOrganizationSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),

    body: z
        .object({
            reason: z.string().trim().min(3).max(500)
        })
        .strict()
});

/*
 * Organization application document validation
 * ---------------------------------------------
 * These schemas validate the document metadata sent by the browser.
 * They do not prove that a file was uploaded or that its contents match
 * the supplied metadata. Those checks belong to the document service.
 */

/**
 * @name applicationDocumentMimeTypeSchema
 * @description Supported MIME types for organization application documents.
 */
const applicationDocumentMimeTypeSchema = z.enum([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/jpeg",
    "image/png"
]);

/**
 * @name applicationDocumentMetadataSchema
 * @description
 * Shared metadata supplied when initiating or confirming a document upload.
 */
const applicationDocumentMetadataSchema = z
    .object({
        title: z.string().trim().min(1).max(120),

        originalName: z.string().trim().min(1).max(255),

        mimeType: applicationDocumentMimeTypeSchema,

        size: z
            .number()
            .int()
            .min(1)
            .max(20 * 1024 * 1024)
    })
    .strict();

/**
 * @name initiateOrganizationApplicationDocumentSchema
 * @description
 * Validates the organization ID and metadata required to create an
 * application document upload intent.
 *
 * @route POST /api/v1/organizations/applications/:id/documents/upload/initiate
 * @access Authenticated Organization Applicant
 */
export const initiateOrganizationApplicationDocumentSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),

    body: applicationDocumentMetadataSchema
});

/**
 * @name confirmOrganizationApplicationDocumentSchema
 * @description
 * Validates the organization ID and uploaded asset details required to
 * confirm an application document upload.
 *
 * The document service must independently verify the upload intent,
 * ownership, resource type, and uploaded asset before accepting it.
 *
 * @route POST /api/v1/organizations/applications/:id/documents/upload/confirm
 * @access Authenticated Organization Applicant
 */
export const confirmOrganizationApplicationDocumentSchema = z.object({
    params: z
        .object({
            id: objectIdSchema
        })
        .strict(),

    body: applicationDocumentMetadataSchema
        .extend({
            publicId: z.string().trim().min(1).max(500),

            resourceType: z.enum(["raw", "image"])
        })
        .strict()
});

/**
 * @name organizationApplicationDocumentAccessParamsSchema
 * @description Validates organization and document identifiers for access.
 *
 * @route GET /api/v1/organizations/applications/:id/documents/:documentId/access
 * @access Authenticated Applicant / Platform Administrator
 */
export const organizationApplicationDocumentAccessParamsSchema = z.object({
    params: z
        .object({
            id: objectIdSchema,
            documentId: objectIdSchema
        })
        .strict()
});

/** Validates the application and document identifiers for deletion. */
export const deleteOrganizationApplicationDocumentSchema = z.object({
    params: z
        .object({
            id: objectIdSchema,
            documentId: objectIdSchema
        })
        .strict()
});
