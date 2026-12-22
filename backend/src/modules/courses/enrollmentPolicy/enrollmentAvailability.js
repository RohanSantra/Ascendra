/**
 * @file enrollmentAvailability.js
 * @module courses/enrollmentPolicy/enrollmentAvailability.js
 * @description
 * Provides shared enrollment availability calculations and occupied-seat
 * aggregation for course enrollment policy workflows.
 *
 * This module centralizes the definition of an occupied enrollment and
 * ensures availability calculations use consistent rules across courses.
 */

import mongoose from "mongoose";

import Enrollment from "../../enrollments/enrollment.model.js";

/**
 * Enrollment statuses that consume a course seat.
 *
 * Cancelled, rejected, withdrawn, or otherwise inactive enrollments must
 * not contribute to occupied capacity unless the domain policy changes.
 *
 * @type {string[]}
 */
export const OCCUPIED_ENROLLMENT_STATUSES = [
    "enrolled",
    "in_progress",
    "completed"
];

/**
 * Describes the current enrollment availability of a course.
 *
 * Availability is derived from the course publication status, enrollment
 * setting, configured capacity, and current occupied-seat count.
 *
 * Evaluation order is intentional:
 * 1. A course that is not published is unavailable.
 * 2. A published course with enrollment disabled is closed.
 * 3. A course at or above its capacity is full.
 * 4. Otherwise, enrollment is open.
 *
 * A null capacity represents unlimited enrollment.
 *
 * @name describeEnrollmentAvailability
 * @param {Object} course - Course document or compatible course object.
 * @param {number} [occupiedSeats=0] - Number of enrollments occupying seats.
 * @returns {Object} Normalized enrollment availability information.
 * @returns {"unavailable"|"closed"|"full"|"open"} returns.state - Availability state.
 * @returns {number|null} returns.capacity - Maximum seats, or null if unlimited.
 * @returns {number} returns.occupiedSeats - Current occupied seats.
 * @returns {number|null} returns.remainingSeats - Remaining seats, or null if unlimited.
 * @returns {boolean} returns.enrollmentOpen - Whether enrollment is enabled.
 */
export function describeEnrollmentAvailability(course, occupiedSeats = 0) {
    const capacity = course.capacity ?? null;

    let state = "open";

    if (course.status !== "published") {
        state = "unavailable";
    } else if (course.enrollmentOpen === false) {
        state = "closed";
    } else if (capacity !== null && occupiedSeats >= capacity) {
        state = "full";
    }

    return {
        state,
        capacity,
        occupiedSeats,
        remainingSeats:
            capacity === null ? null : Math.max(0, capacity - occupiedSeats),
        enrollmentOpen: course.enrollmentOpen !== false
    };
}

/**
 * Aggregates occupied enrollment counts for multiple courses in an organization.
 *
 * The aggregation is tenant-scoped and considers only statuses defined by
 * OCCUPIED_ENROLLMENT_STATUSES. Returning a Map allows callers to retrieve
 * counts efficiently without issuing an individual count query per course.
 *
 * Courses with no occupied enrollments are omitted from the returned Map;
 * callers should treat a missing entry as zero.
 *
 * @name occupiedCourseSeats
 * @param {string} orgId - Organization ID used to restrict the aggregation.
 * @param {Object[]} courses - Courses whose occupied seats should be counted.
 * @param {Object} courses[]. _id - Course MongoDB identifier.
 * @returns {Promise<Map<string, number>>} Map of course IDs to occupied-seat counts.
 * @throws {mongoose.Error.CastError} If an organization or course ID is invalid.
 */
export async function occupiedCourseSeats(orgId, courses) {
    // Avoid an unnecessary database aggregation for an empty course collection.
    if (!courses.length) {
        return new Map();
    }

    const organizationObjectId = new mongoose.Types.ObjectId(orgId);

    const courseObjectIds = courses.map(
        (course) => new mongoose.Types.ObjectId(String(course._id))
    );

    /*
     * Match both organization and course IDs before grouping.
     * This prevents enrollments belonging to another tenant from contributing
     * to the requested course availability calculations.
     */
    const rows = await Enrollment.aggregate([
        {
            $match: {
                org: organizationObjectId,
                course: {
                    $in: courseObjectIds
                },
                status: {
                    $in: OCCUPIED_ENROLLMENT_STATUSES
                }
            }
        },
        {
            $group: {
                _id: "$course",
                count: {
                    $sum: 1
                }
            }
        }
    ]);

    return new Map(rows.map((row) => [String(row._id), row.count]));
}
