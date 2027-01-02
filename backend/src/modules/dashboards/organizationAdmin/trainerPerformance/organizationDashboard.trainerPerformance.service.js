/**
 * @file organizationDashboard.trainerPerformance.service.js
 * @module dashboards/organizationAdmin/trainerPerformance/organizationDashboard.trainerPerformance.service.js
 * @description Coordinates business workflows for organization trainer performance reporting.
 */

import {
    getTrainerAssignmentPerformance,
    getTrainerCoursePerformance
} from "./organizationDashboard.trainerPerformance.repository.js";

import { HTTP_STATUS, ERROR_CODES } from "../../../../core/constants/index.js";

import AppError from "../../../../core/errors/AppError.js";
import User from "../../../auth/user.model.js";

/**
 * @typedef {object} TrainerPerformanceRecord
 * @property {import("mongoose").Types.ObjectId} trainerId
 * @property {string} [trainerName]
 * @property {number} totalAssignments
 * @property {number} assigned
 * @property {number} inProgress
 * @property {number} completedAssignments
 * @property {number} cancelledAssignments
 * @property {number} totalCourses
 * @property {number} totalEnrollments
 * @property {number} completedEnrollments
 * @property {number | null} assignmentCompletionRate
 * @property {number | null} enrollmentCompletionRate
 */
/**
 * @typedef {{totalTrainers: number, totalAssignments: number, completedAssignments: number, totalCourses: number, totalEnrollments: number, completedEnrollments: number, assignmentCompletionRate: number | null, enrollmentCompletionRate: number | null}} TrainerPerformanceOverview
 */
/**
 * @typedef {{trainerId: import("mongoose").Types.ObjectId, totalAssignments: number, assigned: number, inProgress: number, completed: number, cancelled: number}} TrainerAssignmentStatistic
 * @typedef {{trainerId: import("mongoose").Types.ObjectId, totalCourses: number, totalEnrollments: number, completedEnrollments: number}} TrainerCourseStatistic
 */

/**
 * Creates a UTC reporting date range.
 *
 * @param {number} periodMonths - Number of months to include.
 * @returns {{startDate: Date, endDate: Date}} Reporting date range.
 */
const getReportingDateRange = (periodMonths) => {
    const now = new Date();

    const endDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
    );

    const startDate = new Date(
        Date.UTC(
            endDate.getUTCFullYear(),
            endDate.getUTCMonth() - periodMonths,
            1
        )
    );

    return {
        startDate,
        endDate
    };
};

/**
 * Combines assignment and course statistics by trainer.
 *
 * @param {TrainerAssignmentStatistic[]} assignmentRecords - Assignment statistics.
 * @param {TrainerCourseStatistic[]} courseRecords - Course statistics.
 * @returns {TrainerPerformanceRecord[]} Combined trainer performance.
 */
const combineTrainerPerformance = (assignmentRecords, courseRecords) => {
    const trainers = new Map();

    const createEmptyRecord = (trainerId) => ({
        trainerId,

        totalAssignments: 0,
        assigned: 0,
        inProgress: 0,
        completedAssignments: 0,
        cancelledAssignments: 0,

        totalCourses: 0,
        totalEnrollments: 0,
        completedEnrollments: 0,

        assignmentCompletionRate: null,
        enrollmentCompletionRate: null
    });

    for (const record of assignmentRecords) {
        trainers.set(String(record.trainerId), {
            ...createEmptyRecord(record.trainerId),

            totalAssignments: record.totalAssignments,
            assigned: record.assigned,
            inProgress: record.inProgress,
            completedAssignments: record.completed,
            cancelledAssignments: record.cancelled
        });
    }

    for (const record of courseRecords) {
        const key = String(record.trainerId);

        const existing =
            trainers.get(key) || createEmptyRecord(record.trainerId);

        existing.totalCourses = record.totalCourses;
        existing.totalEnrollments = record.totalEnrollments;
        existing.completedEnrollments = record.completedEnrollments;

        trainers.set(key, existing);
    }

    return Array.from(trainers.values())
        .map((trainer) => ({
            ...trainer,

            assignmentCompletionRate:
                trainer.totalAssignments > 0
                    ? Number(
                          (
                              (trainer.completedAssignments /
                                  trainer.totalAssignments) *
                              100
                          ).toFixed(2)
                      )
                    : null,

            enrollmentCompletionRate:
                trainer.totalEnrollments > 0
                    ? Number(
                          (
                              (trainer.completedEnrollments /
                                  trainer.totalEnrollments) *
                              100
                          ).toFixed(2)
                      )
                    : null
        }))
        .sort(
            (first, second) => second.totalAssignments - first.totalAssignments
        );
};

/**
 * Retrieves trainer workload and course performance statistics.
 *
 * @param {{orgId?: string, periodMonths?: number}} options - Reporting options.
 * @returns {Promise<{generatedAt: Date, period: {months: number, startDate: Date, endDate: Date}, overview: TrainerPerformanceOverview, trainers: TrainerPerformanceRecord[]}>} Trainer performance report.
 * @throws {AppError} If reporting options are invalid.
 */
export const getOrganizationTrainerPerformanceReport = async ({
    orgId,
    periodMonths = 12
}) => {
    if (!orgId) {
        throw new AppError(
            "Organisation context is required.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    if (
        !Number.isInteger(periodMonths) ||
        periodMonths < 1 ||
        periodMonths > 24
    ) {
        throw new AppError(
            "Reporting period must be between 1 and 24 months.",
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
        );
    }

    const { startDate, endDate } = getReportingDateRange(periodMonths);

    let assignmentRecords;
    let courseRecords;

    try {
        [assignmentRecords, courseRecords] = await Promise.all([
            getTrainerAssignmentPerformance({
                orgId,
                startDate,
                endDate
            }),

            getTrainerCoursePerformance({
                orgId,
                startDate,
                endDate
            })
        ]);
    } catch (error) {
        if (
            error instanceof Error &&
            [
                "A valid organisation ID is required.",
                "A valid reporting date range is required."
            ].includes(error.message)
        ) {
            throw new AppError(
                "A valid organisation reporting context is required.",
                HTTP_STATUS.BAD_REQUEST,
                ERROR_CODES.VALIDATION_ERROR
            );
        }

        throw error;
    }

    const trainers = combineTrainerPerformance(
        assignmentRecords,
        courseRecords
    );
    // IDs come from this organization's authorized aggregates. Only display
    // names are added; report tables need not expose raw account identifiers.
    if (trainers.length) {
        const people = await User.find({
            _id: { $in: trainers.map((trainer) => trainer.trainerId) }
        })
            .select("firstName lastName")
            .lean();
        const names = new Map(
            people.map((person) => [
                String(person._id),
                [person.firstName, person.lastName].filter(Boolean).join(" ")
            ])
        );
        for (const trainer of trainers)
            trainer.trainerName =
                names.get(String(trainer.trainerId)) ||
                "Trainer record unavailable";
    }

    /** @type {TrainerPerformanceOverview} */
    const overview = trainers.reduce(
        (summary, trainer) => {
            summary.totalTrainers += 1;
            summary.totalAssignments += trainer.totalAssignments;
            summary.completedAssignments += trainer.completedAssignments;
            summary.totalCourses += trainer.totalCourses;
            summary.totalEnrollments += trainer.totalEnrollments;
            summary.completedEnrollments += trainer.completedEnrollments;

            return summary;
        },
        {
            totalTrainers: 0,
            totalAssignments: 0,
            completedAssignments: 0,
            totalCourses: 0,
            totalEnrollments: 0,
            completedEnrollments: 0,
            assignmentCompletionRate: null,
            enrollmentCompletionRate: null
        }
    );

    overview.assignmentCompletionRate =
        overview.totalAssignments > 0
            ? Number(
                  (
                      (overview.completedAssignments /
                          overview.totalAssignments) *
                      100
                  ).toFixed(2)
              )
            : null;

    overview.enrollmentCompletionRate =
        overview.totalEnrollments > 0
            ? Number(
                  (
                      (overview.completedEnrollments /
                          overview.totalEnrollments) *
                      100
                  ).toFixed(2)
              )
            : null;

    return {
        generatedAt: new Date(),

        period: {
            months: periodMonths,
            startDate,
            endDate
        },

        overview,
        trainers
    };
};
