import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must contain at least 2 characters.")
  .max(120, "Name cannot exceed 120 characters.");

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(140)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and single hyphens."
  );

const descriptionSchema = z.string().trim().max(1500).optional();

const categorySchema = z.string().trim().max(100).optional();

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/);
export const competencyIdSchema = objectIdSchema;
const dateTimeSchema = z.string().datetime();

export const competencyUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    slug: slugSchema.optional(),
    description: descriptionSchema,
    category: categorySchema
  })
  .strict()
  .refine(
    (values) => Object.keys(values).length > 0,
    "Provide at least one competency field."
  );

export const createCompetencyPayloadSchema = z
  .object({
    name: nameSchema,
    slug: slugSchema.optional(),
    description: descriptionSchema,
    category: categorySchema
  })
  .strict();

export const competencyListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(120).optional(),
    category: z.string().trim().max(100).optional(),
    status: z.enum(["active", "archived", "all"]).default("active")
  })
  .strict();

/** Validates the public competency DTO serialized by the backend. */
export const competencyResponseSchema = z.object({
  id: objectIdSchema,
  org: objectIdSchema,
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  category: z.string(),
  status: z.enum(["active", "archived"]),
  createdBy: objectIdSchema,
  updatedBy: objectIdSchema.nullable(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema
});

export const competencyPaginationSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
  hasNextPage: z.boolean(),
  hasPreviousPage: z.boolean()
});

export const competenciesResultSchema = z.object({
  items: z.array(competencyResponseSchema),
  pagination: competencyPaginationSchema
});

export const competencyFormSchema = z
  .object({
    name: nameSchema,
    slug: slugSchema.optional().or(z.literal("")),
    description: descriptionSchema,
    category: categorySchema
  })
  .strict();

export { skillFormSchema } from "../../skills/schemas/skill.schema.js";

export function toCatalogPayload(values) {
  const { slug, ...rest } = values;

  return {
    ...rest,
    ...(slug ? { slug } : {})
  };
}
