/**
 * @file certificate.validation.js
 * Certificate Validation
 *
 * Defines Zod schemas for validating certificate-related HTTP requests.
 *
 * Responsibilities:
 * - Validate public certificate verification references.
 * - Validate certificate identifiers.
 * - Validate certificate listing query parameters.
 * - Validate certificate issuance request bodies.
 * - Validate certificate revocation request parameters and bodies.
 *
 * Schemas are intentionally strict so unexpected request properties
 * are rejected rather than silently accepted.
 *
 * @module certifications/certificate.validation.js
 * @description Defines request validation schemas for certificate routes.
 */

import { z } from "zod";

/**
 * MongoDB ObjectId validation schema.
 *
 * Accepts a 24-character hexadecimal identifier.
 *
 * @type {z.ZodString}
 */
export const objectId = z.string().regex(/^[a-f\d]{24}$/i);

/**
 * Public certificate verification reference schema.
 *
 * Verification references are generated using 20 random bytes and
 * represented as 40 lowercase hexadecimal characters.
 * Legacy demo references contain 24 uppercase hexadecimal characters and
 * remain valid so existing certificates and downloaded links still verify.
 *
 * @type {z.ZodString}
 */
export const verificationReference = z
    .string()
    .regex(/^(?:[a-f0-9]{40}|[A-F0-9]{24})$/);

/**
 * Certificate listing query schema.
 *
 * Supports pagination, optional course filtering, and certificate
 * status filtering.
 *
 * @type {z.ZodObject}
 */
export const listCertificatesQuery = z
    .object({
        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(20),

        courseId: objectId.optional(),

        status: z.enum(["issued", "revoked"]).optional()
    })
    .strict();

/**
 * Certificate issuance request body schema.
 *
 * A trainee identifier is optional because trainee users always issue
 * certificates for themselves. Organization administrators may provide
 * a trainee identifier.
 *
 * @type {z.ZodObject}
 */
export const issueCertificateBody = z
    .object({
        courseId: objectId,
        traineeId: objectId.optional()
    })
    .strict();

/**
 * Certificate identifier route parameter schema.
 *
 * @type {z.ZodObject}
 */
export const certificateIdParams = z
    .object({
        id: objectId
    })
    .strict();

/**
 * Certificate revocation request body schema.
 *
 * Requires a meaningful reason so certificate revocation remains
 * auditable and understandable to organization administrators.
 *
 * @type {z.ZodObject}
 */
export const revokeCertificateBody = z
    .object({
        reason: z.string().trim().min(10).max(1000)
    })
    .strict();

/**
 * Public certificate verification route parameter schema.
 *
 * @type {z.ZodObject}
 */
export const verifyCertificateParams = z
    .object({
        reference: verificationReference
    })
    .strict();

// Complete request envelopes consumed by route validation middleware.
/** Request envelope for verify certificate request. */
export const verifyCertificateRequestSchema = z
    .object({
        params: verifyCertificateParams
    })
    .strict();

/** Request envelope for list certificates request. */
export const listCertificatesRequestSchema = z
    .object({
        query: listCertificatesQuery
    })
    .strict();

/** Request envelope for issue certificate request. */
export const issueCertificateRequestSchema = z
    .object({
        body: issueCertificateBody
    })
    .strict();

/** Request envelope for revoke certificate request. */
export const revokeCertificateRequestSchema = z
    .object({
        params: certificateIdParams,
        body: revokeCertificateBody
    })
    .strict();
