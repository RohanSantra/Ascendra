/**
 * @file courseCurriculum.validation.js
 * @module courses/curriculum/courseCurriculum.validation.js
 * @description Defines request shapes, limits and defaults for curriculum drafts and immutable published snapshots.
 */

import { z } from "zod";

/**
 * Validates MongoDB ObjectId strings.
 *
 * @type {z.ZodString}
 */
const objectId = z.string().regex(/^[a-f\d]{24}$/i);

/**
 * Validates application-managed identifiers for sections, units, and lessons.
 *
 * These identifiers remain stable across curriculum revisions and allow
 * individual curriculum elements to be referenced independently of MongoDB IDs.
 *
 * @type {z.ZodString}
 */
const stableId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);

/**
 * Validates curriculum section, unit, and lesson titles.
 *
 * Trimming prevents whitespace-only values from satisfying the minimum length.
 *
 * @type {z.ZodString}
 */
const title = z.string().trim().min(2).max(200);

/**
 * Defines the validation contract for an individual curriculum lesson.
 *
 * A lesson may reference up to 20 course materials. Duplicate material
 * references are rejected to prevent redundant resource associations.
 *
 * @type {z.ZodObject}
 */
const lesson = z
    .object({
        id: stableId,
        title,
        description: z.string().trim().max(3000).default(""),
        required: z.boolean().default(true),
        materials: z
            .array(objectId)
            .max(20)
            .refine(
                (items) => new Set(items).size === items.length,
                "Lesson resources must be unique."
            )
    })
    .strict();

/**
 * Defines the validation contract for curriculum content.
 *
 * Curriculum structure:
 *
 * - Sections contain units.
 * - Units contain lessons.
 * - Lessons reference course materials.
 * - Required assessments are maintained separately from lesson resources.
 *
 * Structural limits prevent excessively large curriculum payloads. The
 * superRefine validation additionally enforces globally unique stable IDs
 * across sections, units, and lessons, plus a maximum of 500 lessons.
 *
 * @type {z.ZodType}
 */
export const curriculumContentSchema = z
    .object({
        sections: z
            .array(
                z
                    .object({
                        id: stableId,
                        title,
                        modules: z
                            .array(
                                z
                                    .object({
                                        id: stableId,
                                        title,
                                        lessons: z.array(lesson).max(100)
                                    })
                                    .strict()
                            )
                            .max(50)
                    })
                    .strict()
            )
            .max(50),
        requiredAssessments: z.array(objectId).max(100).default([])
    })
    .strict()
    .superRefine((value, ctx) => {
        // Collect every stable identifier to enforce uniqueness across the
        // entire curriculum rather than only within individual collections.
        const ids = [];
        let lessons = 0;

        for (const section of value.sections) {
            ids.push(section.id);

            for (const unit of section.modules) {
                ids.push(unit.id);

                lessons += unit.lessons.length;

                ids.push(...unit.lessons.map((item) => item.id));
            }
        }

        // Stable IDs must be unique across all curriculum levels, and the
        // aggregate lesson count must remain within the overall limit.
        if (new Set(ids).size !== ids.length || lessons > 500) {
            ctx.addIssue({
                code: "custom",
                message: "Use unique stable IDs and at most 500 lessons."
            });
        }

        // An assessment must not appear more than once in the required list.
        if (
            new Set(value.requiredAssessments).size !==
            value.requiredAssessments.length
        ) {
            ctx.addIssue({
                code: "custom",
                message: "Required assessments must be unique."
            });
        }
    });

/**
 * Defines the validation contract for curriculum route parameters.
 *
 * The curriculum identifier must be a valid MongoDB ObjectId.
 *
 * @type {z.ZodObject}
 */
export const curriculumParamsSchema = z.object({
    params: z
        .object({
            id: objectId
        })
        .strict()
});

/**
 * Defines the validation contract for saving curriculum draft content.
 *
 * `expectedRevision` supports optimistic concurrency control. The service
 * should compare it with the currently persisted revision before applying
 * changes, preventing stale clients from overwriting newer curriculum edits.
 *
 * A revision of zero is accepted to support the existing initial-draft
 * contract.
 *
 * @type {z.ZodObject}
 */
export const saveCurriculumSchema = curriculumParamsSchema.extend({
    body: z
        .object({
            expectedRevision: z.number().int().min(0),
            content: curriculumContentSchema
        })
        .strict()
});

/**
 * Defines the validation contract for publishing curriculum content.
 *
 * Publishing requires a positive expected revision so the service can verify
 * that the draft being published has not changed since the client retrieved it.
 *
 * @type {z.ZodObject}
 */
export const publishCurriculumSchema = curriculumParamsSchema.extend({
    body: z
        .object({
            expectedRevision: z.number().int().min(1)
        })
        .strict()
});
