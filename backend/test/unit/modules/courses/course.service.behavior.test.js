import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret-for-course-service";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret-for-course-service";

const { default: Course } =
    await import("../../../../src/modules/courses/course.model.js");
const { default: User } =
    await import("../../../../src/modules/auth/user.model.js");
const { default: TrainerAssignment } =
    await import("../../../../src/modules/trainerAssignments/trainerAssignment.model.js");
const { default: OrganizationMembership } =
    await import("../../../../src/modules/organizationMemberships/organizationMembership.model.js");
const { default: TrainerProfile } =
    await import("../../../../src/modules/trainerProfiles/trainerProfile.model.js");
const { default: Enrollment } =
    await import("../../../../src/modules/enrollments/enrollment.model.js");
const { default: CourseEnrollmentInvitation } =
    await import("../../../../src/modules/enrollments/courseEnrollmentInvitation.model.js");
const { default: CourseEnrollmentRequest } =
    await import("../../../../src/modules/enrollments/courseEnrollmentRequest.model.js");
const { default: AuditLog } =
    await import("../../../../src/modules/auditLogs/auditLog.model.js");
const {
    createCourse,
    getCourse,
    listCourses,
    editCourse,
    transitionCourseStatus
} = await import("../../../../src/modules/courses/course.service.js");

const orgId = "507f1f77bcf86cd799439011";
const userId = "507f1f77bcf86cd799439012";
const courseId = "507f1f77bcf86cd799439013";
const assignmentId = "507f1f77bcf86cd799439014";

const query = (result) => ({
    select() {
        return this;
    },
    session() {
        return this;
    },
    populate() {
        return this;
    },
    lean() {
        return Promise.resolve(result);
    }
});

const mockApprovedTrainerContext = (t, { approvedProfile = true } = {}) => {
    t.mock.method(User, "findOne", () => query({ _id: userId }));
    t.mock.method(OrganizationMembership, "findOne", () =>
        query({ _id: "membership-1" })
    );
    t.mock.method(TrainerProfile, "findOne", () =>
        query(approvedProfile ? { _id: "profile-1" } : null)
    );
};

const courseRecord = (overrides = {}) => ({
    _id: courseId,
    org: orgId,
    trainer: userId,
    trainerProfile: "profile-1",
    status: "draft",
    startDate: new Date("2026-06-01"),
    endDate: new Date("2026-06-02"),
    ...overrides
});

const mockLifecycleTransaction = (t) => {
    t.mock.method(mongoose, "startSession", async () => ({
        withTransaction: async (operation) => operation(),
        endSession: async () => {}
    }));
    t.mock.method(AuditLog, "create", async (payload) => {
        const document = Array.isArray(payload) ? payload[0] : payload;
        const event = { ...document, _id: new mongoose.Types.ObjectId() };
        const saved = { ...event, toObject: () => event };
        return Array.isArray(payload) ? [saved] : saved;
    });
};

test("creates a draft course from the requester's active trainer assignment", async (t) => {
    const assignment = {
        _id: assignmentId,
        trainer: userId,
        trainerProfile: "profile-1",
        requirement: "requirement-1",
        status: "assigned"
    };
    const created = { _id: courseId, status: "draft" };
    t.mock.method(TrainerAssignment, "findOne", () => query(assignment));
    t.mock.method(Course, "findOne", () => query(null));
    mockApprovedTrainerContext(t);
    t.mock.method(Course.prototype, "save", async function () {
        this._id = courseId;
        return created;
    });

    const result = await createCourse({
        orgId,
        trainerAssignmentId: assignmentId,
        title: "Workplace Safety",
        startDate: "2026-06-01",
        endDate: "2026-06-03",
        createdBy: userId
    });

    assert.equal(result, created);
});

test("revalidates the trainer profile before course creation", async (t) => {
    t.mock.method(TrainerAssignment, "findOne", () =>
        query({
            _id: assignmentId,
            trainer: userId,
            trainerProfile: "profile-1",
            status: "assigned"
        })
    );
    mockApprovedTrainerContext(t, { approvedProfile: false });
    let checkedForDuplicate = false;
    t.mock.method(Course, "findOne", () => {
        checkedForDuplicate = true;
        return query(null);
    });

    await assert.rejects(
        () =>
            createCourse({
                orgId,
                trainerAssignmentId: assignmentId,
                title: "Workplace Safety",
                startDate: "2026-06-01",
                endDate: "2026-06-03",
                createdBy: userId
            }),
        (error) =>
            error.statusCode === 403 && error.code === "RESOURCE_ACCESS_DENIED"
    );
    assert.equal(checkedForDuplicate, false);
});

test("rejects duplicate or inactive assignment courses with controlled conflicts", async (t) => {
    t.mock.method(TrainerAssignment, "findOne", () =>
        query({
            _id: assignmentId,
            trainer: userId,
            status: "completed"
        })
    );

    await assert.rejects(
        () =>
            createCourse({
                orgId,
                trainerAssignmentId: assignmentId,
                title: "Workplace Safety",
                startDate: "2026-06-01",
                endDate: "2026-06-03",
                createdBy: userId
            }),
        (error) => error.statusCode === 409
    );
});

test("allows an owner to retrieve a course and rejects another trainer", async (t) => {
    t.mock.method(Course, "findOne", () => query(courseRecord()));

    assert.equal(
        await getCourse({ orgId, courseId, userId, role: "trainer" }).then(
            (result) => result._id
        ),
        courseId
    );
    await assert.rejects(
        () =>
            getCourse({
                orgId,
                courseId,
                userId: "507f1f77bcf86cd799439099",
                role: "trainer"
            }),
        (error) => error.statusCode === 403
    );
});

test("checks trainee membership and enrollment before returning available courses", async (t) => {
    const publishedCourse = courseRecord({ status: "published" });
    const membershipFind = t.mock.method(
        OrganizationMembership,
        "findOne",
        () => ({ lean: async () => ({ status: "approved" }) })
    );
    const enrollmentFind = t.mock.method(Enrollment, "findOne", () => ({
        lean: async () => ({ status: "enrolled" })
    }));
    t.mock.method(Course, "findOne", () => query(publishedCourse));

    const result = await getCourse({
        orgId,
        courseId,
        userId,
        role: "trainee"
    });

    assert.equal(result, publishedCourse);
    assert.deepEqual(membershipFind.mock.calls[0].arguments[0], {
        org: orgId,
        user: userId,
        role: "trainee",
        status: "approved",
        endedAt: null
    });
    assert.deepEqual(enrollmentFind.mock.calls[0].arguments[0].status.$in, [
        "enrolled",
        "in_progress",
        "completed"
    ]);
});

test("applies role-specific course listing filters and rejects unsupported roles", async (t) => {
    let capturedFilter;
    t.mock.method(Course, "find", (filter) => {
        capturedFilter = filter;
        return {
            sort() {
                return this;
            },
            skip() {
                return this;
            },
            limit() {
                return this;
            },
            populate() {
                return this;
            },
            lean: async () => []
        };
    });
    t.mock.method(Course, "countDocuments", async () => 0);

    await listCourses({
        orgId,
        userId,
        role: "trainer",
        filters: { status: "ongoing" }
    });
    assert.deepEqual(capturedFilter, {
        org: orgId,
        status: "ongoing",
        trainer: userId
    });

    await listCourses({
        orgId,
        userId,
        role: "admin",
        filters: { status: "draft" }
    });
    assert.deepEqual(capturedFilter, { org: orgId, status: "draft" });

    await assert.rejects(
        () => listCourses({ orgId, userId, role: "unknown" }),
        (error) => error.statusCode === 403
    );
});

test("restricts trainee course listings to published courses", async (t) => {
    let capturedFilter;
    t.mock.method(OrganizationMembership, "findOne", () => ({
        lean: async () => ({ status: "approved" })
    }));
    t.mock.method(CourseEnrollmentInvitation, "find", () => ({
        select() {
            return this;
        },
        lean: async () => []
    }));
    t.mock.method(CourseEnrollmentRequest, "find", () => ({
        select() {
            return this;
        },
        lean: async () => []
    }));
    t.mock.method(Enrollment, "find", () => ({
        select() {
            return this;
        },
        lean: async () => []
    }));
    t.mock.method(Course, "find", (filter) => {
        capturedFilter = filter;
        return {
            sort() {
                return this;
            },
            skip() {
                return this;
            },
            limit() {
                return this;
            },
            populate() {
                return this;
            },
            lean: async () => []
        };
    });
    t.mock.method(Course, "countDocuments", async () => 0);

    await listCourses({
        orgId,
        userId,
        role: "trainee",
        filters: { status: "cancelled" }
    });

    assert.deepEqual(capturedFilter, {
        org: orgId,
        status: "published",
        $or: [
            { enrollmentMode: { $ne: "invitation_only" } },
            { _id: { $in: [] } }
        ]
    });
});

test("edits draft course metadata and rejects invalid date ranges", async (t) => {
    t.mock.method(Course, "findOne", () => query(courseRecord()));
    let captured;
    t.mock.method(Course, "findOneAndUpdate", (...args) => {
        captured = args;
        return Promise.resolve({ _id: courseId, title: "Updated" });
    });

    const updated = await editCourse({
        orgId,
        courseId,
        userId,
        role: "trainer",
        updates: { title: "Updated", startDate: "2026-06-01" }
    });

    assert.equal(updated.title, "Updated");
    assert.equal(captured[1].$set.title, "Updated");
    assert.ok(captured[1].$set.startDate instanceof Date);

    await assert.rejects(
        () =>
            editCourse({
                orgId,
                courseId,
                userId,
                role: "trainer",
                updates: { startDate: "2026-06-04" }
            }),
        (error) => error.statusCode === 400
    );
});

test("transitions course lifecycle and rejects unsupported transitions", async (t) => {
    mockLifecycleTransaction(t);
    t.mock.method(Course, "findOne", () => query(courseRecord()));
    t.mock.method(Course, "findOneAndUpdate", async (_filter, update) => ({
        ...courseRecord(),
        status: update.$set.status
    }));

    const published = await transitionCourseStatus({
        orgId,
        courseId,
        userId,
        role: "trainer",
        status: "published"
    });
    assert.equal(published.status, "published");

    await assert.rejects(
        () =>
            transitionCourseStatus({
                orgId,
                courseId,
                userId,
                role: "trainer",
                status: "completed"
            }),
        (error) => error.statusCode === 409
    );
});

test("restores a course to its recorded non-published state", async (t) => {
    mockLifecycleTransaction(t);
    const archived = courseRecord({
        status: "archived",
        archivedFromStatus: "cancelled"
    });
    t.mock.method(Course, "findOne", () => query(archived));
    let update;
    t.mock.method(Course, "findOneAndUpdate", async (_filter, payload) => {
        update = payload.$set;
        return { ...archived, ...payload.$set };
    });

    const restored = await transitionCourseStatus({
        orgId,
        courseId,
        userId,
        role: "admin",
        status: "cancelled"
    });

    assert.equal(restored.status, "cancelled");
    assert.equal(update.archivedFromStatus, null);
});

test("records a course's completed state when archiving", async (t) => {
    mockLifecycleTransaction(t);
    const completed = courseRecord({ status: "completed" });
    t.mock.method(Course, "findOne", () => query(completed));
    let update;
    t.mock.method(Course, "findOneAndUpdate", async (_filter, payload) => {
        update = payload.$set;
        return { ...completed, ...payload.$set };
    });

    const archived = await transitionCourseStatus({
        orgId,
        courseId,
        userId,
        role: "admin",
        status: "archived"
    });

    assert.equal(archived.status, "archived");
    assert.equal(update.archivedFromStatus, "completed");
});

test("does not restore legacy archived courses without a recorded prior state", async (t) => {
    mockLifecycleTransaction(t);
    t.mock.method(Course, "findOne", () =>
        query(courseRecord({ status: "archived", archivedFromStatus: null }))
    );
    let updated = false;
    t.mock.method(Course, "findOneAndUpdate", async () => {
        updated = true;
        return courseRecord();
    });

    await assert.rejects(
        () =>
            transitionCourseStatus({
                orgId,
                courseId,
                userId,
                role: "admin",
                status: "published"
            }),
        (error) => error.statusCode === 409
    );
    for (const status of ["completed", "cancelled"]) {
        await assert.rejects(
            () =>
                transitionCourseStatus({
                    orgId,
                    courseId,
                    userId,
                    role: "admin",
                    status
                }),
            (error) => error.statusCode === 409
        );
    }
    assert.equal(updated, false);
});
