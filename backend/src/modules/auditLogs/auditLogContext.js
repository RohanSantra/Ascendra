/**
 * @file auditLogContext.js
 * Audit Log Context
 *
 * Provides read-time enrichment for audit records.
 *
 * Responsibilities:
 * - Populate missing actor names using current user records.
 * - Resolve organization resource references into navigation links.
 * - Resolve related member and course information.
 * - Provide contextual labels for audit-log detail responses.
 *
 * Historical-data policy:
 * Audit records preserve the actor and resource snapshots captured when
 * an event occurred. Current database records are used only as fallbacks
 * when additional context is needed for display.
 *
 * Security boundaries:
 * - Organization resource lookups are scoped by the event's organization.
 * - Member navigation links are created only after verifying organization
 *   membership.
 * - Platform audit records are handled separately from organization records.
 *
 * This module performs read-time enrichment only. It never modifies or
 * rewrites persisted audit records.
 * @module auditLogs/auditLogContext.js
 * @description Resolves actor and resource labels without leaking credentials into audit records.
 */

import mongoose from "mongoose";

import User from "../auth/user.model.js";

/**
 * Populate missing audit actor names.
 *
 * Historical actor snapshots take precedence over current user information.
 * Only records without an actorName are enriched, preventing a user's
 * current name from replacing the name captured when the event occurred.
 *
 * The database lookup is skipped when there are no events, MongoDB is
 * unavailable, or no valid actor identifiers require enrichment.
 *
 * @param {Array<Object>} events - Audit records to enrich.
 * @returns {Promise<Array<Object>>} Audit records with actor-name fallbacks.
 */
export async function populateAuditActors(events) {
    if (!events.length || mongoose.connection.readyState !== 1) return events;

    /*
     * Collect unique actor IDs only for records whose historical actor
     * name is missing. This avoids unnecessary database lookups and
     * duplicate IDs in the query.
     */
    const ids = [
        ...new Set(
            events
                .filter(
                    (event) =>
                        !event.actorName &&
                        mongoose.isValidObjectId(event.actorId)
                )
                .map((event) => String(event.actorId))
        )
    ];

    if (!ids.length) return events;

    /*
     * Retrieve only the fields needed to construct a display name.
     * Lean queries avoid the overhead of full Mongoose documents.
     */
    const users = await User.find({ _id: { $in: ids } })
        .select("firstName lastName")
        .lean();

    /*
     * Index names by user ID so enrichment does not require repeatedly
     * searching the returned user array.
     */
    const names = new Map(
        users.map((user) => [
            String(user._id),
            [user.firstName, user.lastName].filter(Boolean).join(" ")
        ])
    );

    /*
     * Return new event objects instead of mutating the supplied records.
     * Existing historical names always take precedence over current names.
     */
    return events.map((event) => ({
        ...event,
        actorName: event.actorName || names.get(String(event.actorId)) || null
    }));
}

/**
 * Maps audit resource types to their Mongoose model names and frontend
 * workspace navigation paths.
 *
 * The first array entry identifies the Mongoose model.
 * The second array entry identifies the corresponding workspace route.
 *
 * This central mapping avoids scattering resource-specific model and route
 * resolution logic throughout the context resolver.
 */
const resources = {
    trainer_eligibility: ["TrainerProfile", "trainer-approvals"],
    trainer_profile: ["TrainerProfile", "trainer-approvals"],
    questionnaire: ["Questionnaire", "assessments"],
    feedback: ["Feedback", "feedback"],
    announcement: ["Announcement", "announcements"],
    invitation: ["OrganizationInvitation", "invitations"],
    course: ["Course", "courses"],
    course_material: ["CourseMaterial", "course-materials"],
    material: ["CourseMaterial", "course-materials"],
    assessment: ["Assessment", "assessments"],
    assessment_attempt: ["AssessmentAttempt", "assessment-attempts"],
    enrollment: ["Enrollment", "enrollments"],
    learning_progress: ["LearningProgress", "learning-progress"],
    training_requirement: ["TrainingRequirement", "training-requirements"],
    trainer_assignment: ["TrainerAssignment", "assignments"],
    membership: ["OrganizationMembership", "members"],
    organization_membership: ["OrganizationMembership", "members"],
    competency_evidence: ["CompetencyEvidence", "competency-evidence"],
    certificate: ["Certificate", "certificates"]
};

/**
 * Resolve contextual information for an audit event.
 *
 * The resolver supplies frontend navigation links and display information
 * for related actors, resources, members, and courses.
 *
 * Platform events use platform-specific navigation paths and do not
 * participate in organization resource resolution.
 *
 * Organization resource queries are scoped by both resource ID and
 * organization ID. This prevents a resource from another organization
 * from being used to enrich the current audit event.
 *
 * Historical labels remain authoritative. The returned context provides
 * current-record fallbacks for presentation without rewriting audit data.
 *
 * @param {Object} event - Audit record to resolve.
 * @param {string} event.scope - Audit scope.
 * @param {string} [event.organizationId] - Owning organization ID.
 * @param {string} [event.actorId] - Actor identifier.
 * @param {string} [event.resourceType] - Resource type identifier.
 * @param {string} [event.resourceId] - Resource identifier.
 * @returns {Promise<Object>} Resolved audit context.
 */
export async function resolveAuditContext(event) {
    /*
     * Return a predictable context structure even when related records
     * cannot be resolved. The frontend can safely consume these fields.
     */
    const context = {
        actorHref: null,
        resourceHref: null,
        course: null,
        member: null,
        labelsSource: "Historical labels with current record fallbacks"
    };

    /*
     * Avoid database lookups when MongoDB is not connected.
     * The audit record can still be displayed using its stored snapshots.
     */
    if (mongoose.connection.readyState !== 1) return context;

    /*
     * Platform records are resolved using platform navigation paths.
     * They must not be treated as organization-owned resources.
     */
    if (event.scope === "platform") {
        if (event.resourceType === "organization")
            context.resourceHref = "/workspace/platform-organizations";

        if (event.resourceType === "user")
            context.resourceHref = "/workspace/platform-users";

        return context;
    }

    const org = event.organizationId;

    /*
     * Use the registered organization-membership model when available.
     * Membership verification is required before exposing member links.
     */
    const Membership = mongoose.models.OrganizationMembership;

    /*
     * Resolve the actor's organization member page only when an actual
     * membership exists for this organization and actor.
     */
    if (
        Membership &&
        mongoose.isValidObjectId(event.actorId) &&
        (await Membership.exists({ org, user: event.actorId }))
    )
        context.actorHref = `/workspace/members/${event.actorId}`;

    /*
     * Resolve the resource model and navigation configuration.
     * Unknown resource types or invalid resource IDs do not trigger queries.
     */
    const config = resources[event.resourceType];

    if (!config || !mongoose.isValidObjectId(event.resourceId)) return context;

    const Model = mongoose.models[config[0]];

    /*
     * Fetch the resource only within the event's organization.
     * Selecting a small set of fields keeps the lookup focused on
     * information needed for labels and related-resource resolution.
     */
    const record = Model
        ? await Model.findOne({ _id: event.resourceId, org })
              .select("title name course user trainee trainer requirement")
              .lean()
        : null;

    if (!record) return context;

    /*
     * Construct the resource navigation path from the central resource map.
     * Courses use a detail route, while other resources use their module path.
     */
    context.resourceHref = `/workspace/${config[1]}`;

    if (config[0] === "Course") context.resourceHref += `/${record._id}`;

    /*
     * Identify a related member when the resource references a user,
     * trainee, or trainer. The referenced user must still have a membership
     * in this organization before a member link is exposed.
     */
    const memberId = record.user || record.trainee || record.trainer;

    if (
        memberId &&
        Membership &&
        (await Membership.exists({ org, user: memberId }))
    ) {
        /*
         * Only retrieve the fields needed for the member display label.
         */
        const user = await User.findById(memberId)
            .select("firstName lastName")
            .lean();

        context.member = {
            id: String(memberId),
            name:
                [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
                "Member unavailable",
            href: `/workspace/members/${memberId}`
        };

        /*
         * Membership audit events should navigate directly to the
         * associated member rather than the general members listing.
         */
        if (config[0] === "OrganizationMembership")
            context.resourceHref = context.member.href;
    }

    /*
     * Determine the associated course.
     *
     * Course resources already identify themselves. Other resources may
     * reference a course through their course field.
     */
    let courseId = config[0] === "Course" ? record._id : record.course;

    /*
     * Trainer assignments may not store a course reference directly.
     * In that case, look up the course using its trainerAssignment reference,
     * while retaining the organization boundary.
     */
    if (
        !courseId &&
        config[0] === "TrainerAssignment" &&
        mongoose.models.Course
    ) {
        const course = await mongoose.models.Course.findOne({
            org,
            trainerAssignment: record._id
        })
            .select("_id")
            .lean();

        courseId = course?._id;
    }

    /*
     * Resolve the course display information only within the same
     * organization. This prevents cross-organization course references
     * from appearing in audit context.
     */
    if (courseId && mongoose.models.Course) {
        const course = await mongoose.models.Course.findOne({
            _id: courseId,
            org
        })
            .select("title")
            .lean();

        if (course)
            context.course = {
                id: String(course._id),
                title: course.title,
                href: `/workspace/courses/${course._id}`
            };
    }

    /*
     * Prefer the resource's own current title or name. When unavailable,
     * use the resolved course or member label as a presentation fallback.
     */
    context.resourceName =
        record.title ||
        record.name ||
        context.course?.title ||
        context.member?.name ||
        null;

    return context;
}
