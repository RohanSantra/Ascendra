import nodemailer from "nodemailer";
import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { startTestDatabase, clearTestDatabase, stopTestDatabase } from "../../helpers/database.js";
import Course from "../../../src/modules/courses/course.model.js";
import CourseMaterial from "../../../src/modules/courseMaterials/courseMaterial.model.js";
import Announcement from "../../../src/modules/announcements/announcement.model.js";
import CompetencyEvidence from "../../../src/modules/competencyEvidence/submissions/competencyEvidence.model.js";
import Enrollment from "../../../src/modules/enrollments/enrollment.model.js";
import User from "../../../src/modules/auth/user.model.js";
import Organization from "../../../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../../../src/modules/organizationMemberships/organizationMembership.model.js";
import LearningProgress from "../../../src/modules/learningProgress/learningProgress.model.js";
import AssessmentAttempt from "../../../src/modules/assessments/assessmentAttempt/assessmentAttempt.model.js";
import CourseCurriculum, { CurriculumSnapshot } from "../../../src/modules/courses/curriculum/courseCurriculum.model.js";
import Certificate from "../../../src/modules/certifications/certificate.model.js";
import SupportCase, { CaseMessage } from "../../../src/modules/support/supportCase.model.js";
import NotificationDelivery from "../../../src/modules/notifications/delivery/notificationDelivery.model.js";
import Notification from "../../../src/modules/notifications/notification.model.js";
import CalendarEvent from "../../../src/modules/calendar/calendarEvent.model.js";
import app from "../../../src/app.js";
import Session from "../../../src/modules/sessions/session.model.js";
import AuditLog from "../../../src/modules/auditLogs/auditLog.model.js";
import PlatformSettings from "../../../src/modules/settings/platformSettings.model.js";
import { generateAccessToken } from "../../../src/modules/auth/auth.utils.js";
import { administerUser, listPlatformUsers } from "../../../src/modules/users/administration/userAdministration.service.js";
import { createAssessment, getAssessment } from "../../../src/modules/assessments/assessment/assessment.service.js";
import { startAssessmentAttempt, getAssessmentAttempt, saveAssessmentAnswers, submitAssessmentAttempt } from "../../../src/modules/assessments/assessmentAttempt/assessmentAttempt.service.js";
import Assessment from "../../../src/modules/assessments/assessment/assessment.model.js";
import { requestContext } from "../../../src/core/runtime/requestContext.js";
import { archiveCourseMaterialRecord } from "../../../src/modules/courseMaterials/courseMaterial.service.js";
import { getCurriculum, saveCurriculum, publishCurriculum } from "../../../src/modules/courses/curriculum/courseCurriculum.service.js";
import { getCompletion } from "../../../src/modules/courses/completion/courseCompletion.service.js";
import { createCourseEnrollment } from "../../../src/modules/enrollments/enrollment.service.js";
import { calculatePlaybackProgress } from "../../../src/modules/learningProgress/playbackProgress.js";
import { updateMaterialProgress } from "../../../src/modules/learningProgress/learningProgress.service.js";
import {
    issueCertificate,
    listCertificates,
    revokeCertificate,
    verifyCertificate
} from "../../../src/modules/certifications/certificate.service.js";
import { submitCase, caseDetail, replyToCase, updateCase, attachToCase, loadCase, escalateCase } from "../../../src/modules/support/supportCase.service.js";
import { saveEvent, listEvents, cancelEvent, queueCalendarReminders } from "../../../src/modules/calendar/calendarEvent.service.js";
import { queueBusinessNotification, processNotificationOutbox } from "../../../src/modules/notifications/delivery/notificationDelivery.service.js";
import { learningAnalytics, platformOperationsAnalytics } from "../../../src/modules/dashboards/learningAnalytics/learningAnalytics.service.js";
import { queueDeadlineReminders } from "../../../src/modules/calendar/reminders/deadlineReminder.service.js";
import { processNotificationFanout } from "../../../src/modules/notifications/fanout/notificationFanout.service.js";
import { NotificationFanout } from "../../../src/modules/notifications/fanout/notificationFanout.model.js";
import { eligibleHandlers, confidentialRoutingQueue, configureConfidentialHandlers } from "../../../src/modules/support/administration/caseAdministration.service.js";
import { notifyHandlers } from "../../../src/modules/support/shared/supportCase.notification.service.js";

let server, baseUrl;
const originalCreateTransport = nodemailer.createTransport;
before(async () => {
    nodemailer.createTransport = () => ({ sendMail: async ({ to }) => ({ accepted: [to] }) });
    await startTestDatabase();
    await Promise.all(Object.values(mongoose.models).map((Model) => Model.init()));
    await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(clearTestDatabase);
after(async () => {
    nodemailer.createTransport = originalCreateTransport;
    if (server) await new Promise((resolve) => server.close(resolve));
    await stopTestDatabase();
});
function request(_app) {
    const endpoint = (method, path) => {
        const headers = {}; let body;
        const chain = {
            set(name, value) { headers[name] = value; return chain; },
            send(value) { body = JSON.stringify(value); headers["Content-Type"] = "application/json"; return chain; },
            async expect(status) {
                const response = await fetch(`${baseUrl}${path}`, { method, headers, body });
                const contentType = response.headers.get("content-type") ?? "";
                const data = contentType.includes("application/json") ? await response.json() : Buffer.from(await response.arrayBuffer());
                assert.equal(response.status, status, JSON.stringify(data));
                return { body: data, headers: Object.fromEntries(response.headers) };
            }
        }; return chain;
    };
    return { get: (path) => endpoint("GET", path), post: (path) => endpoint("POST", path), patch: (path) => endpoint("PATCH", path), put: (path) => endpoint("PUT", path) };
}
const oid = () => new mongoose.Types.ObjectId();
async function token(userId) {
    const sessionId = oid();
    await Session.collection.insertOne({ _id: sessionId, user: userId, refreshTokenHash: String(sessionId), isActive: true, revokedAt: null, expiresAt: new Date(Date.now() + 3600000) });
    return generateAccessToken({ userId: String(userId), sessionId: String(sessionId) });
}
async function fixture() {
    const org = oid(), otherOrg = oid(), trainer = oid(), trainee = oid(), admin = oid(), platform = oid(), platformOther = oid(), course = oid(), material = oid();
    await Organization.collection.insertMany([{ _id: org, slug: "training-organization", name: "Training Organization", status: "active" }, { _id: otherOrg, slug: "other-organization", name: "Other Organization", status: "active" }]);
    await User.collection.insertMany([
        { _id: trainer, firstName: "Course", lastName: "Trainer", email: "trainer@example.test", status: "active", platformRole: "user" },
        { _id: trainee, firstName: "Learning", lastName: "Person", email: "learner@example.test", status: "active", platformRole: "user" },
        { _id: admin, firstName: "Organization", lastName: "Admin", email: "admin@example.test", status: "active", platformRole: "user" },
        { _id: platform, firstName: "Restricted", lastName: "Handler", email: "security@example.test", status: "active", platformRole: "platform_admin", platformPermissions: ["confidential_cases"] },
        { _id: platformOther, firstName: "Ordinary", lastName: "Platform", email: "platform@example.test", status: "active", platformRole: "platform_admin", platformPermissions: [] }
    ]);
    await OrganizationMembership.collection.insertMany([
        { org, user: trainer, role: "trainer", status: "approved" }, { org, user: trainee, role: "trainee", status: "approved" }, { org, user: admin, role: "admin", status: "approved" }
    ]);
    await Course.collection.insertOne({ _id: course, org, trainer, title: "Structured training", status: "published", trainerAssignment: oid() });
    await CourseMaterial.collection.insertOne({ _id: material, org, course, title: "Study material", status: "active", materialType: "pdf", file: { durationSeconds: null } });
    await Enrollment.collection.insertOne({ org, course, trainee, status: "enrolled", curriculumVersion: null, completedAt: null, enrolledAt: new Date() });
    const manage = { orgId: String(org), courseId: String(course), userId: String(trainer), role: "trainer" };
    const learn = { ...manage, userId: String(trainee), role: "trainee" };
    const organizationAdmin = { ...manage, userId: String(admin), role: "admin" };
    const content = { sections: [{ id: "subject", title: "Subject", modules: [{ id: "module", title: "Module", lessons: [{ id: "lesson", title: "Lesson", description: "", required: true, materials: [String(material)] }] }] }], requiredAssessments: [] };
    return { org, otherOrg, trainer, trainee, admin, platform, platformOther, course, material, manage, learn, organizationAdmin, content };
}

test("curriculum publication pins learner version and protects history during reordering", async () => {
    const f = await fixture();
    const draft = await saveCurriculum(f.manage, { expectedRevision: 0, content: f.content });
    const snapshot = await publishCurriculum(f.manage, draft.revision);
    assert.equal(snapshot.version, 1);
    assert.equal((await getCurriculum(f.learn)).version, 1);
    const next = await saveCurriculum(f.manage, { expectedRevision: 2, content: { ...f.content, sections: [{ ...f.content.sections[0], title: "Renamed subject" }] } });
    await publishCurriculum(f.manage, next.revision);
    assert.equal((await getCurriculum(f.learn)).version, 1);
    assert.equal(await CurriculumSnapshot.countDocuments({ org: f.org, course: f.course }), 2);
    assert.equal((await getCurriculum(f.learn)).sections[0].title, "Subject");
});
test("curriculum rejects stale revision, cross-organization references and learner writes", async () => {
    const f = await fixture();
    await saveCurriculum(f.manage, { expectedRevision: 0, content: f.content });
    await assert.rejects(saveCurriculum(f.manage, { expectedRevision: 0, content: f.content }), { code: "CURRICULUM_CONFLICT" });
    await assert.rejects(saveCurriculum(f.learn, { expectedRevision: 1, content: f.content }), { statusCode: 403 });
    const foreign = oid();
    await CourseMaterial.collection.insertOne({ _id: foreign, org: f.otherOrg, course: f.course, status: "active" });
    const invalid = structuredClone(f.content); invalid.sections[0].modules[0].lessons[0].materials = [String(foreign)];
    await assert.rejects(saveCurriculum(f.manage, { expectedRevision: 1, content: invalid }), { code: "CURRICULUM_REFERENCE_INVALID" });
    assert.equal(await CourseCurriculum.countDocuments({ org: f.otherOrg }), 0);
});
test("changing resources on a published lesson requires a new stable lesson ID", async () => {
    const f = await fixture();
    await saveCurriculum(f.manage, { expectedRevision: 0, content: f.content }); await publishCurriculum(f.manage, 1);
    const nextMaterial = oid(); await CourseMaterial.collection.insertOne({ _id: nextMaterial, org: f.org, course: f.course, status: "active" });
    const changed = structuredClone(f.content); changed.sections[0].modules[0].lessons[0].materials = [String(nextMaterial)];
    await assert.rejects(saveCurriculum(f.manage, { expectedRevision: 2, content: changed }), { code: "LESSON_HISTORY_PROTECTED" });
});
test("completion and certificates require real lesson progress, issuance is idempotent and verification is minimal", async () => {
    const f = await fixture();
    await saveCurriculum(f.manage, { expectedRevision: 0, content: f.content }); await publishCurriculum(f.manage, 1);
    assert.equal((await getCompletion(f.learn)).eligible, false);
    await assert.rejects(issueCertificate(f.learn, { courseId: String(f.course) }), { code: "CERTIFICATE_INELIGIBLE" });
    await assert.rejects(
        issueCertificate(f.manage, {
            courseId: String(f.course),
            traineeId: String(f.trainee)
        }),
        { statusCode: 403 }
    );
    await LearningProgress.collection.insertOne({ org: f.org, course: f.course, trainee: f.trainee, material: f.material, status: "completed" });
    const certificate = await issueCertificate(f.learn, { courseId: String(f.course), traineeId: String(f.admin) });
    assert.equal(String(certificate.org), String(f.org));
    assert.equal(String(certificate.course), String(f.course));
    assert.equal(String(certificate.trainee), String(f.trainee));
    const completionDelivery = await NotificationDelivery.findOne({ eventKey: `course:${f.course}:completed` }).lean();
    assert.equal(completionDelivery.path, "/workspace/my-learning");
    const again = await issueCertificate(f.learn, { courseId: String(f.course) });
    assert.equal(String(certificate._id), String(again._id));
    assert.equal(await Certificate.countDocuments(), 1);
    const issuedDelivery = await NotificationDelivery.findOne({ eventKey: { $regex: "^certificate:" } }).lean();
    assert.equal(issuedDelivery.path, "/workspace/certificates");
    assert.match(issuedDelivery.message, new RegExp(`Reference: ${certificate.number}`));
    await Certificate.collection.insertOne({
        org: f.org,
        course: f.course,
        trainee: f.admin,
        number: "ASC-OTHER-OWNER",
        verificationRef: "b".repeat(40),
        recipientName: "Organization Admin",
        recipientPublicName: "Organization A.",
        courseTitle: "Structured training",
        organizationName: "Training Organization",
        issuedBy: f.admin,
        curriculumVersion: 1,
        status: "issued"
    });
    const ownCertificates = await listCertificates(f.learn);
    assert.deepEqual(
        ownCertificates.items.map((item) => String(item._id)),
        [String(certificate._id)]
    );
    const verified = await verifyCertificate(certificate.verificationRef);
    assert.equal(verified.status, "issued"); assert.equal(verified.email, undefined); assert.equal(verified.trainee, undefined);
    await revokeCertificate(f.organizationAdmin, String(certificate._id), "Issued record requires correction.");
    const revokedDelivery = await NotificationDelivery.findOne({ eventKey: `certificate:${certificate._id}:revoked` }).lean();
    assert.equal(revokedDelivery.path, "/workspace/certificates");
    assert.match(revokedDelivery.message, new RegExp(`Reference: ${certificate.number}`));
    assert.equal((await verifyCertificate(certificate.verificationRef)).status, "revoked");
    assert.equal((await issueCertificate(f.learn, { courseId: String(f.course) })).status, "revoked");
});

test("certificate issuance can suppress email delivery for synthetic seed workflows", async () => {
    const f = await fixture();
    await saveCurriculum(f.manage, { expectedRevision: 0, content: f.content });
    await publishCurriculum(f.manage, 1);
    await LearningProgress.collection.insertOne({
        org: f.org,
        course: f.course,
        trainee: f.trainee,
        material: f.material,
        status: "completed"
    });

    const certificate = await issueCertificate(
        f.organizationAdmin,
        { courseId: String(f.course), traineeId: String(f.trainee) },
        { sendEmail: false }
    );
    const delivery = await NotificationDelivery.findOne({
        eventKey: `certificate:${certificate._id}:issued`
    }).lean();

    assert.equal(delivery.sendEmail, false);
});

test("certificate generation requires an enrolled recipient and an organization-owned course", async () => {
    const f = await fixture();
    const unenrolled = oid(), foreignCourse = oid();
    await User.collection.insertOne({
        _id: unenrolled,
        firstName: "Unenrolled",
        lastName: "Learner",
        email: "unenrolled@example.test",
        status: "active",
        platformRole: "user"
    });
    await OrganizationMembership.collection.insertOne({
        org: f.org,
        user: unenrolled,
        role: "trainee",
        status: "approved"
    });
    await Course.collection.insertOne({
        _id: foreignCourse,
        org: f.otherOrg,
        trainer: f.trainer,
        title: "Foreign course",
        status: "published"
    });

    await assert.rejects(
        issueCertificate(f.organizationAdmin, {
            courseId: String(f.course),
            traineeId: String(unenrolled)
        }),
        { statusCode: 403 }
    );
    await assert.rejects(
        issueCertificate(f.organizationAdmin, {
            courseId: String(foreignCourse),
            traineeId: String(f.trainee)
        }),
        { statusCode: 404 }
    );
    assert.equal(await Certificate.countDocuments(), 0);
});
test("ended approved memberships cannot access completion or create course enrollments", async () => {
    const f = await fixture();
    await OrganizationMembership.updateOne(
        { org: f.org, user: f.trainee },
        { $set: { endedAt: new Date() } }
    );
    await assert.rejects(getCompletion(f.learn), { statusCode: 403 });

    const endedTrainee = oid();
    await User.collection.insertOne({
        _id: endedTrainee,
        firstName: "Ended",
        lastName: "Learner",
        email: "ended-learner@example.test",
        status: "active",
        platformRole: "user"
    });
    await OrganizationMembership.collection.insertOne({
        org: f.org,
        user: endedTrainee,
        role: "trainee",
        status: "approved",
        endedAt: new Date()
    });
    await assert.rejects(
        createCourseEnrollment({
            orgId: String(f.org),
            courseId: String(f.course),
            traineeId: String(endedTrainee),
            requestedBy: String(f.admin),
            role: "admin"
        }),
        { statusCode: 403 }
    );
    assert.equal(
        await Enrollment.countDocuments({ org: f.org, trainee: endedTrainee }),
        0
    );
});
test("assessment passing requirements use the historical attempt rules", async () => {
    const f = await fixture(), assessment = oid();
    const { default: Assessment } = await import("../../../src/modules/assessments/assessment/assessment.model.js");
    await Assessment.collection.insertOne({ _id: assessment, org: f.org, course: f.course, status: "published", assessmentKey: oid(), version: 1 });
    f.content.requiredAssessments = [String(assessment)];
    await saveCurriculum(f.manage, { expectedRevision: 0, content: f.content }); await publishCurriculum(f.manage, 1);
    await LearningProgress.collection.insertOne({ org: f.org, course: f.course, trainee: f.trainee, material: f.material, status: "completed" });
    await AssessmentAttempt.collection.insertOne({ org: f.org, course: f.course, trainee: f.trainee, assessment, percentage: 45, status: "evaluated", assessmentSnapshot: { passingPercentage: 70 }, attemptNumber: 1 });
    assert.equal((await getCompletion(f.learn)).eligible, false);
    await assert.rejects(issueCertificate(f.learn, { courseId: String(f.course) }), { code: "CERTIFICATE_INELIGIBLE" });
    assert.equal(await Certificate.countDocuments(), 0);
    await AssessmentAttempt.collection.updateOne({ org: f.org, assessment }, { $set: { percentage: 75 } });
    assert.equal((await getCompletion(f.learn)).eligible, true);
    const certificate = await issueCertificate(f.organizationAdmin, {
        courseId: String(f.course),
        traineeId: String(f.trainee)
    });
    assert.equal(String(certificate.trainee), String(f.trainee));
    assert.equal(String(certificate.issuedBy), String(f.admin));
    const completionAudit = await AuditLog.findOne({
        action: "learning.course.completed"
    })
        .select("actorId actorRole")
        .lean();
    assert.equal(String(completionAudit.actorId), String(f.admin));
    assert.equal(completionAudit.actorRole, "admin");
});
test("playback credits server-observed activity and rejects a seek-only completion claim", async () => {
    const initial = { positionSeconds: 0, watchedSeconds: 0, lastPlaybackAt: new Date(0) };
    assert.equal(calculatePlaybackProgress({ existing: initial, durationSeconds: 100, positionSeconds: 100, now: new Date(1000) }).complete, false);
    const value = calculatePlaybackProgress({ existing: { ...initial, positionSeconds: 80, watchedSeconds: 80, watchedRanges: [{ start: 0, end: 80 }] }, durationSeconds: 100, positionSeconds: 91, now: new Date(11000) });
    assert.equal(value.complete, true);
    const rewatch = calculatePlaybackProgress({ existing: { ...initial, watchedRanges: [{ start: 0, end: 40 }] }, durationSeconds: 100, positionSeconds: 20, now: new Date(10000) });
    assert.equal(rewatch.watchedSeconds, 40, "Rewatching the same interval must not inflate verified coverage.");
    assert.throws(() => calculatePlaybackProgress({ existing: initial, durationSeconds: null, positionSeconds: 10 }), { code: "VIDEO_METADATA_REQUIRED" });
    const f = await fixture();
    await CourseMaterial.collection.updateOne({ _id: f.material }, { $set: { materialType: "video", "file.durationSeconds": 100 } });
    const first = await updateMaterialProgress({ ...f.learn, materialId: String(f.material), status: "in_progress", positionSeconds: 0, playbackRevision: 0 });
    assert.equal(first.playbackRevision, 1);
    await assert.rejects(updateMaterialProgress({ ...f.learn, materialId: String(f.material), status: "in_progress", positionSeconds: 1, playbackRevision: 0 }), { code: "PLAYBACK_CONFLICT" });
    await assert.rejects(updateMaterialProgress({ ...f.learn, materialId: String(f.material), status: "completed", positionSeconds: 100, playbackRevision: 1 }), { code: "VIDEO_INCOMPLETE" });
});
test("confidential cases are invisible to intermediate and ordinary platform admins", async () => {
    const f = await fixture();
    const reporter = { ...f.learn, scope: "platform", platformRole: "user" };
    const item = await submitCase(reporter, { subject: "Privacy incident report", description: "A detailed description of a privacy incident.", category: "privacy", priority: "critical", confidential: true });
    const ordinary = { userId: String(f.platformOther), scope: "platform", platformRole: "platform_admin", platformPermissions: [] };
    await assert.rejects(loadCase(ordinary, item._id), { code: "CASE_NOT_FOUND" });
    await assert.rejects(loadCase({ ...f.organizationAdmin, scope: "organization" }, item._id), { code: "CASE_NOT_FOUND" });
    const handler = { userId: String(f.platform), scope: "platform", platformRole: "platform_admin", platformPermissions: ["confidential_cases"] };
    assert.equal((await caseDetail(handler, item._id)).canManage, true);
    await replyToCase(handler, item._id, { body: "Restricted internal investigation.", visibility: "internal" });
    await replyToCase(handler, item._id, { body: "We are investigating your report.", visibility: "public" });
    const own = await caseDetail(reporter, item._id);
    assert.equal(own.messages.length, 1); assert.equal(own.item.history, undefined); assert.equal(own.item.authorizedHandlers, undefined);
    assert.equal(own.messages[0].visibility, "public");
    await assert.rejects(replyToCase(reporter, item._id, { body: "Attempted internal note.", visibility: "internal" }), { statusCode: 403 });
});
test("confidential case notifications do not reach an assigned handler after access is revoked", async () => {
    const f = await fixture();
    const itemId = oid();
    await User.updateOne(
        { _id: f.platform },
        { $set: { platformPermissions: [] } }
    );

    await notifyHandlers(
        {
            _id: itemId,
            reference: "ASC-REVOKED-HANDLER",
            scope: "platform",
            confidential: true,
            category: "privacy",
            reporter: f.trainee,
            assignedTo: f.platform,
            authorizedHandlers: [f.platform]
        },
        `case:${itemId}:revoked-handler`,
        null
    );

    assert.equal(
        await NotificationDelivery.countDocuments({
            eventKey: `case:${itemId}:revoked-handler`,
            recipient: f.platform
        }),
        0
    );
});
test("reporter administrator never receives internal notes and foreign organizations cannot inspect a case", async () => {
    const f = await fixture();
    const reporter = { ...f.organizationAdmin, scope: "platform", platformRole: "user" };
    const item = await submitCase(reporter, { subject: "Application problem report", description: "A detailed description of a platform problem.", category: "technical", priority: "normal", confidential: false });
    await CaseMessage.create({ case: item._id, author: f.platformOther, body: "Private team note", visibility: "internal" });
    assert.equal((await caseDetail(reporter, item._id)).messages.length, 0);
    const organizationCase = await submitCase({ ...f.learn, scope: "organization" }, { subject: "Course material problem", description: "A detailed description of a course material problem.", category: "course", confidential: false });
    await assert.rejects(loadCase({ ...f.organizationAdmin, orgId: String(f.otherOrg), scope: "organization" }, organizationCase._id), { code: "CASE_NOT_FOUND" });
});
test("case transitions require a resolution and use optimistic concurrency", async () => {
    const f = await fixture();
    const reporter = { ...f.learn, scope: "organization" }, handler = { ...f.organizationAdmin, scope: "organization" };
    const item = await submitCase(reporter, { subject: "Course material problem", description: "A detailed description of a course material problem.", category: "course", confidential: false });
    const next = await updateCase(handler, item._id, { expectedRevision: 1, status: "under_review", reason: "Investigation started." });
    await assert.rejects(updateCase(handler, item._id, { expectedRevision: 1, priority: "high", reason: "Priority changed." }), { code: "CASE_CONFLICT" });
    await assert.rejects(updateCase(handler, item._id, { expectedRevision: next.revision, status: "resolved", reason: "Work completed." }), { code: "RESOLUTION_REQUIRED" });
    const resolved = await updateCase(handler, item._id, { expectedRevision: next.revision, status: "resolved", reason: "Work completed.", resolution: "The resource has been corrected." });
    await updateCase(reporter, item._id, { expectedRevision: resolved.revision, status: "reopened", reason: "The problem still occurs." });
    assert.equal((await SupportCase.findById(item._id).lean()).status, "reopened");
});
test("support replies and status changes notify the right tenant users with actionable links", async () => {
    const f = await fixture();
    const reporter = { ...f.learn, scope: "organization" };
    const handler = { ...f.organizationAdmin, scope: "organization" };
    const item = await submitCase(reporter, {
        subject: "Course material problem",
        description: "A detailed description of a course material problem.",
        category: "course",
        confidential: false
    });
    const expectedPath = `/workspace/support?scope=organization&caseId=${item._id}`;
    const initialReporterNotice = await NotificationDelivery.findOne({
        eventKey: `case:${item._id}:submitted`,
        recipient: f.trainee
    }).lean();
    assert.equal(String(initialReporterNotice.org), String(f.org));
    assert.equal(initialReporterNotice.path, expectedPath);
    assert.doesNotMatch(initialReporterNotice.message, /My Reports/);

    const updated = await updateCase(handler, item._id, {
        expectedRevision: item.revision,
        status: "under_review",
        reason: "Investigation started."
    });
    const statusNotice = await NotificationDelivery.findOne({
        eventKey: `case:${item._id}:revision:${updated.revision}`,
        recipient: f.trainee
    }).lean();
    assert.equal(String(statusNotice.org), String(f.org));
    assert.equal(statusNotice.path, expectedPath);

    const reply = await replyToCase(reporter, item._id, {
        body: "I have added more details.",
        visibility: "public"
    });
    const handlerNotice = await NotificationDelivery.findOne({
        eventKey: `case:${item._id}:reply:${reply._id}`,
        recipient: f.admin
    }).lean();
    assert.equal(String(handlerNotice.org), String(f.org));
    assert.equal(handlerNotice.path, expectedPath);
});
test("case attachments enforce magic bytes and ownership", async () => {
    const f = await fixture(), reporter = { ...f.learn, scope: "organization" };
    const item = await submitCase(reporter, { subject: "Course material problem", description: "A detailed description of a course material problem.", category: "course", confidential: false });
    await assert.rejects(attachToCase(reporter, item._id, { buffer: Buffer.from("<script>bad</script>"), name: "fake.png", mimeType: "image/png" }), { code: "ATTACHMENT_INVALID" });
    const attachment = await attachToCase(reporter, item._id, { buffer: Buffer.from("%PDF-1.4\nfixture"), name: "report.pdf", mimeType: "application/pdf" });
    assert.equal(attachment.data, undefined); assert.equal(attachment.mimeType, "application/pdf");
});
test("calendar is tenant- and audience-scoped; trainers cannot schedule organization-wide sessions", async () => {
    const f = await fixture();
    const data = { title: "Training session", startsAt: new Date(Date.now() + 3600000).toISOString(), endsAt: new Date(Date.now() + 7200000).toISOString(), timeZone: "Asia/Kolkata", description: "", category: "session", audience: "everyone", location: "", meetingUrl: "", reminderMinutes: 30 };
    await assert.rejects(saveEvent(f.manage, data), { statusCode: 403 });
    const event = await saveEvent(f.manage, { ...data, courseId: String(f.course) });
    const filters = { from: new Date().toISOString(), to: new Date(Date.now() + 86400000).toISOString(), page: 1, limit: 20 };
    assert.equal((await listEvents(f.learn, filters)).items.length, 1);
    assert.equal((await listEvents({ ...f.learn, orgId: String(f.otherOrg) }, filters)).items.length, 0);
    await assert.rejects(cancelEvent(f.manage, event._id, 99), { code: "EVENT_CONFLICT" });
    await cancelEvent(f.manage, event._id, 1);
    assert.equal((await CalendarEvent.findById(event._id).lean()).status, "cancelled");
});
test("reminders are queued once and cancelled event deliveries are suppressed", async () => {
    const f = await fixture();
    const event = await saveEvent(f.manage, { title: "Soon training", courseId: String(f.course), startsAt: new Date(Date.now() + 600000).toISOString(), endsAt: new Date(Date.now() + 3600000).toISOString(), timeZone: "Asia/Kolkata", audience: "everyone", reminderMinutes: 30 });
    await queueCalendarReminders(); const count = await NotificationDelivery.countDocuments();
    assert.ok(count > 0); await queueCalendarReminders(); assert.equal(await NotificationDelivery.countDocuments(), count);
    await cancelEvent(f.manage, event._id, 1); await processNotificationOutbox();
    assert.equal(await Notification.countDocuments({ eventKey: { $regex: "^event:" } }), 0);
});
test("business notifications are idempotent and SMTP failures retain business state and in-app delivery", async (t) => {
    t.mock.method(nodemailer, "createTransport", () => ({ sendMail: async () => { throw new Error("SMTP intentionally unavailable in test"); } }));
    const f = await fixture();
    const event = { eventKey: "integration:delivery", recipient: f.trainee, org: f.org, category: "learning", title: "Learning update", message: "An update is available.", path: "/workspace/my-learning", sendEmail: true };
    await queueBusinessNotification(event); await queueBusinessNotification(event);
    assert.equal(await NotificationDelivery.countDocuments(), 1);
    // Invalid configured SMTP host is not contacted: the transport factory is rejected
    // before network IO when configuration is absent in the test environment.
    await processNotificationOutbox();
    assert.equal(await Notification.countDocuments(), 1);
    const delivery = await NotificationDelivery.findOne().lean();
    assert.equal(delivery.emailStatus, "pending"); assert.equal(delivery.attempts, 1);
    assert.equal(await Enrollment.countDocuments(), 1);
    await assert.rejects(queueBusinessNotification({ ...event, path: "https://external.example" }));
});

test("HTTP course detail accepts an enrolled learner and categorically rejects a platform identity with legacy membership", async () => {
    const f = await fixture();
    const learnerToken = await token(f.trainee), platformToken = await token(f.platform);
    await request(app).get(`/api/v1/courses/${f.course}`).set("Authorization", `Bearer ${learnerToken}`).set("X-Organization-Id", String(f.org)).expect(200);
    await OrganizationMembership.collection.insertOne({ org: f.org, user: f.platform, role: "admin", status: "approved" });
    const denied = await request(app).get(`/api/v1/courses/${f.course}`).set("Authorization", `Bearer ${platformToken}`).set("X-Organization-Id", String(f.org)).expect(403);
    assert.equal(denied.body.error?.code ?? denied.body.code, "PLATFORM_TENANT_ACCESS_DENIED");
    await request(app).post("/api/v1/memberships/request").set("Authorization", `Bearer ${platformToken}`).send({ organizationId: String(f.org), role: "trainee" }).expect(403);
});
test("HTTP support projections keep internal notes private and download exactly the authorized attachment bytes", async () => {
    const f = await fixture(), reporter = { ...f.learn, scope: "platform", platformRole: "user" };
    const item = await submitCase(reporter, { subject: "Privacy incident report", description: "A detailed description of a privacy incident.", category: "privacy", priority: "critical", confidential: true });
    const handler = { userId: String(f.platform), scope: "platform", platformRole: "platform_admin", platformPermissions: ["confidential_cases"] };
    await replyToCase(handler, item._id, { body: "Restricted internal investigation.", visibility: "internal" });
    const reporterToken = await token(f.trainee), ordinaryToken = await token(f.platformOther);
    const response = await request(app).get(`/api/v1/support/cases/${item._id}?scope=platform`).set("Authorization", `Bearer ${reporterToken}`).expect(200);
    assert.equal(response.body.data.messages.length, 0); assert.equal(response.body.data.item.authorizedHandlers, undefined);
    await request(app).get(`/api/v1/support/cases/${item._id}?scope=platform`).set("Authorization", `Bearer ${ordinaryToken}`).expect(404);
    const bytes = Buffer.from("%PDF-1.4\nfixture-owned-buffer");
    const file = await attachToCase(reporter, item._id, { buffer: bytes, name: "private.pdf", mimeType: "application/pdf" });
    const downloaded = await request(app).get(`/api/v1/support/cases/${item._id}/attachments/${file._id}?scope=platform`).set("Authorization", `Bearer ${reporterToken}`).expect(200);
    assert.deepEqual(downloaded.body, bytes);
    assert.equal(downloaded.headers["cache-control"], "no-store");
});
test("assessment window caps server attempt expiry and never discloses answers or explanations", async () => {
    const f = await fixture();
    const assessment = await createAssessment({ ...f.manage, assessmentData: { title: "Subject MCQ", description: "Rules", kind: "subject", subject: "Foundations", durationMinutes: 30, maxAttempts: 1, passingPercentage: 60,
        questions: [{ questionId: "q1", questionText: "Choose the correct answer.", options: [{ optionId: "a", text: "First" }, { optionId: "b", text: "Second" }], correctOptionId: "a", marks: 1, explanation: "This would reveal the correct choice." }] } });
    const closesAt = new Date(Date.now() + 60000);
    await Assessment.collection.updateOne({ _id: assessment._id }, { $set: { status: "published", opensAt: new Date(Date.now() + 10000), closesAt } });
    await assert.rejects(startAssessmentAttempt({ ...f.learn, assessmentId: String(assessment._id) }), { code: "ASSESSMENT_UNAVAILABLE" });
    await Assessment.collection.updateOne({ _id: assessment._id }, { $set: { opensAt: new Date(Date.now() - 1000) } });
    const attempt = await startAssessmentAttempt({ ...f.learn, assessmentId: String(assessment._id) });
    assert.equal(new Date(attempt.expiresAt).getTime(), closesAt.getTime());
    assert.equal(attempt.assessmentSnapshot.questions[0].correctOptionId, undefined);
    assert.equal(attempt.assessmentSnapshot.questions[0].explanation, undefined);
    const learner = await getAssessment({ ...f.learn, assessmentId: String(assessment._id) });
    assert.equal(learner.questions[0].explanation, undefined);
});
test("evaluated attempt feedback uses the immutable key and stays hidden until grading", async () => {
    const f = await fixture();
    const assessment = await createAssessment({ ...f.manage, assessmentData: { title: "Feedback quiz", description: "Rules", kind: "subject", subject: "Foundations", durationMinutes: 30, maxAttempts: 1, passingPercentage: 60,
        questions: [{ questionId: "q1", questionText: "Choose the correct answer.", options: [{ optionId: "a", text: "First" }, { optionId: "b", text: "Second" }], correctOptionId: "a", marks: 2, explanation: "The first option is correct." }] } });
    await Assessment.collection.updateOne({ _id: assessment._id }, { $set: { status: "published" } });
    const attempt = await startAssessmentAttempt({ ...f.learn, assessmentId: String(assessment._id) });
    const context = { ...f.learn, attemptId: String(attempt._id) };
    const live = await getAssessmentAttempt(context);
    assert.equal(live.review, undefined);
    assert.equal(live.assessmentSnapshot.questions[0].correctOptionId, undefined);
    await saveAssessmentAnswers({ ...context, answers: [{ questionId: "q1", selectedOptionId: "b" }] });
    await Assessment.collection.updateOne({ _id: assessment._id }, { $set: { "questions.0.correctOptionId": "b" } });
    await submitAssessmentAttempt(context);
    for (const reader of [f.learn, f.manage, f.organizationAdmin]) {
        const detail = await getAssessmentAttempt({ ...reader, attemptId: context.attemptId });
        assert.equal(detail.review.available, true);
        assert.deepEqual(detail.review.questions[0], { questionId: "q1", correctOptionText: "First", selectedOptionId: "b", isCorrect: false, marksAwarded: 0, maxMarks: 2, explanation: "The first option is correct." });
        assert.equal(detail.assessmentSnapshot.questions[0].correctOptionId, undefined);
    }
    await assert.rejects(getAssessmentAttempt({ ...context, userId: String(f.admin) }), { statusCode: 404 });
    await assert.rejects(getAssessmentAttempt({ ...context, orgId: String(f.otherOrg) }), { statusCode: 404 });
    await AssessmentAttempt.collection.updateOne({ _id: attempt._id }, { $set: { status: "expired" } });
    assert.equal((await getAssessmentAttempt(context)).review, undefined);
});

test("question bank HTTP routes enforce course ownership and never grant learner answer access", async () => {
    const f = await fixture(), trainerToken = await token(f.trainer), traineeToken = await token(f.trainee);
    const path = `/api/v1/courses/${f.course}/question-bank`;
    const body = { subject: "Foundations", topic: "Basics", difficulty: "easy", question: { questionId: "bank1", questionText: "Choose the answer.", options: [{ optionId: "a", text: "First" }, { optionId: "b", text: "Second" }], correctOptionId: "a", marks: 2, explanation: "First is correct." } };
    await request(app).post(path).set("Authorization", `Bearer ${trainerToken}`).set("X-Organization-Id", String(f.org)).send(body).expect(201);
    const list = await request(app).get(`${path}?page=1&limit=10`).set("Authorization", `Bearer ${trainerToken}`).set("X-Organization-Id", String(f.org)).expect(200);
    assert.equal(list.body.data[0].question.correctOptionId, "a");
    await request(app).get(path).set("Authorization", `Bearer ${traineeToken}`).set("X-Organization-Id", String(f.org)).expect(403);
    await request(app).post(path).set("Authorization", `Bearer ${trainerToken}`).set("X-Organization-Id", String(f.org)).send({ ...body, org: String(f.otherOrg) }).expect(422);
});
test("user administration protects platform permissions, last governance administrator and sensitive fields", async () => {
    const f = await fixture();
    await User.collection.updateOne({ _id: f.platform }, { $set: { platformPermissions: ["manage_administrators", "confidential_cases"] } });
    const actor = { userId: String(f.platform), platformRole: "platform_admin", platformPermissions: ["manage_administrators", "confidential_cases"] };
    await assert.rejects(administerUser({ ...actor, platformPermissions: [] }, String(f.platformOther), { platformRole: "user", reason: "Removing platform access." }), { code: "ADMIN_MANAGEMENT_REQUIRED" });
    await assert.rejects(administerUser(actor, String(f.platform), { status: "suspended", reason: "Testing self lockout rule." }), { code: "SELF_LOCKOUT_DENIED" });
    await assert.rejects(administerUser(actor, String(f.platform), { platformPermissions: [], reason: "Removing governance rights." }), { code: "SELF_LOCKOUT_DENIED" });
    await assert.rejects(administerUser(actor, String(f.trainee), { platformRole: "platform_admin", reason: "Attempting incompatible roles." }), { code: "TENANT_IDENTITY_CONFLICT" });
    const traineeToken = await token(f.trainee);
    await administerUser(actor, String(f.trainee), { status: "suspended", reason: "Account access temporarily suspended." });
    assert.equal(await Session.countDocuments({ user: f.trainee, isActive: true }), 0);
    await request(app)
        .get("/api/v1/memberships/me")
        .set("Authorization", `Bearer ${traineeToken}`)
        .expect(401);
    const directory = await listPlatformUsers({ search: "Learning", page: 1, limit: 10 });
    assert.equal(directory.items.length, 1); assert.equal(directory.items[0].passwordHash, undefined);
});
test("platform settings require explicit permission, audit changes, and close organization applications", async () => {
    const f = await fixture();
    await PlatformSettings.collection.insertOne({
        key: "platform",
        revision: 0,
        supportEmail: "",
        issueCategories: ["security", "privacy", "data_exposure", "misconduct"],
        allowOrganizationApplications: true
    });

    const ordinaryPlatformAdminToken = await token(f.platformOther);
    const organizationAdminToken = await token(f.admin);
    const applicantToken = await token(f.trainee);
    const settingsBody = {
        expectedRevision: 0,
        supportEmail: "support@example.test",
        issueCategories: ["security", "privacy", "data_exposure", "misconduct"],
        allowOrganizationApplications: false
    };

    const visibleSettings = await request(app)
        .get("/api/v1/settings/platform")
        .set("Authorization", `Bearer ${ordinaryPlatformAdminToken}`)
        .expect(200);
    assert.equal(typeof visibleSettings.body.data.mediaConfigured, "boolean");
    assert.equal(visibleSettings.body.data.CLOUDINARY_API_SECRET, undefined);

    await request(app)
        .put("/api/v1/settings/platform")
        .set("Authorization", `Bearer ${ordinaryPlatformAdminToken}`)
        .send(settingsBody)
        .expect(403);
    await request(app)
        .get("/api/v1/settings/platform")
        .set("Authorization", `Bearer ${organizationAdminToken}`)
        .expect(403);

    await User.collection.updateOne(
        { _id: f.platform },
        { $set: { platformPermissions: ["manage_settings"] } }
    );
    const settingsAdminToken = await token(f.platform);
    await request(app)
        .put("/api/v1/settings/platform")
        .set("Authorization", `Bearer ${settingsAdminToken}`)
        .send(settingsBody)
        .expect(200);

    const stored = await PlatformSettings.findOne({ key: "platform" }).lean();
    assert.equal(stored.revision, 1);
    assert.equal(stored.allowOrganizationApplications, false);
    assert.equal(
        await AuditLog.countDocuments({
            scope: "platform",
            action: "settings.platform.updated"
        }),
        1
    );
    await request(app)
        .get("/api/v1/audit-logs/platform?action=settings.platform.updated")
        .set("Authorization", `Bearer ${ordinaryPlatformAdminToken}`)
        .expect(200);
    await request(app)
        .get("/api/v1/audit-logs/platform")
        .set("Authorization", `Bearer ${organizationAdminToken}`)
        .expect(403);

    const closedApplication = await request(app)
        .post("/api/v1/organizations/applications")
        .set("Authorization", `Bearer ${applicantToken}`)
        .send({})
        .expect(403);
    assert.equal(closedApplication.body.error.code, "APPLICATIONS_CLOSED");
});
test("published curriculum and audit records reject ordinary mutation", async () => {
    const f = await fixture();
    await saveCurriculum(f.manage, { expectedRevision: 0, content: f.content }); await publishCurriculum(f.manage, 1);
    await assert.rejects(CurriculumSnapshot.updateOne({ org: f.org }, { $set: { version: 10 } }), /immutable/);
    await assert.rejects(AuditLog.deleteMany({}), /append-only/);
    await assert.rejects(archiveCourseMaterialRecord({ ...f.manage, materialId: String(f.material) }), { code: "RESOURCE_HISTORY_PROTECTED" });
});
test("lifecycle event outbox participates in transactions and login metadata causes no email event", async () => {
    const f = await fixture(), initial = await NotificationDelivery.countDocuments();
    await requestContext.run({ actor: { userId: String(f.admin), role: "admin" }, requestId: "event-test" }, async () => {
        await User.findOneAndUpdate({ _id: f.trainee }, { $set: { lastLoginAt: new Date() } }, { returnDocument: "after" });
        assert.equal(await NotificationDelivery.countDocuments(), initial);
        await User.findOneAndUpdate({ _id: f.trainee }, { $set: { status: "suspended" } }, { returnDocument: "after" });
        assert.equal(await NotificationDelivery.countDocuments(), initial + 1);
        const session = await mongoose.startSession();
        try { await assert.rejects(session.withTransaction(async () => {
            await User.findOneAndUpdate({ _id: f.trainee }, { $set: { status: "active" } }, { returnDocument: "after", session });
            throw new Error("Rollback fixture");
        }), /Rollback fixture/); } finally { await session.endSession(); }
        assert.equal(await NotificationDelivery.countDocuments(), initial + 1);
        assert.equal((await User.findById(f.trainee).lean()).status, "suspended");
    });
});

test("automatic calendar combines source dates, uses consistent pagination and hides unenrolled courses", async () => {
    const f = await fixture(), start = new Date(Date.now() + 3600000), end = new Date(Date.now() + 7200000), other = oid();
    await Course.collection.updateOne({ _id: f.course }, { $set: { startDate: start, endDate: end } });
    await Course.collection.insertOne({ _id: other, org: f.org, title: "Unenrolled course", trainer: f.admin, status: "published", startDate: start, endDate: end, trainerAssignment: oid() });
    await Enrollment.collection.updateOne({ course: f.course }, { $set: { deadlineAt: end } });
    await Assessment.collection.insertOne({ org: f.org, course: f.course, title: "Questionnaire", kind: "questionnaire", status: "published", assessmentKey: oid(), version: 1, opensAt: start, closesAt: end });
    const query = { from: new Date().toISOString(), to: new Date(Date.now() + 86400000).toISOString(), page: 1, limit: 2 };
    const first = await listEvents(f.learn, query), second = await listEvents(f.learn, { ...query, page: 2 });
    assert.equal(first.pagination.total, 5); assert.equal(first.items.length, 2);
    assert.equal(new Set([...first.items, ...second.items].map((item) => item._id)).size, 4);
    assert.ok(first.items.every((item) => item.readOnly && item.source && item.course.title === "Structured training"));
    const learnerAssessment = (await listEvents(f.learn, { ...query, page: 1, limit: 10 })).items.find((item) => item.source?.type === "assessment");
    assert.equal(learnerAssessment.path, `/workspace/assessments?courseId=${f.course}`);
    assert.equal((await listEvents(f.manage, { ...query, courseId: String(other) })).pagination.total, 0);
    await Assessment.collection.updateOne({ title: "Questionnaire" }, { $set: { status: "archived" } });
    assert.equal((await listEvents(f.learn, query)).pagination.total, 3);
});
test("deadline scheduler is idempotent and suppresses reminders when the source changes", async () => {
    const f = await fixture(), at = new Date(Date.now() + 3600000);
    await Course.collection.updateOne({ _id: f.course }, { $set: { startDate: at, endDate: new Date(Date.now() + 172800000) } });
    await queueDeadlineReminders(); await queueDeadlineReminders();
    const deliveries = await NotificationDelivery.find({ sourceId: f.course }).lean();
    assert.equal(deliveries.length, 2);
    await Course.collection.updateOne({ _id: f.course }, { $set: { startDate: new Date(Date.now() + 7200000) } });
    await processNotificationOutbox({ limit: 10 });
    assert.equal(await Notification.countDocuments(), 0);
    assert.equal(await NotificationDelivery.countDocuments({ sourceId: f.course, emailStatus: "skipped" }), 2);
    await queueDeadlineReminders();
    assert.equal(await NotificationDelivery.countDocuments({ sourceId: f.course }), 4);
});
test("trainer analytics reports owned outcomes and never includes foreign course learners or organization cases", async () => {
    const f = await fixture(); const now = new Date();
    await LearningProgress.collection.insertOne({ org: f.org, course: f.course, trainee: f.trainee, material: f.material, status: "completed", watchedSeconds: 120, updatedAt: now });
    await AssessmentAttempt.collection.insertOne({ org: f.org, course: f.course, trainee: f.trainee, assessment: oid(), status: "evaluated", percentage: 70, assessmentSnapshot: { passingPercentage: 60 }, updatedAt: now });
    const other = oid(); await Course.collection.insertOne({ _id: other, org: f.org, trainer: f.admin, title: "Other trainer", status: "published", trainerAssignment: oid() });
    await Enrollment.collection.insertOne({ org: f.org, course: other, trainee: f.admin, status: "enrolled" });
    const query = { from: new Date(Date.now() - 86400000).toISOString(), to: new Date(Date.now() + 1000).toISOString(), page: 1, limit: 20 };
    const result = await learningAnalytics(f.manage, query);
    assert.equal(result.summary.courses, 1); assert.equal(result.summary.enrollments, 1); assert.equal(result.summary.activeLearners, 1);
    assert.equal(result.summary.averageScore, 70); assert.equal(result.summary.passRate, 100); assert.equal(result.summary.openSupportCases, undefined);
    assert.equal(result.learners.length, 1); assert.equal(result.learners[0].person.email, undefined); assert.equal(result.learners[0].progress.watchedSeconds, 120);
    await assert.rejects(learningAnalytics(f.manage, { ...query, courseId: String(other) }), { statusCode: 404 });
    await assert.rejects(learningAnalytics(f.learn, query), { statusCode: 403 });
});
test("confidential routing grants and revokes access without exposing content to a routing-only viewer", async () => {
    const f = await fixture();
    const reporter = { scope: "platform", userId: String(f.trainee), platformRole: "user" };
    const item = await submitCase(reporter, { subject: "Restricted report", description: "Restricted information supplied by reporter.", category: "privacy", priority: "high", confidential: true });
    await User.collection.updateOne({ _id: f.platformOther }, { $set: { platformPermissions: ["confidential_cases", "manage_administrators"] } });
    const router = { scope: "platform", userId: String(f.platformOther), platformRole: "platform_admin", platformPermissions: ["confidential_cases", "manage_administrators"] };
    const queue = await confidentialRoutingQueue(router, { page: 1, limit: 10 });
    assert.equal(queue.items.length, 1); assert.equal(queue.items[0].description, undefined); assert.equal(queue.items[0].subject, undefined);
    await assert.rejects(loadCase(router, item._id), { code: "CASE_NOT_FOUND" });
    const routed = await configureConfidentialHandlers(router, item._id, { expectedRevision: item.revision, handlerIds: [String(f.platformOther)], reason: "Transfer to the newly designated investigator." });
    assert.equal((await loadCase(router, item._id)).description, "Restricted information supplied by reporter.");
    await assert.rejects(loadCase({ scope: "platform", userId: String(f.platform), platformRole: "platform_admin", platformPermissions: ["confidential_cases"] }, item._id), { code: "CASE_NOT_FOUND" });
    await assert.rejects(configureConfidentialHandlers(router, item._id, { expectedRevision: routed.revision, handlerIds: [], reason: "Remove all handlers." }), { code: "HANDLERS_INVALID" });
    await assert.rejects(confidentialRoutingQueue({ ...router, platformPermissions: ["manage_administrators"] }, { page: 1, limit: 10 }), { statusCode: 403 });
    assert.equal((await eligibleHandlers(router, { caseId: String(item._id) })).items.length, 1);
});
test("platform operations analytics excludes tenant and ungranted confidential case data", async () => {
    const f = await fixture(), reporter = { scope: "platform", userId: String(f.trainee), platformRole: "user" };
    await submitCase(reporter, { subject: "Platform issue", description: "A platform issue reported for review.", category: "technical", priority: "normal", confidential: false });
    await submitCase(reporter, { subject: "Private platform issue", description: "A private issue reported for restricted review.", category: "privacy", priority: "critical", confidential: true });
    const ordinary = await platformOperationsAnalytics({ userId: String(f.platformOther), platformPermissions: [] });
    assert.equal(ordinary.visibleCases, 1); assert.equal(ordinary.criticalOpenCases, 0);
    const authorized = await platformOperationsAnalytics({ userId: String(f.platform), platformPermissions: ["confidential_cases"] });
    assert.equal(authorized.visibleCases, 2); assert.equal(authorized.criticalOpenCases, 1);
});
test("HTTP lifecycle mutation rolls back when outbox persistence fails even without a caller transaction", async (t) => {
    const f = await fixture();
    const auditsBefore = await AuditLog.countDocuments();
    t.mock.method(NotificationDelivery, "updateOne", async () => { throw new Error("Outbox unavailable"); });
    await requestContext.run({ actor: { userId: String(f.trainer), orgId: String(f.org), role: "trainer" }, requestId: "atomic-test" }, async () => {
        await assert.rejects(async () => { await Course.findOneAndUpdate({ _id: f.course }, { $set: { status: "cancelled" } }, { returnDocument: "after" }).exec(); }, /Outbox unavailable/);
    });
    assert.equal((await Course.findById(f.course).lean()).status, "published"); assert.equal(await AuditLog.countDocuments(), auditsBefore);
});
test("publication fanout resumes bounded batches and creates one delivery per eligible recipient", async () => {
    const f = await fixture();
    await requestContext.run({ actor: { userId: String(f.trainer), orgId: String(f.org), role: "trainer" } }, async () => { await Course.findOneAndUpdate({ _id: f.course }, { $set: { status: "published" } }, { returnDocument: "after" }).exec(); });
    assert.equal(await NotificationFanout.countDocuments(), 1);
    await processNotificationFanout({ limit: 5, batchSize: 1 }); await processNotificationFanout({ limit: 5, batchSize: 1 });
    assert.equal(await NotificationDelivery.countDocuments({ recipient: f.trainee }), 1);
    assert.equal(await NotificationDelivery.countDocuments({ recipient: f.admin }), 0);
    assert.equal(await NotificationFanout.countDocuments({ finished: false }), 0);
});
test("announcement publication fans out once to its audience without notifying its publisher", async () => {
    const f = await fixture();
    const announcement = await Announcement.create({
        org: f.org,
        title: "Training schedule",
        message: "The updated training schedule is available.",
        audience: "everyone",
        status: "draft",
        createdBy: f.admin
    });

    await requestContext.run(
        {
            actor: {
                userId: String(f.admin),
                orgId: String(f.org),
                role: "admin"
            }
        },
        async () => {
            announcement.status = "published";
            announcement.publishedAt = new Date();
            await announcement.save();
        }
    );

    const job = await NotificationFanout.findOne({
        kind: "announcement"
    }).lean();
    assert.equal(String(job.excludeRecipient), String(f.admin));
    assert.equal(
        await NotificationDelivery.countDocuments({
            eventKey: job.eventKey,
            recipient: f.admin
        }),
        0
    );

    await processNotificationFanout({ limit: 1, batchSize: 10 });
    const deliveries = await NotificationDelivery.find({
        eventKey: job.eventKey
    })
        .select("recipient")
        .lean();
    assert.deepEqual(
        deliveries.map(({ recipient }) => String(recipient)).sort(),
        [String(f.trainee), String(f.trainer)].sort()
    );
});
test("organization announcements enforce publisher roles, audience, expiry, and tenant scope", async () => {
    const f = await fixture();
    const otherTrainee = oid();
    await User.collection.insertOne({
        _id: otherTrainee,
        firstName: "Other",
        lastName: "Learner",
        email: "other-learner@example.test",
        status: "active",
        platformRole: "user"
    });
    await OrganizationMembership.collection.insertOne({
        org: f.otherOrg,
        user: otherTrainee,
        role: "trainee",
        status: "approved"
    });

    const audienceAnnouncements = await Announcement.create([
        {
            org: f.org,
            title: "Everyone",
            message: "Visible to all organization members.",
            audience: "everyone",
            status: "published",
            publishedAt: new Date(),
            createdBy: f.admin
        },
        {
            org: f.org,
            title: "Trainers",
            message: "Visible to trainers only.",
            audience: "trainers",
            status: "published",
            publishedAt: new Date(),
            createdBy: f.admin
        },
        {
            org: f.org,
            title: "Trainees",
            message: "Visible to trainees only.",
            audience: "trainees",
            status: "published",
            publishedAt: new Date(),
            createdBy: f.admin
        },
        {
            org: f.org,
            title: "Expired",
            message: "This notice has expired.",
            audience: "trainees",
            status: "published",
            publishedAt: new Date(),
            expiresAt: new Date(Date.now() - 1000),
            createdBy: f.admin
        }
    ]);
    const otherAnnouncement = await Announcement.create({
        org: f.otherOrg,
        title: "Other tenant",
        message: "This notice belongs to another organization.",
        audience: "everyone",
        status: "published",
        publishedAt: new Date(),
        createdBy: f.admin
    });

    const traineeToken = await token(f.trainee);
    const trainerToken = await token(f.trainer);
    const adminToken = await token(f.admin);
    const otherTraineeToken = await token(otherTrainee);
    const organizationHeader = String(f.org);
    const announcementPayload = {
        title: "New training details",
        message: "Please review the updated training details."
    };

    for (const bearer of [traineeToken, trainerToken]) {
        await request(app)
            .post("/api/v1/announcements")
            .set("Authorization", `Bearer ${bearer}`)
            .set("X-Organization-Id", organizationHeader)
            .send(announcementPayload)
            .expect(403);
    }

    const created = await request(app)
        .post("/api/v1/announcements")
        .set("Authorization", `Bearer ${adminToken}`)
        .set("X-Organization-Id", organizationHeader)
        .send(announcementPayload)
        .expect(201);
    const draftId = created.body.data._id;

    for (const bearer of [traineeToken, trainerToken]) {
        await request(app)
            .patch(`/api/v1/announcements/${draftId}/publish`)
            .set("Authorization", `Bearer ${bearer}`)
            .set("X-Organization-Id", organizationHeader)
            .expect(403);
    }

    await request(app)
        .patch(`/api/v1/announcements/${draftId}/publish`)
        .set("Authorization", `Bearer ${adminToken}`)
        .set("X-Organization-Id", organizationHeader)
        .expect(200);

    const traineeList = await request(app)
        .get("/api/v1/announcements")
        .set("Authorization", `Bearer ${traineeToken}`)
        .set("X-Organization-Id", organizationHeader)
        .expect(200);
    assert.deepEqual(
        traineeList.body.data.map(({ title }) => title).sort(),
        ["Everyone", "Trainees", "New training details"].sort()
    );

    const trainerList = await request(app)
        .get("/api/v1/announcements")
        .set("Authorization", `Bearer ${trainerToken}`)
        .set("X-Organization-Id", organizationHeader)
        .expect(200);
    assert.deepEqual(
        trainerList.body.data.map(({ title }) => title).sort(),
        ["Everyone", "Trainers", "New training details"].sort()
    );

    const otherTenantList = await request(app)
        .get("/api/v1/announcements")
        .set("Authorization", `Bearer ${otherTraineeToken}`)
        .set("X-Organization-Id", String(f.otherOrg))
        .expect(200);
    assert.deepEqual(
        otherTenantList.body.data.map(({ title }) => title),
        ["Other tenant"]
    );
    await request(app)
        .get(`/api/v1/announcements/${audienceAnnouncements[0]._id}`)
        .set("Authorization", `Bearer ${otherTraineeToken}`)
        .set("X-Organization-Id", String(f.otherOrg))
        .expect(404);
    await request(app)
        .get(`/api/v1/announcements/${otherAnnouncement._id}`)
        .set("Authorization", `Bearer ${traineeToken}`)
        .set("X-Organization-Id", organizationHeader)
        .expect(404);
});
test("self-reported competency evidence notifies organization reviewers", async () => {
    const f = await fixture();
    const profileId = oid();
    await mongoose.connection.collection("trainerprofiles").insertOne({
        _id: profileId,
        org: f.org,
        user: f.trainer,
        approval: { status: "pending" }
    });

    const evidence = await requestContext.run(
        {
            actor: {
                userId: String(f.trainer),
                orgId: String(f.org),
                role: "trainer"
            }
        },
        () =>
            CompetencyEvidence.create({
                org: f.org,
                user: f.trainer,
                trainerProfile: profileId,
                type: "qualification",
                title: "Advanced safety qualification",
                verification: { status: "self_reported" }
            })
    );

    const review = await NotificationFanout.findOne({
        kind: "organization_admins",
        path: "/workspace/evidence-verification"
    }).lean();
    assert.ok(review);
    assert.match(
        review.eventKey,
        new RegExp(`^competency_evidence:${evidence._id}:created:`)
    );
    assert.equal(String(review.org), String(f.org));
    assert.equal(String(review.excludeRecipient), String(f.trainer));
    assert.match(review.title, /Evidence review required/);

    await processNotificationFanout({ limit: 1, batchSize: 10 });
    const reviewerDelivery = await NotificationDelivery.findOne({
        eventKey: review.eventKey,
        recipient: f.admin
    }).lean();
    assert.ok(reviewerDelivery);
    assert.equal(String(reviewerDelivery.org), String(f.org));
    assert.equal(reviewerDelivery.path, "/workspace/evidence-verification");
    assert.equal(
        await NotificationDelivery.countDocuments({
            eventKey: review.eventKey,
            recipient: f.trainer
        }),
        1
    );
});
test("failed delivery retry is audited and platform operations cannot retry tenant deliveries", async () => {
    const f = await fixture();
    await User.collection.updateOne({ _id: f.platform }, { $set: { platformPermissions: ["manage_settings"] } });
    const adminToken = await token(f.platform);
    const delivery = await NotificationDelivery.create({ eventKey: "test:failed", recipient: f.trainee, org: null, category: "learning", title: "Retry test", message: "A retryable delivery", path: "/workspace", emailStatus: "failed", finished: true, attempts: 6 });
    await request(app).post(`/api/v1/notification-operations/${delivery._id}/retry?scope=platform`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Provider credentials have been repaired." }).expect(200);
    assert.equal((await NotificationDelivery.findById(delivery._id).lean()).emailStatus, "pending");
    const tenant = await NotificationDelivery.create({ eventKey: "test:tenant-failed", recipient: f.trainee, org: f.org, category: "learning", title: "Private tenant delivery", message: "Tenant notice", path: "/workspace", emailStatus: "failed", finished: true });
    await request(app).post(`/api/v1/notification-operations/${tenant._id}/retry?scope=platform`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Attempting a forbidden tenant retry." }).expect(409);
    const list = await request(app).get("/api/v1/notification-operations?scope=platform").set("Authorization", `Bearer ${adminToken}`).expect(200);
    assert.equal(list.body.data.items.length, 1);
    assert.equal(await AuditLog.countDocuments({ action: "notification.delivery.retried" }), 1);
});

test("enrollment deadline HTTP update enforces trainer ownership, validation and stale-write conflicts", async () => {
    const f = await fixture(), enrollment = await Enrollment.findOne({ course: f.course }).lean(), bearer = await token(f.trainer), traineeBearer = await token(f.trainee);
    const url = `/api/v1/enrollments/${enrollment._id}/deadline`, deadlineAt = new Date(Date.now() + 86400000).toISOString();
    const body = { deadlineAt, expectedDeadlineAt: null, reason: "Setting the agreed completion deadline." };
    const change = await request(app).patch(url).set("Authorization", `Bearer ${bearer}`).set("X-Organization-Id", String(f.org)).send(body).expect(200);
    assert.equal(change.body.data.deadlineAt, deadlineAt);
    await request(app).patch(url).set("Authorization", `Bearer ${bearer}`).set("X-Organization-Id", String(f.org)).send({ ...body, deadlineAt: null }).expect(409);
    await request(app).patch(url).set("Authorization", `Bearer ${traineeBearer}`).set("X-Organization-Id", String(f.org)).send(body).expect(403);
    assert.equal(await NotificationDelivery.countDocuments({ recipient: f.trainee }), 1);
});
test("restricted escalation copies only the authorized summary and excludes ordinary platform administrators", async () => {
    const f = await fixture(), reporter = { scope: "organization", orgId: String(f.org), userId: String(f.trainee), role: "trainee" };
    const item = await submitCase(reporter, { subject: "Organization incident", description: "Original private organization information must stay here.", category: "technical", priority: "high", confidential: false });
    const result = await escalateCase({ ...f.organizationAdmin, scope: "organization" }, item._id, { expectedRevision: item.revision, reason: "Only this explicit summary is authorized for disclosure.", destination: "platform_confidential" });
    const destination = await SupportCase.findById(result.escalatedCase).lean();
    assert.equal(destination.confidential, true); assert.equal(destination.description, "Only this explicit summary is authorized for disclosure.");
    assert.deepEqual(destination.authorizedHandlers.map(String), [String(f.platform)]);
    await assert.rejects(loadCase({ scope: "platform", userId: String(f.platformOther), platformRole: "platform_admin", platformPermissions: [] }, destination._id), { code: "CASE_NOT_FOUND" });
    assert.equal(await CaseMessage.countDocuments({ case: destination._id }), 0);
});
test("platform communication fans out to active accounts once and failed audience jobs resume safely", async () => {
    const f = await fixture();
    const ordinaryAdminToken = await token(f.platformOther);
    const organizationAdminToken = await token(f.admin);
    const trainerToken = await token(f.trainer);
    const traineeToken = await token(f.trainee);
    const communication = {
        title: "Scheduled maintenance",
        message: "Service maintenance is planned for the announced window.",
        kind: "maintenance"
    };

    for (const bearer of [
        ordinaryAdminToken,
        organizationAdminToken,
        trainerToken,
        traineeToken
    ]) {
        await request(app)
            .post("/api/v1/notification-operations/communications?scope=platform")
            .set("Authorization", `Bearer ${bearer}`)
            .send(communication)
            .expect(403);
    }
    assert.equal(await NotificationFanout.countDocuments(), 0);

    await User.collection.updateOne({ _id: f.platform }, { $set: { platformPermissions: ["manage_settings"] } });
    await User.collection.updateOne({ _id: f.platformOther }, { $set: { status: "suspended" } });
    const bearer = await token(f.platform);
    await request(app).post("/api/v1/notification-operations/communications?scope=platform").set("Authorization", `Bearer ${bearer}`).send(communication).expect(201);
    await processNotificationFanout({ limit: 10, batchSize: 2 });
    assert.equal(await NotificationDelivery.countDocuments({ eventKey: /^platform-communication:/, org: null }), 4);
    const job = await NotificationFanout.findOne().lean();
    await NotificationFanout.updateOne({ _id: job._id }, { $set: { failed: true, finished: true, attempts: 6 } });
    await request(app).post(`/api/v1/notification-operations/fanout/${job._id}/retry?scope=platform`).set("Authorization", `Bearer ${bearer}`).send({ reason: "Transient audience query error has been resolved." }).expect(200);
    await processNotificationFanout({ limit: 10, batchSize: 2 });
    assert.equal(await NotificationDelivery.countDocuments({ eventKey: /^platform-communication:/, org: null }), 4);
    assert.equal(await AuditLog.countDocuments({ action: "notification.audience.retried" }), 1);
});

test("deadline rechecks include late enrollments without duplicating existing recipient notices", async () => {
    const f = await fixture(), later = oid(), now = new Date();
    await Course.collection.updateOne({ _id: f.course }, { $set: { startDate: new Date(now.getTime() + 3600000) } });
    await queueDeadlineReminders({ now });
    assert.equal(await NotificationDelivery.countDocuments({ sourceId: f.course }), 2);
    await Enrollment.collection.insertOne({ org: f.org, course: f.course, trainee: later, status: "enrolled" });
    await queueDeadlineReminders({ now: new Date(now.getTime() + 16 * 60000) });
    assert.equal(await NotificationDelivery.countDocuments({ sourceId: f.course }), 3);
    assert.equal(await NotificationDelivery.countDocuments({ sourceId: f.course, recipient: f.trainee }), 1);
});
test("archived assessments retained by a pinned curriculum remain in calendar and reminder eligibility", async () => {
    const f = await fixture(), assessment = oid();
    await Assessment.collection.insertOne({ _id: assessment, org: f.org, course: f.course, title: "Pinned questionnaire", status: "published", assessmentKey: oid(), version: 1, closesAt: new Date(Date.now() + 3600000) });
    f.content.requiredAssessments = [String(assessment)];
    await saveCurriculum(f.manage, { expectedRevision: 0, content: f.content }); await publishCurriculum(f.manage, 1); await getCurriculum(f.learn);
    await Assessment.collection.updateOne({ _id: assessment }, { $set: { status: "archived" } });
    const calendar = await listEvents(f.learn, { from: new Date().toISOString(), to: new Date(Date.now() + 86400000).toISOString(), page: 1, limit: 20 });
    assert.equal(calendar.items.filter((item) => item.source?.type === "assessment").length, 1);
    await queueDeadlineReminders();
    assert.equal(await NotificationDelivery.countDocuments({ sourceId: assessment, recipient: f.trainee }), 1);
    await processNotificationOutbox();
    assert.equal(await Notification.countDocuments({ recipient: f.trainee }), 1);
});

test("tenant notification delivery rejects platform identities even with legacy approved memberships", async () => {
    const f = await fixture();
    await OrganizationMembership.collection.insertOne({ org: f.org, user: f.platform, status: "approved", role: "admin" });
    await queueBusinessNotification({ eventKey: "legacy-membership:notice", org: f.org, recipient: f.platform, category: "learning", title: "Tenant learning schedule", message: "A tenant activity changed.", path: "/workspace/calendar", sendEmail: true });
    await processNotificationOutbox();
    assert.equal(await Notification.countDocuments({ recipient: f.platform }), 0);
    assert.equal((await NotificationDelivery.findOne({ eventKey: "legacy-membership:notice" }).lean()).emailStatus, "skipped");
});
