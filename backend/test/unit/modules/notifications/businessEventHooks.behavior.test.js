import test from "node:test";
import assert from "node:assert/strict";

import {
    buildBusinessEventCopy,
    formatBusinessEventUserLabel,
    shouldNotifyBusinessEvent,
    shouldNotifyPrimaryRecipient,
    shouldNotifyCourseTrainer,
    resolveBusinessEventPath
} from "../../../../src/modules/notifications/events/businessEventHooks.js";

test("enrollment creation copy uses the persisted status and includes its deadline", () => {
    const config = { title: "Course enrollment" };
    const document = {
        status: "enrolled",
        deadlineAt: "2027-01-15T12:00:00.000Z"
    };
    const details = {
        courseTitle: "Data Science",
        organizationName: "Ascendra Academy",
        recipientLabel: formatBusinessEventUserLabel({
            firstName: "Ada",
            lastName: "Learner",
            email: "ada@example.test"
        })
    };

    const learnerCopy = buildBusinessEventCopy({
        config,
        domain: "enrollment",
        document,
        state: "created",
        details
    });
    const trainerCopy = buildBusinessEventCopy({
        config,
        domain: "enrollment",
        document,
        state: "created",
        details,
        isCourseTrainerCopy: true
    });

    assert.equal(learnerCopy.title, "Enrolled in Data Science");
    assert.match(learnerCopy.message, /You are now enrolled/);
    assert.match(learnerCopy.message, /Status: Enrolled/);
    assert.doesNotMatch(learnerCopy.message, /Status: Created/);
    assert.match(learnerCopy.message, /Deadline:/);
    assert.match(trainerCopy.message, /Ada Learner/);
    assert.doesNotMatch(trainerCopy.message, /ada@example\.test/);
    assert.equal(details.recipientLabel, "Ada Learner");
});

test("membership request copy reports its actual pending status", () => {
    const copy = buildBusinessEventCopy({
        config: { title: "Organization membership" },
        domain: "membership",
        document: { status: "pending", role: "trainee" },
        state: "created",
        details: {
            organizationName: "Ascendra Academy",
            recipientLabel: "Ada Learner"
        }
    });

    assert.match(copy.title, /request submitted/);
    assert.match(copy.message, /awaiting review/);
    assert.match(copy.message, /Status: Pending/);
    assert.doesNotMatch(copy.message, /Status: Created/);
});

test("membership review fanout uses reviewer-facing wording without recipient contact data", () => {
    const copy = buildBusinessEventCopy({
        config: { title: "Organization membership" },
        domain: "membership",
        document: { status: "pending", role: "trainer" },
        state: "created",
        details: {
            organizationName: "Ascendra Academy",
            recipientLabel: formatBusinessEventUserLabel({
                firstName: "Ada",
                lastName: "Learner",
                email: "ada@example.test"
            })
        },
        isAdminReviewCopy: true
    });

    assert.equal(copy.title, "Membership request: Ada Learner");
    assert.match(
        copy.message,
        /Ada Learner has requested membership as a trainer/
    );
    assert.match(copy.message, /Status: Pending/);
    assert.doesNotMatch(copy.message, /Your membership/);
    assert.doesNotMatch(copy.message, /ada@example\.test/);
});

test("assessment evaluation copy includes result data for its learner recipient", () => {
    const copy = buildBusinessEventCopy({
        config: { title: "Assessment attempt" },
        domain: "assessment_attempt",
        document: {
            status: "evaluated",
            score: 8,
            totalMarks: 10,
            percentage: 80,
            attemptNumber: 2
        },
        state: "evaluated",
        details: {
            assessmentTitle: "Safety Fundamentals",
            courseTitle: "Workplace Safety"
        }
    });

    assert.equal(copy.title, "Assessment results ready: Safety Fundamentals");
    assert.match(copy.message, /Score: 8 \/ 10/);
    assert.match(copy.message, /Result: 80%/);
    assert.match(copy.message, /Course: Workplace Safety/);
    assert.match(copy.message, /Attempt: 2/);
});

test("feedback goes to the trainer on submission and only notifies its owner when hidden", () => {
    const config = {
        notificationStates: ["created", "submitted", "hidden"],
        recipientNotificationStates: ["hidden"],
        courseTrainer: ["created", "submitted"]
    };
    const details = {
        courseTitle: "Workplace Safety",
        recipientLabel: "Ada Learner"
    };
    const document = {
        status: "submitted",
        rating: 4,
        comment: "Private free-text feedback"
    };
    const trainerCopy = buildBusinessEventCopy({
        config,
        domain: "feedback",
        document,
        state: "created",
        details,
        isCourseTrainerCopy: true
    });
    const hiddenCopy = buildBusinessEventCopy({
        config,
        domain: "feedback",
        document: { ...document, status: "hidden" },
        state: "hidden",
        details
    });

    assert.equal(trainerCopy.title, "New feedback received: Workplace Safety");
    assert.match(trainerCopy.message, /Ada Learner submitted feedback/);
    assert.match(trainerCopy.message, /Rating: 4 \/ 5/);
    assert.doesNotMatch(trainerCopy.message, /Private free-text feedback/);
    assert.match(hiddenCopy.message, /Your feedback.*has been hidden/);
    assert.equal(shouldNotifyPrimaryRecipient(config, "submitted"), false);
    assert.equal(shouldNotifyPrimaryRecipient(config, "hidden"), true);
    assert.equal(shouldNotifyCourseTrainer(config, "created"), true);
    assert.equal(shouldNotifyCourseTrainer(config, "hidden"), false);
});

test("assessment attempt notifications are limited to meaningful lifecycle states and recipients", () => {
    const config = {
        notificationStates: ["submitted", "evaluated", "expired"],
        recipientNotificationStates: ["evaluated", "expired"],
        courseTrainer: ["submitted"]
    };

    assert.equal(shouldNotifyBusinessEvent(config, "created"), false);
    assert.equal(shouldNotifyBusinessEvent(config, "submitted"), true);
    assert.equal(shouldNotifyBusinessEvent(config, "evaluated"), true);
    assert.equal(shouldNotifyBusinessEvent(config, "in_progress"), false);
    assert.equal(shouldNotifyPrimaryRecipient(config, "submitted"), false);
    assert.equal(shouldNotifyPrimaryRecipient(config, "evaluated"), true);
    assert.equal(shouldNotifyCourseTrainer(config, "submitted"), true);
    assert.equal(shouldNotifyCourseTrainer(config, "evaluated"), false);
});

test("trainer notifications use a role-appropriate action destination", () => {
    assert.equal(
        resolveBusinessEventPath(
            {
                path: "/workspace/my-learning",
                courseTrainerPath: "/workspace/enrollments"
            },
            true
        ),
        "/workspace/enrollments"
    );
    assert.equal(
        resolveBusinessEventPath(
            { path: "/workspace/assessment-attempts" },
            true
        ),
        "/workspace/assessment-attempts"
    );
    assert.equal(
        resolveBusinessEventPath({
            path: "/workspace/my-learning",
            courseTrainerPath: "/workspace/enrollments"
        }),
        "/workspace/my-learning"
    );
});
