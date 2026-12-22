/**
 * @file questionnaire.repository.js
 * @module assessments/questionnaire/questionnaire.repository.js
 * @description Encapsulates database reads and writes for questionnaires and private learner responses.
 *
 * Repository for questionnaire and questionnaire-response persistence.
 *
 * This module owns database queries, aggregations and writes. It accepts
 * tenant-scoped filters from the service and supports MongoDB sessions so
 * multi-document workflows remain transactional.
 */

import mongoose from "mongoose";
import { Questionnaire, QuestionnaireResponse } from "./questionnaire.model.js";
import User from "../../auth/user.model.js";
import Enrollment from "../../enrollments/enrollment.model.js";
import OrganizationMembership from "../../organizationMemberships/organizationMembership.model.js";

/**
 * Lists questionnaires using bounded pagination.
 *
 * @param {object} filter - Tenant and visibility filter.
 * @param {{page: number, limit: number}} pagination - Pagination values.
 * @returns {Promise<Array<object>>}
 */
export function findQuestionnaires(filter, { page, limit }) {
    return Questionnaire.find(filter)
        .sort({ createdAt: -1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
}

/**
 * Counts questionnaires matching the supplied visibility filter.
 *
 * @param {object} filter - Tenant and visibility filter.
 * @returns {Promise<number>}
 */
export function countQuestionnaires(filter) {
    return Questionnaire.countDocuments(filter);
}

/**
 * Counts submitted responses for a group of questionnaires.
 *
 * Aggregation pipelines do not automatically cast string identifiers, so the
 * organization ID is converted explicitly before the query is executed.
 *
 * @param {string} orgId - Organization identifier.
 * @param {Array<string|import("mongoose").Types.ObjectId>} questionnaireIds
 * @returns {Promise<Array<{_id: import("mongoose").Types.ObjectId, count: number}>>}
 */
export function countSubmittedResponsesByQuestionnaire(
    orgId,
    questionnaireIds
) {
    return QuestionnaireResponse.aggregate([
        {
            $match: {
                org: new mongoose.Types.ObjectId(orgId),
                questionnaire: { $in: questionnaireIds },
                status: "submitted"
            }
        },
        {
            $group: {
                _id: "$questionnaire",
                count: { $sum: 1 }
            }
        }
    ]);
}

/**
 * Finds a questionnaire within its organization and course.
 *
 * @param {object} filter - Must include tenant, course and questionnaire IDs.
 * @param {import("mongoose").ClientSession} [session]
 * @returns {Promise<object|null>}
 */
export function findQuestionnaire(filter, session) {
    let query = Questionnaire.findOne(filter);

    if (session) query = query.session(session);

    return query.lean();
}

/**
 * Creates a questionnaire document.
 *
 * @param {object} data - Validated questionnaire data and ownership fields.
 * @param {import("mongoose").ClientSession} session
 * @returns {Promise<object>}
 */
export async function createQuestionnaire(data, session) {
    const [questionnaire] = await Questionnaire.create([data], { session });

    return questionnaire;
}

/**
 * Performs a conditional questionnaire update.
 *
 * The caller supplies status and revision conditions to enforce the
 * questionnaire lifecycle and optimistic concurrency rules.
 *
 * @param {object} filter - Conditional update filter.
 * @param {object} update - MongoDB update document.
 * @param {object} [options] - Mongoose update options.
 * @returns {Promise<object|null>}
 */
export function updateQuestionnaire(filter, update, options = {}) {
    return Questionnaire.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        runValidators: true,
        ...options
    }).lean();
}

/**
 * Counts active platform user accounts among the assigned trainee IDs.
 *
 * @param {Array<string|import("mongoose").Types.ObjectId>} traineeIds
 * @param {import("mongoose").ClientSession} session
 * @returns {Promise<number>}
 */
export function countActiveTraineeAccounts(traineeIds, session) {
    return User.countDocuments({
        _id: { $in: traineeIds },
        platformRole: "user",
        status: "active"
    }).session(session);
}

/**
 * Counts approved trainee memberships within one organization.
 *
 * @param {string} orgId
 * @param {Array<string|import("mongoose").Types.ObjectId>} traineeIds
 * @param {import("mongoose").ClientSession} session
 * @returns {Promise<number>}
 */
export function countApprovedTraineeMemberships(orgId, traineeIds, session) {
    return OrganizationMembership.countDocuments({
        org: orgId,
        user: { $in: traineeIds },
        role: "trainee",
        status: "approved"
    }).session(session);
}

/**
 * Counts eligible enrollments for the specified course and trainees.
 *
 * @param {string} orgId
 * @param {string} courseId
 * @param {Array<string|import("mongoose").Types.ObjectId>} traineeIds
 * @param {string[]} eligibleStatuses
 * @param {import("mongoose").ClientSession} session
 * @returns {Promise<number>}
 */
export function countEligibleEnrollments(
    orgId,
    courseId,
    traineeIds,
    eligibleStatuses,
    session
) {
    return Enrollment.countDocuments({
        org: orgId,
        course: courseId,
        trainee: { $in: traineeIds },
        status: { $in: eligibleStatuses }
    }).session(session);
}

/**
 * Finds a questionnaire response for one trainee.
 *
 * @param {object} filter - Tenant, questionnaire and trainee identifiers.
 * @param {import("mongoose").ClientSession} [session]
 * @returns {Promise<object|null>}
 */
export function findQuestionnaireResponse(filter, session) {
    let query = QuestionnaireResponse.findOne(filter);

    if (session) query = query.session(session);

    return query.lean();
}

/**
 * Creates or updates a trainee response using a conditional filter.
 *
 * The unique response index protects against concurrent first-time inserts.
 * The service handles duplicate-key errors and translates them to a
 * questionnaire conflict response.
 *
 * @param {object} filter - Tenant-scoped response filter.
 * @param {object} update - Response update document.
 * @param {object} options - Mongoose update options.
 * @returns {Promise<object|null>}
 */
export function upsertQuestionnaireResponse(filter, update, options = {}) {
    return QuestionnaireResponse.findOneAndUpdate(filter, update, {
        returnDocument: "after",
        runValidators: true,
        ...options
    })
        .select("-org -course -trainee")
        .lean();
}

/**
 * Finds an individual trainee response without exposing tenant or identity
 * fields that the trainee does not need in the response payload.
 *
 * @param {object} filter - Tenant, questionnaire and trainee identifiers.
 * @returns {Promise<object|null>}
 */
export function findOwnQuestionnaireResponse(filter) {
    return QuestionnaireResponse.findOne(filter)
        .select("-org -course -trainee")
        .lean();
}

/**
 * Checks whether a trainee still has an approved membership.
 *
 * @param {object} filter - Organization, user, role and membership status.
 * @param {import("mongoose").ClientSession} session
 * @returns {Promise<object|null>}
 */
export function findApprovedTraineeMembership(filter, session) {
    return OrganizationMembership.exists(filter).session(session);
}

/**
 * Checks whether a trainee has an eligible enrollment.
 *
 * @param {object} filter - Organization, course, trainee and status filter.
 * @param {import("mongoose").ClientSession} session
 * @returns {Promise<object|null>}
 */
export function findEligibleTraineeEnrollment(filter, session) {
    return Enrollment.exists(filter).session(session);
}

/**
 * Retrieves submitted questionnaire responses for manager review.
 *
 * Draft responses are excluded at the database query level.
 *
 * @param {object} filter - Tenant, questionnaire and submitted-status filter.
 * @param {{page: number, limit: number}} pagination
 * @returns {Promise<Array<object>>}
 */
export function findSubmittedQuestionnaireResponses(filter, { page, limit }) {
    return QuestionnaireResponse.find(filter)
        .select("-org -course")
        .populate("trainee", "firstName lastName")
        .sort({ submittedAt: -1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
}

/**
 * Counts submitted responses for manager reporting.
 *
 * @param {object} filter - Tenant, questionnaire and submitted-status filter.
 * @returns {Promise<number>}
 */
export function countSubmittedQuestionnaireResponses(filter) {
    return QuestionnaireResponse.countDocuments(filter);
}
