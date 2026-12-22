/**
 * @file calendarSources.service.js
 * Calendar Sources Service
 *
 * Builds a unified calendar feed from multiple organization-owned learning
 * resources without duplicating source dates into independently editable
 * calendar event records.
 *
 * Calendar sources:
 * - CalendarEvent: Manually created calendar events.
 * - Course: Course start and end dates.
 * - Assessment: Assessment opening and closing dates.
 * - Enrollment: Enrollment deadlines.
 *
 * Responsibilities:
 * - Determine which courses are visible to the current organization role.
 * - Restrict source records to courses accessible by the current user.
 * - Resolve trainee-specific curriculum assessment visibility.
 * - Project source timestamps into a common calendar event structure.
 * - Combine source collections through MongoDB aggregation unions.
 * - Apply a common sort, pagination, and count operation.
 *
 * Design decisions:
 * - Source timestamps remain owned by their original records.
 * - Generated calendar entries are read-only.
 * - The aggregation pipeline combines sources before pagination so that
 *   sorting, pagination, and total counts describe the same unified feed.
 * - Joined course data is projected narrowly to avoid exposing complete
 *   course documents through calendar responses.
 *
 * Tenant isolation:
 * Organization identifiers are applied to the source queries and
 * aggregation pipelines. Course visibility is further restricted by role.
 *
 * @module calendar/calendarSources.service.js
 * @description Role-aware unified calendar source aggregation.
 */

import mongoose from "mongoose";

import CalendarEvent from "./calendarEvent.model.js";
import Course from "../courses/course.model.js";
import Assessment from "../assessments/assessment/assessment.model.js";
import Enrollment from "../enrollments/enrollment.model.js";

import AppError from "../../core/errors/AppError.js";

import { CurriculumSnapshot } from "../courses/curriculum/courseCurriculum.model.js";

/**
 * Convert an identifier into a MongoDB ObjectId.
 *
 * Callers should supply validated identifiers. This helper normalizes
 * accepted identifiers before using them in aggregation filters.
 *
 * @param {string|mongoose.Types.ObjectId} id - Identifier to normalize.
 * @returns {mongoose.Types.ObjectId} MongoDB ObjectId.
 */
const oid = (id) => new mongoose.Types.ObjectId(String(id));

/**
 * Enrollment statuses that grant access to a course's learning resources.
 *
 * Completed enrollments remain eligible because learners may need to
 * revisit course information and historical learning resources.
 *
 * @type {string[]}
 */
export const activeEnrollments = ["enrolled", "in_progress", "completed"];

/**
 * Build the course visibility filter for the current organization role.
 *
 * Organization administrators can access courses belonging to their
 * organization.
 *
 * Trainers can access only courses assigned to their user identity.
 *
 * Trainees can access only courses for which they have an eligible
 * enrollment. The course must also be in a learner-visible lifecycle
 * status.
 *
 * Unsupported organization roles are rejected rather than receiving
 * an unrestricted course filter.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {string} context.orgId - Active organization identifier.
 * @param {string} context.userId - Authenticated user identifier.
 * @param {string} context.role - Organization membership role.
 * @returns {Promise<Object>} MongoDB course visibility filter.
 * @throws {AppError} When the role does not have organization learning access.
 */
export async function visibleCourseFilter(context) {
    const filter = {
        org: oid(context.orgId)
    };

    if (context.role === "trainer") {
        /*
         * Trainers see only courses assigned to them.
         */
        filter.trainer = oid(context.userId);
    } else if (context.role === "trainee") {
        /*
         * Resolve eligible course IDs from the trainee's enrollments.
         * The organization and user filters prevent cross-tenant or
         * cross-user enrollment visibility.
         */
        filter._id = {
            $in: await Enrollment.distinct("course", {
                org: context.orgId,
                trainee: context.userId,
                status: {
                    $in: activeEnrollments
                }
            })
        };

        filter.status = {
            $in: ["published", "ongoing", "completed"]
        };
    } else if (context.role !== "admin") {
        throw new AppError(
            "Organization learning access required.",
            403,
            "FORBIDDEN"
        );
    }

    return filter;
}

/**
 * Build the unified calendar aggregation pipeline.
 *
 * The pipeline begins with manually created calendar events and then
 * unions generated calendar entries from courses, assessments, and
 * enrollments.
 *
 * Generated entries use source timestamps directly. They are not copied
 * into CalendarEvent documents, avoiding independently editable
 * duplicates of dates that belong to another business resource.
 *
 * Role-specific visibility:
 * - Admin: Organization calendar events and organization courses.
 * - Trainer: Assigned courses and events visible to trainers.
 * - Trainee: Enrolled courses and events visible to trainees.
 *
 * Trainee assessment visibility additionally considers required
 * assessments from the curriculum snapshot associated with the trainee's
 * enrollment. This allows relevant archived assessments to remain visible
 * when they belong to the learner's pinned curriculum version.
 *
 * All source pipelines project a common calendar entry shape so the
 * resulting records can be sorted and paginated together.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {Object} [options] - Calendar source filters.
 * @param {string|Date} [options.from] - Inclusive range start.
 * @param {string|Date} [options.to] - Exclusive range end.
 * @param {string} [options.courseId] - Optional course filter.
 * @returns {Promise<Array<Object>>} MongoDB aggregation pipeline.
 */
export async function calendarPipeline(context, { from, to, courseId } = {}) {
    /*
     * Resolve the course set visible to this user before constructing
     * the source aggregation pipelines.
     */
    const courseFilter = await visibleCourseFilter(context);

    if (courseId) {
        /*
         * Intersect the requested course with the existing role visibility
         * filter. A requested course must not expand the user's access.
         */
        courseFilter._id = courseFilter._id
            ? {
                  $in: courseFilter._id.$in.filter(
                      (id) => String(id) === courseId
                  )
              }
            : oid(courseId);
    }

    const ids = await Course.distinct("_id", courseFilter);

    const org = oid(context.orgId);

    /*
     * Resolve required assessments from the curriculum snapshot attached
     * to each eligible trainee enrollment.
     *
     * Only curriculum snapshots matching both the enrollment's course
     * and curriculum version are considered.
     */
    const pinned =
        context.role === "trainee"
            ? await Enrollment.aggregate([
                  {
                      $match: {
                          org,
                          trainee: oid(context.userId),
                          course: { $in: ids },
                          curriculumVersion: { $ne: null },
                          status: { $in: activeEnrollments }
                      }
                  },
                  {
                      $lookup: {
                          from: CurriculumSnapshot.collection.name,
                          let: {
                              course: "$course",
                              version: "$curriculumVersion"
                          },
                          pipeline: [
                              {
                                  $match: {
                                      org,
                                      $expr: {
                                          $and: [
                                              {
                                                  $eq: ["$course", "$$course"]
                                              },
                                              {
                                                  $eq: ["$version", "$$version"]
                                              }
                                          ]
                                      }
                                  }
                              }
                          ],
                          as: "snapshot"
                      }
                  },
                  { $unwind: "$snapshot" },
                  { $unwind: "$snapshot.requiredAssessments" },
                  {
                      $group: {
                          _id: "$snapshot.requiredAssessments"
                      }
                  }
              ])
            : [];

    /*
     * Common course visibility constraint for generated course-related
     * calendar entries.
     */
    const courseMatch = {
        org,
        _id: { $in: ids },
        status: {
            $in: ["published", "ongoing", "completed"]
        }
    };

    /**
     * Create a projection stage that converts a source date into a
     * read-only calendar entry.
     *
     * The generated entry ID includes the source type, source document
     * identifier, and source date field so multiple dates belonging to
     * one source document remain distinguishable.
     *
     * @param {string} type - Calendar source type.
     * @param {Object|string} title - Aggregation expression for the title.
     * @param {Object|string} path - Aggregation expression for navigation.
     * @returns {Object} MongoDB projection stage.
     */
    const project = (type, title, path) => ({
        $project: {
            _id: {
                $concat: [
                    type + ":",
                    { $toString: "$_id" },
                    ":",
                    "$dates.field"
                ]
            },
            title,
            description: {
                $literal:
                    context.role === "trainee"
                        ? "This date follows your course schedule or assigned learning deadline."
                        : "This date follows the source record. Update the source to change it."
            },
            startsAt: "$dates.at",
            endsAt: "$dates.at",
            course: "$courseInfo",
            timeZone: { $literal: "UTC" },
            canManage: { $literal: false },
            category: { $literal: "deadline" },
            status: { $literal: "scheduled" },
            readOnly: { $literal: true },
            path,
            source: {
                type: { $literal: type },
                id: "$_id",
                field: "$dates.field",
                at: "$dates.at"
            }
        }
    });

    /**
     * Generate aggregation stages that expand selected source date fields
     * into individual calendar entries.
     *
     * The requested range is start-inclusive and end-exclusive.
     * Non-date or null source values are excluded.
     *
     * @param {Array<[string, string]>} fields - Source field and display label.
     * @returns {Array<Object>} MongoDB aggregation stages.
     */
    const dates = (fields) => [
        {
            $set: {
                dates: fields.map(([field, label]) => ({
                    field,
                    label,
                    at: "$" + field
                }))
            }
        },
        { $unwind: "$dates" },
        {
            $match: {
                "dates.at": {
                    $type: "date",
                    ...(from && { $gte: new Date(from) }),
                    ...(to && { $lt: new Date(to) })
                }
            }
        }
    ];

    /*
     * Course source:
     * Each course can contribute a start-date entry and an end-date entry.
     */
    const courses = [
        { $match: courseMatch },
        {
            $set: {
                courseInfo: {
                    _id: "$_id",
                    title: "$title"
                }
            }
        },
        ...dates([
            ["startDate", "Starts"],
            ["endDate", "Ends"]
        ]),
        project(
            "course",
            {
                $concat: ["$title", " · ", "$dates.label"]
            },
            {
                $concat: [
                    context.role === "trainee"
                        ? "/workspace/study/"
                        : "/workspace/courses/",
                    { $toString: "$_id" }
                ]
            }
        )
    ];

    /*
     * Assessment source:
     * Published assessments are visible to eligible users.
     *
     * Trainees can additionally see archived assessments that are pinned
     * as required assessments in their enrolled curriculum snapshot.
     */
    const assessments = [
        {
            $match: {
                org,
                course: { $in: ids },
                $or: [
                    { status: "published" },
                    {
                        status: "archived",
                        _id: {
                            $in: pinned.map((row) => row._id)
                        }
                    }
                ]
            }
        },
        {
            $lookup: {
                from: Course.collection.name,
                localField: "course",
                foreignField: "_id",
                as: "courseInfo"
            }
        },
        { $unwind: "$courseInfo" },
        ...dates([
            ["opensAt", "Opens"],
            ["closesAt", "Due"]
        ]),
        project(
            "assessment",
            {
                $concat: ["$title", " · ", "$dates.label"]
            },
            {
                $concat: [
                    context.role === "trainee"
                        ? "/workspace/assessments?courseId="
                        : "/workspace/assessments?courseId=",
                    { $toString: "$course" }
                ]
            }
        )
    ];

    /*
     * Enrollment source:
     * Only active enrollment records contribute deadline entries.
     * Trainees are restricted to their own enrollments.
     */
    const enrollments = [
        {
            $match: {
                org,
                course: { $in: ids },
                status: {
                    $in: ["enrolled", "in_progress"]
                },
                ...(context.role === "trainee" && {
                    trainee: oid(context.userId)
                })
            }
        },
        {
            $lookup: {
                from: Course.collection.name,
                localField: "course",
                foreignField: "_id",
                as: "courseInfo"
            }
        },
        { $unwind: "$courseInfo" },
        ...dates([["deadlineAt", "Enrollment deadline"]]),
        project(
            "enrollment",
            {
                $concat: ["$courseInfo.title", " · Enrollment deadline"]
            },
            {
                $concat: [
                    context.role === "trainee"
                        ? "/workspace/study/"
                        : "/workspace/courses/",
                    { $toString: "$course" }
                ]
            }
        )
    ];

    /*
     * Manually created calendar events.
     *
     * The overlap condition retains events that intersect the requested
     * calendar range, including events that begin before the range but
     * finish inside it.
     */
    const manual = {
        org,
        ...(courseId && {
            course: oid(courseId)
        }),
        ...(from && {
            endsAt: {
                $gte: new Date(from)
            }
        }),
        ...(to && {
            startsAt: {
                $lt: new Date(to)
            }
        })
    };

    /*
     * Apply audience and course visibility rules to manual events.
     *
     * Admins retain organization-wide visibility.
     * Trainers and trainees receive only their permitted event audiences
     * and course associations.
     */
    if (context.role === "trainee") {
        manual.$and = [
            {
                $or: [{ course: null }, { course: { $in: ids } }]
            },
            {
                audience: {
                    $in: ["everyone", "trainees"]
                }
            }
        ];
    } else if (context.role === "trainer") {
        manual.$and = [
            {
                $or: [
                    { course: { $in: ids } },
                    {
                        course: null,
                        audience: {
                            $in: ["everyone", "trainers"]
                        }
                    }
                ]
            }
        ];
    }

    /*
     * Begin with manually created events and join only the course fields
     * needed by the calendar response.
     *
     * The following union stages append the generated course,
     * assessment, and enrollment entries.
     */
    return [
        { $match: manual },
        {
            $lookup: {
                from: Course.collection.name,
                localField: "course",
                foreignField: "_id",
                as: "courseInfo"
            }
        },
        {
            $set: {
                canManage:
                    context.role === "admin"
                        ? { $ne: ["$status", "cancelled"] }
                        : context.role === "trainer"
                          ? {
                                $and: [
                                    { $in: ["$course", ids] },
                                    { $ne: ["$status", "cancelled"] }
                                ]
                            }
                          : { $literal: false },
                course: {
                    $ifNull: [
                        {
                            $arrayElemAt: ["$courseInfo", 0]
                        },
                        null
                    ]
                }
            }
        },
        { $unset: "courseInfo" },
        {
            $unionWith: {
                coll: Course.collection.name,
                pipeline: courses
            }
        },
        {
            $unionWith: {
                coll: Assessment.collection.name,
                pipeline: assessments
            }
        },
        {
            $unionWith: {
                coll: Enrollment.collection.name,
                pipeline: enrollments
            }
        }
    ];
}

/**
 * Retrieve a unified, paginated calendar feed.
 *
 * The aggregation pipeline combines manually created events and generated
 * source entries before sorting and pagination.
 *
 * A single $facet stage produces:
 * - items: The requested page of calendar entries.
 * - total: The total number of matching entries across all sources.
 *
 * The response projection intentionally returns only the course identifier
 * and title rather than the complete joined course document.
 *
 * @param {Object} context - Authenticated organization context.
 * @param {Object} query - Validated calendar listing query.
 * @param {number} query.page - Requested page number.
 * @param {number} query.limit - Maximum entries per page.
 * @returns {Promise<Object>} Calendar entries and pagination metadata.
 */
export async function listCalendarWithSources(context, query) {
    const pipeline = await calendarPipeline(context, query);

    const [result] = await CalendarEvent.aggregate([
        ...pipeline,
        {
            $sort: {
                startsAt: 1,
                _id: 1
            }
        },
        {
            $facet: {
                items: [
                    {
                        $skip: (query.page - 1) * query.limit
                    },
                    {
                        $limit: query.limit
                    },
                    /*
                     * Never return whole joined course records in a
                     * calendar projection.
                     */
                    {
                        $project: {
                            title: 1,
                            description: 1,
                            startsAt: 1,
                            endsAt: 1,
                            "course._id": 1,
                            "course.title": 1,
                            timeZone: 1,
                            category: 1,
                            status: 1,
                            readOnly: 1,
                            canManage: 1,
                            source: 1,
                            path: 1,
                            location: 1,
                            meetingUrl: 1,
                            reminderMinutes: 1,
                            revision: 1
                        }
                    }
                ],
                total: [{ $count: "value" }]
            }
        }
    ]);

    const total = result?.total[0]?.value ?? 0;

    return {
        items: result?.items ?? [],
        pagination: {
            page: query.page,
            limit: query.limit,
            total,
            totalPages: Math.ceil(total / query.limit)
        }
    };
}
