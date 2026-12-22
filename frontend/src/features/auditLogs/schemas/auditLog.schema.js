import { z } from "zod";

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const AUDIT_LOG_SCOPES = ["organization", "platform"];
export const AUDIT_LOG_STATUSES = ["success", "failure", "denied"];
export const AUDIT_LOG_SEVERITIES = ["info", "warning", "critical"];

export const auditLogActorSchema = z
  .object({
    id: objectIdSchema.nullable().optional(),
    type: z.string().trim().max(80).nullable().optional(),
    name: z.string().trim().max(150).nullable().optional(),
    email: z.string().trim().max(254).email().nullable().optional(),
    role: z.string().trim().max(80).nullable().optional()
  })
  .passthrough()
  .strict();

export const auditLogResourceSchema = z
  .object({
    type: z.string().trim().min(1).max(80),
    id: z.string().trim().max(200).nullable().optional(),
    name: z.string().trim().max(200).nullable().optional()
  })
  .passthrough()
  .strict();

export const auditLogListFiltersSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(200).optional(),
    category: z.string().trim().max(80).optional(),
    action: z.string().trim().max(120).optional(),
    status: z.enum(AUDIT_LOG_STATUSES).optional(),
    severity: z.enum(AUDIT_LOG_SEVERITIES).optional(),
    resourceType: z.string().trim().max(80).optional(),
    actorId: objectIdSchema.optional(),
    sort: z
      .enum(["occurredAt", "action", "category", "resourceType", "status"])
      .default("occurredAt"),
    order: z.enum(["asc", "desc"]).default("desc")
  })
  .strict();

export const organizationAuditLogFiltersSchema = auditLogListFiltersSchema
  .extend({
    organizationId: objectIdSchema
  })
  .strict();

export const platformAuditLogFiltersSchema = auditLogListFiltersSchema.strict();

export const auditLogPaginationSchema = z
  .object({
    page: z.number().int().min(1),
    limit: z.number().int().min(1),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative()
  })
  .strict();

export const auditLogRecordSchema = z
  .object({
    context: z
      .object({
        actorHref: z.string().nullable(),
        resourceHref: z.string().nullable(),
        course: z
          .object({ id: objectIdSchema, title: z.string(), href: z.string() })
          .nullable(),
        member: z
          .object({ id: objectIdSchema, name: z.string(), href: z.string() })
          .nullable(),
        resourceName: z.string().nullable().optional(),
        labelsSource: z.string()
      })
      .optional(),
    id: objectIdSchema,
    _id: objectIdSchema.optional(),
    scope: z.enum(AUDIT_LOG_SCOPES),
    organizationId: objectIdSchema.nullable().optional(),
    actor: auditLogActorSchema.nullable().optional(),
    action: z.string().trim().min(1).max(120),
    category: z.string().trim().min(1).max(80),
    description: z.string().trim().min(1).max(1000),
    resource: auditLogResourceSchema,
    status: z.enum(AUDIT_LOG_STATUSES),
    severity: z.enum(AUDIT_LOG_SEVERITIES),
    occurredAt: z.string().datetime({ offset: true }),
    metadata: z.unknown().nullable().optional(),
    changes: z.array(z.unknown()).optional(),
    requestId: z.string().max(200).nullable().optional(),
    correlationId: z.string().max(200).nullable().optional(),
    ipAddress: z.string().max(45).nullable().optional(),
    userAgent: z.string().max(500).nullable().optional(),
    source: z.string().trim().max(80).nullable().optional(),
    createdAt: z.string().datetime({ offset: true }).optional()
  })
  .passthrough();
