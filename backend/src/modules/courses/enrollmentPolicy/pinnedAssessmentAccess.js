/**
 * @file pinnedAssessmentAccess.js
 * @module courses/enrollmentPolicy/pinnedAssessmentAccess.js
 * @description
 * Provides access checks for assessments pinned to a trainee's published
 * course curriculum version.
 *
 * A trainee's assessment access is determined by their enrollment's pinned
 * curriculum version, not by the course's latest editable curriculum.
 * This preserves the assessment requirements that applied when the trainee
 * was associated with that curriculum version.
 */

import Enrollment from "../../enrollments/enrollment.model.js";
import { CurriculumSnapshot } from "../curriculum/courseCurriculum.model.js";

/**
 * Determines whether an assessment belongs to a trainee's pinned curriculum.
 *
 * The function:
 * 1. Finds an active or completed enrollment scoped to the organization,
 *    course, and trainee.
 * 2. Reads the curriculum version pinned to that enrollment.
 * 3. Checks whether that immutable curriculum snapshot includes the
 *    requested assessment in its required assessments.
 *
 * An enrollment without a pinned curriculum version does not grant access
 * through this mechanism.
 *
 * @name isPinnedAssessment
 * @param {Object} params - Assessment access lookup parameters.
 * @param {string} params.orgId - Organization ID.
 * @param {string} params.courseId - Course ID.
 * @param {string} params.traineeId - Trainee user ID.
 * @param {string} params.assessmentId - Assessment ID to check.
 * @returns {Promise<boolean>} True when the assessment is required by the
 * trainee's pinned curriculum snapshot; otherwise false.
 */
export async function isPinnedAssessment({
    orgId,
    courseId,
    traineeId,
    assessmentId
}) {
    /*
     * Only enrollment states that represent an existing course relationship
     * are eligible for pinned-curriculum assessment access.
     *
     * The organization, course, and trainee constraints prevent an enrollment
     * from another tenant or course from being used for this decision.
     */
    const enrollment = await Enrollment.findOne({
        org: orgId,
        course: courseId,
        trainee: traineeId,
        status: {
            $in: ["enrolled", "in_progress", "completed"]
        }
    })
        .select("curriculumVersion")
        .lean();

    // No pinned curriculum means there is no snapshot-based access grant.
    if (!enrollment?.curriculumVersion) {
        return false;
    }

    /*
     * Check the immutable snapshot rather than the mutable curriculum draft.
     * This ensures assessment access follows the curriculum version assigned
     * to the trainee instead of changing when an administrator edits the
     * course's current curriculum.
     */
    return Boolean(
        await CurriculumSnapshot.exists({
            org: orgId,
            course: courseId,
            version: enrollment.curriculumVersion,
            requiredAssessments: assessmentId
        })
    );
}
