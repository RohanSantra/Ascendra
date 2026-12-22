/**
 * @file questionnaire.service.js
 *
 * Responsibilities:
 * - Enforce questionnaire lifecycle and role-specific access.
 * - Validate course, membership, enrollment and assignment eligibility.
 * - Coordinate transactions, audit events and business notifications.
 * - Protect questionnaire and response writes with revision checks.
 * - Prevent trainees from accessing other trainees' assignments or responses.
 *
 * Database operations are delegated to questionnaire.repository.js.
 * @module assessments/questionnaire/questionnaire.service.js
 * @description Coordinates business workflows for questionnaires and private learner responses.
 */

import mongoose from "mongoose";
import {
    findQuestionnaires,
    countQuestionnaires,
    countSubmittedResponsesByQuestionnaire,
    findQuestionnaire,
    createQuestionnaire as createQuestionnaireRecord,
    updateQuestionnaire as updateQuestionnaireRecord,
    countActiveTraineeAccounts,
    countApprovedTraineeMemberships,
    countEligibleEnrollments,
    findQuestionnaireResponse,
    upsertQuestionnaireResponse,
    findOwnQuestionnaireResponse,
    findApprovedTraineeMembership,
    findEligibleTraineeEnrollment,
    findSubmittedQuestionnaireResponses,
    countSubmittedQuestionnaireResponses
} from "./questionnaire.repository.js";
import {
    questionnaireContent,
    questionnaireResponseInput
} from "./questionnaire.validation.js";
import { getCourse } from "../../courses/course.service.js";
import { requireTenantIdentityForWrite } from "../../auth/identityAuthorization.service.js";
import { recordAuditEvent } from "../../auditLogs/auditLog.service.js";
import { queueBusinessNotification } from "../../notifications/delivery/notificationDelivery.service.js";
import AppError from "../../../core/errors/AppError.js";

const eligibleStatuses = ["enrolled", "in_progress", "completed"];

/**
 * Creates the standard conflict error used by questionnaire and response
 * optimistic concurrency checks.
 *
 * @returns {AppError}
 */
const conflict = () =>
    new AppError(
        "This questionnaire or response changed. Reload before saving again.",
        409,
        "QUESTIONNAIRE_CONFLICT"
    );

/**
 * Ensures the current organization role can manage questionnaires.
 *
 * @param {object} context - Authenticated organization context.
 * @throws {AppError} When the role is not an administrator or trainer.
 */
function requireManager(context) {
    if (!["admin", "trainer"].includes(context.role)) {
        throw new AppError(
            "Questionnaire management permission is required.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }
}

/**
 * Records a questionnaire audit event in the caller's transaction.
 *
 * @param {object} context - Authenticated organization context.
 * @param {string} action - Questionnaire action.
 * @param {string|import("mongoose").Types.ObjectId} id
 * @param {import("mongoose").ClientSession} session
 * @returns {Promise<object>}
 */
function audit(context, action, id, session) {
    return recordAuditEvent({
        scope: "organization",
        organizationId: context.orgId,
        actor: {
            id: context.userId,
            type: "user",
            role: context.role
        },
        action: `questionnaire.${action}`,
        category: "assessments",
        description: `Trainer questionnaire ${action}.`,
        resource: {
            type: "questionnaire",
            id: String(id)
        },
        status: "success",
        severity: "info",
        session
    });
}

/**
 * Executes a callback in a MongoDB transaction.
 *
 * This is used for workflows that update multiple documents or coordinate
 * database writes with transactional audit and notification records.
 *
 * @template T
 * @param {(session: import("mongoose").ClientSession) => Promise<T>} callback
 * @returns {Promise<T>}
 */
async function transaction(callback) {
    const session = await mongoose.startSession();

    try {
        return await session.withTransaction(() => callback(session));
    } finally {
        await session.endSession();
    }
}

/**
 * Creates an explicit API projection for a questionnaire.
 *
 * Trainee projections deliberately omit assignment lists and manager-only
 * response counts.
 *
 * @param {object} item - Questionnaire document or lean object.
 * @param {string} role - Current organization role.
 * @param {object} [options]
 * @param {boolean} [options.detail=false] - Include question definitions.
 * @param {number} [options.submitted=0] - Submitted response count.
 * @returns {object}
 */
function projectQuestionnaire(
    item,
    role,
    { detail = false, submitted = 0 } = {}
) {
    return {
        id: String(item._id),
        title: item.title,
        description: item.description,
        status: item.status,
        revision: item.revision,
        opensAt: item.opensAt,
        closesAt: item.closesAt,
        publishedAt: item.publishedAt,
        createdAt: item.createdAt,
        ...(detail && {
            questions: item.questions
        }),
        ...(["admin", "trainer"].includes(role) && {
            assignedCount: item.assignedTrainees.length,
            submittedCount: submitted,
            ...(detail && {
                assignedTrainees: item.assignedTrainees.map(String)
            })
        })
    };
}

/**
 * Loads a questionnaire after verifying course access and trainee visibility.
 *
 * The organization and course constraints are always part of the lookup.
 * Trainees receive a not-found response for drafts and questionnaires that
 * were not assigned to them.
 *
 * @param {object} context - Authenticated organization and route context.
 * @returns {Promise<object>}
 * @throws {AppError} When the questionnaire is not accessible.
 */
async function getAccessibleQuestionnaire(context) {
    await getCourse(context);

    const item = await findQuestionnaire({
        _id: context.questionnaireId,
        org: context.orgId,
        course: context.courseId
    });

    if (
        !item ||
        (context.role === "trainee" &&
            (item.status === "draft" ||
                !item.assignedTrainees.some(
                    (id) => String(id) === String(context.userId)
                )))
    ) {
        throw new AppError(
            "Questionnaire not found.",
            404,
            "RESOURCE_NOT_FOUND"
        );
    }

    return item;
}

/**
 * Lists questionnaires belonging to a course.
 *
 * Trainees see only published or archived questionnaires assigned to them.
 * Manager response counts include submitted responses only.
 *
 * @param {object} context - Authenticated organization and route context.
 * @param {{page: number, limit: number}} pagination
 * @returns {Promise<{items: object[], pagination: object}>}
 */
export async function listQuestionnaires(context, pagination) {
    await getCourse(context);

    const { page, limit } = pagination;

    const filter = {
        org: context.orgId,
        course: context.courseId,
        ...(context.role === "trainee" && {
            status: { $in: ["published", "archived"] },
            assignedTrainees: context.userId
        })
    };

    const [items, total] = await Promise.all([
        findQuestionnaires(filter, pagination),
        countQuestionnaires(filter)
    ]);

    const counts =
        context.role === "trainee" || !items.length
            ? []
            : await countSubmittedResponsesByQuestionnaire(
                  context.orgId,
                  items.map((item) => item._id)
              );

    return {
        items: items.map((item) => {
            const submitted =
                counts.find((row) => String(row._id) === String(item._id))
                    ?.count ?? 0;

            return projectQuestionnaire(item, context.role, {
                submitted
            });
        }),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Retrieves a questionnaire visible to the current user.
 *
 * @param {object} context - Authenticated organization and route context.
 * @returns {Promise<object>}
 */
export async function getQuestionnaire(context) {
    const item = await getAccessibleQuestionnaire(context);

    return projectQuestionnaire(item, context.role, {
        detail: true
    });
}

/**
 * Creates a new questionnaire draft for a course.
 *
 * @param {object} context - Authenticated organization and route context.
 * @param {object} input - Validated questionnaire content.
 * @returns {Promise<object>}
 * @throws {AppError} When the course cannot accept a questionnaire.
 */
export async function createQuestionnaire(context, input) {
    requireManager(context);

    const course = await getCourse(context);

    if (["cancelled", "archived"].includes(course.status)) {
        throw new AppError(
            "This course cannot accept a new questionnaire.",
            409,
            "COURSE_NOT_EDITABLE"
        );
    }

    const content = questionnaireContent.parse(input);

    return transaction(async (session) => {
        const item = await createQuestionnaireRecord(
            {
                ...content,
                org: context.orgId,
                course: context.courseId,
                createdBy: context.userId
            },
            session
        );

        await audit(context, "created", item._id, session);

        return projectQuestionnaire(item, context.role, {
            detail: true
        });
    });
}

/**
 * Updates an existing questionnaire draft.
 *
 * Published and archived questionnaires cannot be edited. The expected
 * revision is included in the database filter so concurrent edits cannot
 * silently overwrite one another.
 *
 * @param {object} context - Authenticated organization and route context.
 * @param {object} input - Questionnaire content and expected revision.
 * @returns {Promise<object>}
 * @throws {AppError} When the course is not editable or revision conflicts.
 */
export async function updateQuestionnaire(
    context,
    { expectedRevision, ...input }
) {
    requireManager(context);

    await getAccessibleQuestionnaire(context);

    const course = await getCourse(context);

    if (["cancelled", "archived"].includes(course.status)) {
        throw new AppError(
            "This course cannot accept questionnaire edits.",
            409,
            "COURSE_NOT_EDITABLE"
        );
    }

    const content = questionnaireContent.parse(input);

    return transaction(async (session) => {
        const item = await updateQuestionnaireRecord(
            {
                _id: context.questionnaireId,
                org: context.orgId,
                course: context.courseId,
                status: "draft",
                revision: expectedRevision
            },
            {
                $set: content,
                $inc: { revision: 1 }
            },
            { session }
        );

        if (!item) throw conflict();

        await audit(context, "updated", item._id, session);

        return projectQuestionnaire(item, context.role, {
            detail: true
        });
    });
}

/**
 * Publishes a questionnaire and queues notifications for its assigned
 * trainees.
 *
 * Before publication, every assigned trainee must have an active platform
 * account, approved trainee membership and eligible course enrollment.
 * Publication and notification creation happen in one transaction.
 *
 * @param {object} context - Authenticated organization and route context.
 * @param {{expectedRevision: number}} input
 * @returns {Promise<object>}
 */
export async function publishQuestionnaire(context, { expectedRevision }) {
    requireManager(context);

    await getAccessibleQuestionnaire(context);

    const course = await getCourse(context);

    if (["cancelled", "archived"].includes(course.status)) {
        throw new AppError(
            "This course cannot publish a questionnaire.",
            409,
            "COURSE_NOT_EDITABLE"
        );
    }

    return transaction(async (session) => {
        const item = await findQuestionnaire(
            {
                _id: context.questionnaireId,
                org: context.orgId,
                course: context.courseId,
                status: "draft",
                revision: expectedRevision
            },
            session
        );

        if (!item) throw conflict();

        const traineeIds = item.assignedTrainees;

        if (!traineeIds.length) {
            throw new AppError(
                "Select at least one eligible trainee before publishing.",
                422,
                "QUESTIONNAIRE_ASSIGNMENTS_REQUIRED"
            );
        }

        const counts = await Promise.all([
            countActiveTraineeAccounts(traineeIds, session),
            countApprovedTraineeMemberships(context.orgId, traineeIds, session),
            countEligibleEnrollments(
                context.orgId,
                context.courseId,
                traineeIds,
                eligibleStatuses,
                session
            )
        ]);

        if (counts.some((count) => count !== traineeIds.length)) {
            throw new AppError(
                "Every assigned trainee must have an active account, approved membership and eligible course enrollment.",
                422,
                "QUESTIONNAIRE_ASSIGNEE_INVALID"
            );
        }

        if (item.closesAt && item.closesAt <= new Date()) {
            throw new AppError(
                "The questionnaire deadline has already passed.",
                409,
                "QUESTIONNAIRE_UNAVAILABLE"
            );
        }

        const updated = await updateQuestionnaireRecord(
            {
                _id: item._id,
                org: context.orgId,
                course: context.courseId,
                status: "draft",
                revision: expectedRevision
            },
            {
                $set: {
                    status: "published",
                    publishedAt: new Date()
                },
                $inc: { revision: 1 }
            },
            { session, runValidators: true }
        );

        if (!updated) throw conflict();

        for (const traineeId of traineeIds) {
            await queueBusinessNotification(
                {
                    eventKey: `questionnaire:${item._id}:published`,
                    recipient: traineeId,
                    org: context.orgId,
                    category: "learning",
                    title: "New trainer questionnaire",
                    message: item.title,
                    path: `/workspace/assessments?view=questionnaires&courseId=${context.courseId}&questionnaireId=${item._id}`,
                    sendEmail: true
                },
                { session }
            );
        }

        await audit(context, "published", item._id, session);

        return projectQuestionnaire(updated, context.role, {
            detail: true
        });
    });
}

/**
 * Archives a draft or published questionnaire.
 *
 * The questionnaire remains available for historical review. Archiving does
 * not delete existing responses.
 *
 * @param {object} context - Authenticated organization and route context.
 * @param {{expectedRevision: number}} input
 * @returns {Promise<object>}
 */
export async function archiveQuestionnaire(context, { expectedRevision }) {
    requireManager(context);

    await getAccessibleQuestionnaire(context);

    return transaction(async (session) => {
        const item = await updateQuestionnaireRecord(
            {
                _id: context.questionnaireId,
                org: context.orgId,
                course: context.courseId,
                status: { $in: ["draft", "published"] },
                revision: expectedRevision
            },
            {
                $set: { status: "archived" },
                $inc: { revision: 1 }
            },
            { session }
        );

        if (!item) throw conflict();

        await audit(context, "archived", item._id, session);

        return projectQuestionnaire(item, context.role, {
            detail: true
        });
    });
}

/**
 * Retrieves the authenticated trainee's own questionnaire response.
 *
 * @param {object} context - Authenticated organization and route context.
 * @returns {Promise<object|null>}
 */
export async function getOwnQuestionnaireResponse(context) {
    if (context.role !== "trainee") {
        throw new AppError(
            "Only trainees have a personal response.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }

    await getAccessibleQuestionnaire(context);

    return findOwnQuestionnaireResponse({
        org: context.orgId,
        questionnaire: context.questionnaireId,
        trainee: context.userId
    });
}

/**
 * Validates submitted answers against the immutable questionnaire definition.
 *
 * This check is intentionally performed in the service rather than relying
 * only on the request schema because valid answer values depend on the
 * stored question type and choice options.
 *
 * @param {object} questionnaire - Stored questionnaire.
 * @param {Array<object>} answers - Proposed answer list.
 * @param {boolean} submit - Whether this operation submits the response.
 * @throws {AppError} When an answer is invalid or required answers are missing.
 */
function validateAnswers(questionnaire, answers, submit) {
    const questionsById = new Map(
        questionnaire.questions.map((question) => [question.id, question])
    );

    for (const answer of answers) {
        const question = questionsById.get(answer.questionId);
        const value = answer.value;

        const invalidValue =
            !question ||
            (value !== null &&
                !(question.type === "text"
                    ? typeof value === "string"
                    : question.type === "single_choice"
                      ? typeof value === "string" &&
                        question.options.includes(value)
                      : Number.isInteger(value) && value >= 1 && value <= 5));

        if (invalidValue) {
            throw new AppError(
                "An answer does not match its questionnaire question.",
                422,
                "QUESTIONNAIRE_ANSWER_INVALID"
            );
        }
    }

    const missingRequiredAnswer =
        submit &&
        questionnaire.questions.some(
            (question) =>
                question.required &&
                !answers.some(
                    (answer) =>
                        answer.questionId === question.id &&
                        answer.value !== null &&
                        (typeof answer.value !== "string" ||
                            answer.value.trim().length > 0)
                )
        );

    if (missingRequiredAnswer) {
        throw new AppError(
            "Answer every required question before submitting.",
            422,
            "QUESTIONNAIRE_REQUIRED_ANSWER_MISSING"
        );
    }
}

/**
 * Saves a trainee's complete response or submits it.
 *
 * The questionnaire's hidden write counter serializes concurrent writes
 * against the questionnaire document. The response revision then protects
 * the trainee's response from stale updates. Submission and its audit and
 * notification records are committed together.
 *
 * @param {object} context - Authenticated organization and route context.
 * @param {object} input - Expected revision and complete answer list.
 * @param {{submit?: boolean}} [options]
 * @returns {Promise<object>}
 */
export async function writeQuestionnaireResponse(
    context,
    input,
    { submit = false } = {}
) {
    if (context.role !== "trainee") {
        throw new AppError(
            "Only assigned trainees can respond.",
            403,
            "RESOURCE_ACCESS_DENIED"
        );
    }

    await getAccessibleQuestionnaire(context);

    const { expectedRevision, answers } =
        questionnaireResponseInput.parse(input);

    try {
        return await transaction(async (session) => {
            await requireTenantIdentityForWrite(context.userId, session);

            const now = new Date();

            /*
             * This conditional update both checks the availability window and
             * serializes simultaneous writes without changing updatedAt.
             */
            const questionnaire = await updateQuestionnaireRecord(
                {
                    _id: context.questionnaireId,
                    org: context.orgId,
                    course: context.courseId,
                    assignedTrainees: context.userId,
                    status: "published",
                    $and: [
                        {
                            $or: [{ opensAt: null }, { opensAt: { $lte: now } }]
                        },
                        {
                            $or: [
                                { closesAt: null },
                                { closesAt: { $gt: now } }
                            ]
                        }
                    ]
                },
                {
                    $inc: { responseWriteRevision: 1 }
                },
                {
                    session,
                    timestamps: false
                }
            );

            if (!questionnaire) {
                throw new AppError(
                    "This questionnaire is closed, archived or outside its availability window.",
                    409,
                    "QUESTIONNAIRE_UNAVAILABLE"
                );
            }

            const [membership, enrollment] = await Promise.all([
                findApprovedTraineeMembership(
                    {
                        org: context.orgId,
                        user: context.userId,
                        role: "trainee",
                        status: "approved"
                    },
                    session
                ),
                findEligibleTraineeEnrollment(
                    {
                        org: context.orgId,
                        course: context.courseId,
                        trainee: context.userId,
                        status: { $in: eligibleStatuses }
                    },
                    session
                )
            ]);

            if (!membership || !enrollment) {
                throw new AppError(
                    "Eligible course enrollment is required.",
                    403,
                    "RESOURCE_ACCESS_DENIED"
                );
            }

            validateAnswers(questionnaire, answers, submit);

            const responseFilter = {
                org: context.orgId,
                questionnaire: context.questionnaireId,
                trainee: context.userId
            };

            const existing = await findQuestionnaireResponse(
                responseFilter,
                session
            );

            if (
                (existing?.revision ?? 0) !== expectedRevision ||
                existing?.status === "submitted"
            ) {
                throw conflict();
            }

            const updated = await upsertQuestionnaireResponse(
                {
                    ...responseFilter,
                    revision: expectedRevision,
                    status: "draft"
                },
                {
                    $set: {
                        answers,
                        status: submit ? "submitted" : "draft",
                        submittedAt: submit ? now : null
                    },
                    $inc: { revision: 1 },
                    $setOnInsert: {
                        course: context.courseId
                    }
                },
                {
                    session,
                    upsert: !existing
                }
            );

            if (!updated) throw conflict();

            if (submit) {
                await audit(
                    context,
                    "response_submitted",
                    questionnaire._id,
                    session
                );

                await queueBusinessNotification(
                    {
                        eventKey: `questionnaire:${questionnaire._id}:response:${updated._id}`,
                        recipient: questionnaire.createdBy,
                        org: context.orgId,
                        category: "learning",
                        title: "Questionnaire response received",
                        message: `A learner submitted a response to ${questionnaire.title}.`,
                        path: `/workspace/assessments?view=questionnaires&courseId=${context.courseId}&questionnaireId=${questionnaire._id}`,
                        sendEmail: true
                    },
                    { session }
                );
            }

            return updated;
        });
    } catch (error) {
        /*
         * A concurrent first-time response insert can win the unique index.
         * Convert that database-level race into the same public conflict
         * contract used by stale revision updates.
         */
        if (error.code === 11000) throw conflict();

        throw error;
    }
}

/**
 * Lists submitted questionnaire responses for managers.
 *
 * Draft responses are excluded from both the page query and the total count.
 * The summary is derived from the questionnaire's assigned trainees and the
 * number of submitted responses.
 *
 * @param {object} context - Authenticated organization and route context.
 * @param {{page: number, limit: number}} pagination
 * @returns {Promise<{items: object[], pagination: object, summary: object}>}
 */
export async function listQuestionnaireResponses(context, pagination) {
    requireManager(context);

    const questionnaire = await getAccessibleQuestionnaire(context);

    const filter = {
        org: context.orgId,
        questionnaire: context.questionnaireId,
        status: "submitted"
    };

    const [items, total] = await Promise.all([
        findSubmittedQuestionnaireResponses(filter, pagination),
        countSubmittedQuestionnaireResponses(filter)
    ]);

    const { page, limit } = pagination;

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        },
        summary: {
            assigned: questionnaire.assignedTrainees.length,
            submitted: total,
            pending: questionnaire.assignedTrainees.length - total
        }
    };
}
