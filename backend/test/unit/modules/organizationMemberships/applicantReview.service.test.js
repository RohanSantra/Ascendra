import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Organization from "../../../../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../../../../src/modules/organizationMemberships/organizationMembership.model.js";
import MembershipHistory from "../../../../src/modules/organizationMemberships/history/membershipHistory.model.js";
import {
    getPendingMembershipReview,
    requestMembershipCorrection
} from "../../../../src/modules/organizationMemberships/applicantReview.service.js";
import ProfessionalDocument from "../../../../src/modules/users/professionalDocuments/professionalDocument.model.js";
import ProfessionalProfile from "../../../../src/modules/users/professionalProfile/professionalProfile.model.js";
import TrainerProfile from "../../../../src/modules/trainerProfiles/trainerProfile.model.js";
import User from "../../../../src/modules/auth/user.model.js";

const id = () => new mongoose.Types.ObjectId();

const query = (value) => ({
    select() {
        return this;
    },
    populate() {
        return this;
    },
    sort() {
        return this;
    },
    skip() {
        return this;
    },
    limit() {
        return this;
    },
    session() {
        return this;
    },
    lean() {
        return Promise.resolve(value);
    },
    then(resolve, reject) {
        return Promise.resolve(value).then(resolve, reject);
    }
});

const session = () => ({
    withTransaction: async (callback) => callback(),
    endSession: async () => {}
});

test("applicant review returns only organization-scoped application data", async (t) => {
    const orgId = id();
    const userId = id();
    const membershipId = id();
    const documentId = id();
    const submittedAt = new Date("2026-10-03T08:00:00.000Z");
    const membership = {
        _id: membershipId,
        org: orgId,
        user: userId,
        role: "trainer",
        status: "pending",
        requestedAt: submittedAt,
        createdAt: new Date("2026-09-01T08:00:00.000Z")
    };
    const applicationScope = {
        status: "pending",
        applicationDocuments: [documentId]
    };
    const historyRecord = {
        _id: id(),
        action: "correction_requested",
        occurredAt: submittedAt,
        actor: id(),
        actorName: "Org Admin",
        actorRole: "admin",
        feedback: "Please add a current teaching certificate.",
        before: { status: "pending" },
        after: { status: "pending" }
    };

    t.mock.method(OrganizationMembership, "findOne", (filter) => {
        if (filter._id) {
            assert.deepEqual(filter, {
                _id: membershipId,
                org: orgId,
                status: "pending",
                endedAt: null
            });
            return query(membership);
        }
        assert.deepEqual(filter, {
            org: String(orgId),
            user: String(userId),
            endedAt: null,
            status: { $in: ["pending", "approved", "suspended"] }
        });
        return query(applicationScope);
    });
    t.mock.method(User, "findById", () =>
        query({
            _id: userId,
            firstName: "Ada",
            lastName: "Lovelace",
            email: "ada@example.test",
            phone: null,
            profileImage: null,
            passwordHash: "must-not-be-returned"
        })
    );
    t.mock.method(ProfessionalProfile, "findOne", (filter) => {
        assert.deepEqual(filter, { user: userId });
        return query({
            headline: "Senior educator",
            bio: "Applicant summary",
            qualifications: [
                { title: "MSc", institution: "University", year: 2020 }
            ],
            experience: [],
            skills: ["Teaching"],
            interests: ["Coaching"],
            privateNotes: "must-not-be-returned"
        });
    });
    t.mock.method(TrainerProfile, "findOne", (filter) => {
        assert.deepEqual(filter, { org: orgId, user: userId });
        return query({
            professionalDetails: {
                headline: "Trainer",
                bio: "Trainer profile summary",
                specialization: "Mathematics",
                currentDesignation: "Lead trainer"
            },
            experience: { industryYears: 8, teachingYears: 5 },
            competencySummary: [
                { competency: { name: "Facilitation" }, level: "advanced" }
            ],
            skills: [{ skill: { name: "Mentoring" }, verified: true }],
            availability: { status: "unavailable" }
        });
    });
    t.mock.method(ProfessionalDocument, "find", (filter) => {
        assert.equal(String(filter.user), String(userId));
        assert.deepEqual(filter._id, { $in: [String(documentId)] });
        return {
            sort() {
                return this;
            },
            lean: async () => [
                {
                    _id: documentId,
                    type: "resume",
                    title: "Resume",
                    originalName: "resume.pdf",
                    mimeType: "application/pdf",
                    size: 100,
                    uploadedAt: submittedAt,
                    storageKey: "must-not-be-returned"
                }
            ]
        };
    });
    t.mock.method(MembershipHistory, "find", () => query([historyRecord]));
    t.mock.method(MembershipHistory, "countDocuments", async () => 1);

    const result = await getPendingMembershipReview({
        orgId,
        membershipId
    });

    assert.equal(result.membership.submittedAt, submittedAt);
    assert.equal(result.applicant.email, "ada@example.test");
    assert.equal(result.applicant.profileImage, null);
    assert.equal("passwordHash" in result.applicant, false);
    assert.equal(result.professionalProfile.skills[0], "Teaching");
    assert.equal("privateNotes" in result.professionalProfile, false);
    assert.equal(result.trainerProfile.competencies[0].name, "Facilitation");
    assert.equal("availability" in result.trainerProfile, false);
    assert.deepEqual(
        result.documents.map((document) => document.id),
        [String(documentId)]
    );
    assert.equal("storageKey" in result.documents[0], false);
    assert.equal(result.history[0].feedback, historyRecord.feedback);
});

test("applicant review hides requests outside the selected organization or pending state", async (t) => {
    const orgId = id();
    const membershipId = id();
    t.mock.method(OrganizationMembership, "findOne", (filter) => {
        assert.deepEqual(filter, {
            _id: membershipId,
            org: orgId,
            status: "pending",
            endedAt: null
        });
        return query(null);
    });

    await assert.rejects(getPendingMembershipReview({ orgId, membershipId }), {
        code: "MEMBERSHIP_NOT_FOUND",
        statusCode: 404
    });
});

test("correction feedback is appended to history without changing pending status", async (t) => {
    const orgId = id();
    const adminId = id();
    const membershipId = id();
    const applicantId = id();
    const membership = {
        _id: membershipId,
        org: orgId,
        user: applicantId,
        role: "trainee",
        status: "pending",
        createdAt: new Date()
    };
    const history = {
        _id: id(),
        action: "correction_requested",
        feedback: "Please complete your education history.",
        occurredAt: new Date()
    };

    t.mock.method(mongoose, "startSession", async () => session());
    t.mock.method(Organization, "findOneAndUpdate", () =>
        query({ _id: orgId, status: "active" })
    );
    t.mock.method(User, "findOneAndUpdate", () =>
        query({ _id: adminId, platformRole: "user", status: "active" })
    );
    t.mock.method(User, "findById", () =>
        query({ firstName: "Org", lastName: "Admin" })
    );
    t.mock.method(OrganizationMembership, "findOne", (filter) => {
        if (String(filter.user) === String(adminId)) {
            return query({ _id: id() });
        }
        assert.deepEqual(filter, {
            _id: membershipId,
            org: orgId,
            status: "pending",
            endedAt: null
        });
        return query(membership);
    });
    t.mock.method(MembershipHistory, "create", async ([record], options) => {
        assert.ok(options.session);
        assert.equal(record.action, "correction_requested");
        assert.equal(String(record.org), String(orgId));
        assert.equal(String(record.user), String(applicantId));
        assert.equal(record.feedback, history.feedback);
        assert.deepEqual(record.before, record.after);
        return [history];
    });

    const result = await requestMembershipCorrection({
        orgId,
        membershipId,
        adminId,
        feedback: history.feedback
    });

    assert.equal(result.action, "correction_requested");
    assert.equal(result.feedback, history.feedback);
    assert.equal(membership.status, "pending");
});
