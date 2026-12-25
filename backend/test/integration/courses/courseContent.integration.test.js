import test, {
    after,
    before
} from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret-for-course-content";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret-for-course-content";

import {
    clearTestDatabase,
    startTestDatabase,
    stopTestDatabase
} from "../../helpers/database.js";
import Course from "../../../src/modules/courses/course.model.js";
import CourseMaterial from "../../../src/modules/courseMaterials/courseMaterial.model.js";
import Enrollment from "../../../src/modules/enrollments/enrollment.model.js";
import CourseCurriculum, {
    CurriculumSnapshot
} from "../../../src/modules/courses/curriculum/courseCurriculum.model.js";
import AuditLog from "../../../src/modules/auditLogs/auditLog.model.js";
import {
    publishCurriculum,
    saveCurriculum
} from "../../../src/modules/courses/curriculum/courseCurriculum.service.js";
import {
    createCourse,
    getCourseByTrainerAssignment
} from "../../../src/modules/courses/course.repository.js";
import {
    createCourseMaterial,
    getCourseMaterialById
} from "../../../src/modules/courseMaterials/courseMaterial.repository.js";
import {
    createEnrollment,
    getEnrollmentByCourseAndTrainee,
    updateEnrollment
} from "../../../src/modules/enrollments/enrollment.repository.js";


before(async () => {
    await startTestDatabase();
    await Promise.all([
        Course.init(),
        CourseMaterial.init(),
        Enrollment.init(),
        CourseCurriculum.init(),
        CurriculumSnapshot.init(),
        AuditLog.init()
    ]);
});


after(async () => {
    await stopTestDatabase();
});


test("persists a course, its material, and a trainee enrollment through repositories", async () => {
    await clearTestDatabase();

    const org = new mongoose.Types.ObjectId();
    const trainer = new mongoose.Types.ObjectId();
    const trainerProfile = new mongoose.Types.ObjectId();
    const assignment = new mongoose.Types.ObjectId();
    const requirement = new mongoose.Types.ObjectId();
    const trainee = new mongoose.Types.ObjectId();
    const courseData = {
        org,
        title: "Workplace Safety",
        trainer,
        trainerProfile,
        trainerAssignment: assignment,
        requirement,
        startDate: new Date("2026-06-01"),
        endDate: new Date("2026-06-02"),
        status: "published",
        createdBy: trainer
    };

    const course = await createCourse(courseData);
    const foundCourse = await getCourseByTrainerAssignment({
        orgId: org,
        trainerAssignmentId: assignment
    });

    assert.equal(String(foundCourse._id), String(course._id));
    assert.equal(foundCourse.status, "published");

    const material = await createCourseMaterial({
        org,
        course: course._id,
        title: "Safety handout",
        materialType: "pdf",
        file: {
            originalName: "handout.pdf",
            storageProvider: "cloudinary",
            storageKey: "raw:materials/handout.pdf",
            resourceType: "raw",
            mimeType: "application/pdf",
            size: 1024
        },
        uploadedBy: trainer
    });
    const foundMaterial = await getCourseMaterialById({
        orgId: org,
        courseId: course._id,
        materialId: material._id
    });

    assert.equal(String(foundMaterial.course), String(course._id));
    assert.equal(foundMaterial.file.mimeType, "application/pdf");

    const enrollment = await createEnrollment({
        org,
        course: course._id,
        trainee
    });
    const foundEnrollment = await getEnrollmentByCourseAndTrainee({
        orgId: org,
        courseId: course._id,
        traineeId: trainee
    });
    const updatedEnrollment = await updateEnrollment({
        orgId: org,
        enrollmentId: enrollment._id,
        expectedStatus: "enrolled",
        updates: { status: "in_progress" }
    });

    assert.equal(String(foundEnrollment._id), String(enrollment._id));
    assert.equal(updatedEnrollment.status, "in_progress");
    assert.equal(await Enrollment.countDocuments({ org, course: course._id }), 1);
});

const createCurriculumFixture = async () => {
    await clearTestDatabase();

    const orgId = new mongoose.Types.ObjectId();
    const courseId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const materialId = new mongoose.Types.ObjectId();
    await Course.collection.insertOne({
        _id: courseId,
        org: orgId,
        title: "Course integrity",
        trainer: adminId,
        trainerProfile: new mongoose.Types.ObjectId(),
        trainerAssignment: new mongoose.Types.ObjectId(),
        requirement: new mongoose.Types.ObjectId(),
        startDate: new Date("2026-06-01"),
        endDate: new Date("2026-06-02"),
        status: "published",
        createdBy: adminId,
        curriculumEnabled: false
    });
    await CourseMaterial.collection.insertOne({
        _id: materialId,
        org: orgId,
        course: courseId,
        title: "Integrity lesson",
        materialType: "pdf",
        file: {
            originalName: "lesson.pdf",
            storageProvider: "cloudinary",
            storageKey: "raw:integrity/lesson.pdf",
            mimeType: "application/pdf",
            size: 1024
        },
        uploadedBy: adminId,
        displayOrder: 0,
        status: "active"
    });

    return {
        context: {
            orgId: String(orgId),
            courseId: String(courseId),
            userId: String(adminId),
            role: "admin"
        },
        content: {
            sections: [
                {
                    id: "section",
                    title: "Foundations",
                    modules: [
                        {
                            id: "module",
                            title: "Practice",
                            lessons: [
                                {
                                    id: "lesson",
                                    title: "Integrity lesson",
                                    required: true,
                                    materials: [String(materialId)]
                                }
                            ]
                        }
                    ]
                }
            ],
            requiredAssessments: []
        }
    };
};

const failAuditAction = (t, action) => {
    const originalCreate = AuditLog.create.bind(AuditLog);
    t.mock.method(AuditLog, "create", async (documents, options) => {
        const event = Array.isArray(documents) ? documents[0] : documents;
        if (event.action === action) {
            throw new Error("Injected audit persistence failure.");
        }
        return originalCreate(documents, options);
    });
};

test("curriculum draft and its audit event roll back together", async (t) => {
    const { context, content } = await createCurriculumFixture();
    failAuditAction(t, "course.curriculum.saved");

    await assert.rejects(
        () => saveCurriculum(context, { expectedRevision: 0, content }),
        /Injected audit persistence failure/
    );

    assert.equal(
        await CourseCurriculum.countDocuments({
            org: context.orgId,
            course: context.courseId
        }),
        0
    );
    assert.equal(
        await AuditLog.countDocuments({ action: "course.curriculum.saved" }),
        0
    );
});

test("curriculum publication and its audit event roll back together", async (t) => {
    const { context, content } = await createCurriculumFixture();
    const draft = await saveCurriculum(context, {
        expectedRevision: 0,
        content
    });
    failAuditAction(t, "course.curriculum.published");

    await assert.rejects(
        () => publishCurriculum(context, draft.revision),
        /Injected audit persistence failure/
    );

    const persistedDraft = await CourseCurriculum.findOne({
        org: context.orgId,
        course: context.courseId
    }).lean();
    const course = await Course.findById(context.courseId).lean();
    assert.equal(persistedDraft.publishedVersion, 0);
    assert.equal(persistedDraft.revision, draft.revision);
    assert.equal(course.curriculumEnabled, false);
    assert.equal(
        await CurriculumSnapshot.countDocuments({
            org: context.orgId,
            course: context.courseId
        }),
        0
    );
    assert.equal(
        await AuditLog.countDocuments({ action: "course.curriculum.published" }),
        0
    );
});
