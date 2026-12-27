import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/core_seed_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");

const { buildDataset, parseArgs } =
    await import("../../../scripts/seed-demo-data.js");

test("manual profile creates named enrollment policy and assessment retry fixtures", () => {
    const options = parseArgs(["--profile", "manual"]);
    const { collections } = buildDataset(options, "synthetic-password-hash");

    assert.equal(options.dataset, "ascendra-manual-v1");
    assert.equal(collections.organizations.length, 1);
    assert.equal(
        collections.organizations[0].name,
        "Ascendra Manual Testing Academy"
    );

    const coursesByScenario = new Map(
        collections.courses.map((course) => [course.title, course])
    );
    const open = coursesByScenario.get("MANUAL - Open enrollment");
    const approval = coursesByScenario.get("MANUAL - Approval required");
    const invitation = coursesByScenario.get("MANUAL - Invitation only");
    const full = coursesByScenario.get("MANUAL - Full capacity");
    const closed = coursesByScenario.get("MANUAL - Closed enrollment");
    const assessmentRetry = coursesByScenario.get("MANUAL - Assessment retry");

    assert.equal(open.enrollmentMode, "open");
    assert.equal(approval.enrollmentMode, "approval_required");
    assert.equal(invitation.enrollmentMode, "invitation_only");
    assert.ok(Number.isInteger(full.capacity));
    assert.equal(closed.enrollmentOpen, false);

    const fullEnrollments = collections.enrollments.filter(
        (enrollment) => String(enrollment.course) === String(full._id)
    );
    const occupiedSeats = fullEnrollments.filter(
        (enrollment) => !["withdrawn", "cancelled"].includes(enrollment.status)
    ).length;
    assert.equal(full.capacity, occupiedSeats);
    assert.ok(occupiedSeats > 0);

    const failedEnrollment = collections.enrollments.find(
        (enrollment) =>
            String(enrollment.course) === String(assessmentRetry._id) &&
            enrollment.status === "in_progress"
    );
    const failedAttempt = collections.attempts.find(
        (attempt) =>
            String(attempt.course) === String(assessmentRetry._id) &&
            String(attempt.trainee) === String(failedEnrollment.trainee)
    );
    assert.equal(failedAttempt.status, "evaluated");
    assert.ok(failedAttempt.percentage < 60);
    assert.equal(failedAttempt.score, 0);
});

test("every generated completed enrollment has a consistent passing evaluated attempt", () => {
    const { collections } = buildDataset(
        parseArgs(["--profile", "manual"]),
        "synthetic-password-hash"
    );
    const completed = collections.enrollments.filter(
        (enrollment) => enrollment.status === "completed"
    );

    for (const enrollment of completed) {
        const attempt = collections.attempts.find(
            (candidate) =>
                String(candidate.course) === String(enrollment.course) &&
                String(candidate.trainee) === String(enrollment.trainee)
        );
        assert.equal(attempt.status, "evaluated");
        const calculatedScore = attempt.assessmentSnapshot.questions.reduce(
            (score, question) => {
                const answer = attempt.answers.find(
                    (candidate) => candidate.questionId === question.questionId
                );
                return (
                    score +
                    (answer?.selectedOptionId === question.correctOptionId
                        ? question.marks
                        : 0)
                );
            },
            0
        );
        assert.equal(attempt.score, calculatedScore);
        assert.ok(attempt.percentage >= 60);
    }
});
