import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Organization from "../../../../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../../../../src/modules/organizationMemberships/organizationMembership.model.js";
import MembershipHistory from "../../../../src/modules/organizationMemberships/history/membershipHistory.model.js";
import TrainerProfile from "../../../../src/modules/trainerProfiles/trainerProfile.model.js";
import User from "../../../../src/modules/auth/user.model.js";
import ProfessionalDocument from "../../../../src/modules/users/professionalDocuments/professionalDocument.model.js";
import {
    createMembershipRequest,
    listMyMemberships,
    listPendingMemberships,
    suspendMembership
} from "../../../../src/modules/organizationMemberships/organizationMembership.service.js";

const id = () => new mongoose.Types.ObjectId();


const createQuery = (result) => ({
    select() {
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

    populate() {
        return this;
    },

    session() {
        return this;
    },

    lean() {
        return Promise.resolve(result);
    },

    then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
    }
});


const createSession = () => ({
    withTransaction: async (callback) => callback(),
    endSession: async () => {}
});


test("trainer membership request creates a pending membership and profile atomically", async (t) => {
    const orgId = id();
    const userId = id();
    const membership = {
        _id: id(),
        org: orgId,
        user: userId,
        role: "trainer",
        status: "pending"
    };
    let profileUpdate;
    let membershipCreateOptions;

    t.mock.method(mongoose, "startSession", async () => createSession());
    t.mock.method(User, "findOneAndUpdate", (filter, update, options) => {
        assert.equal(String(filter._id), String(userId));
        assert.deepEqual(update, { $inc: { authorizationRevision: 1 } });
        assert.ok(options.session);
        return createQuery({ _id: userId, platformRole: "user", status: "active" });
    });
    t.mock.method(Organization, "findOne", () => createQuery({ _id: orgId }));
    t.mock.method(OrganizationMembership, "findOne", () => createQuery(null));
    t.mock.method(OrganizationMembership, "create", async (_records, options) => {
        membershipCreateOptions = options;
        return [membership];
    });
    t.mock.method(ProfessionalDocument, "find", () => createQuery([
        { type: "resume" },
        { type: "certificate" }
    ]));




    t.mock.method(TrainerProfile, "updateOne", async (filter, update, options) => {
        profileUpdate = { filter, update, options };
        return {};
    });

    const result = await createMembershipRequest({
        orgId,
        userId,
        role: "trainer"
    });

    assert.deepEqual(result, {
        id: membership._id.toString(),
        orgId: orgId.toString(),
        userId: userId.toString(),
        role: "trainer",
        status: "pending",
        joinedAt: undefined,
        approvedBy: null,
        approvedAt: undefined,
        rejectedBy: null,
        rejectedAt: undefined,
        rejectionReason: undefined,
        suspendedBy: null,
        suspendedAt: undefined,
        endedBy: null,
        endedAt: null,
        endReason: null,
        createdAt: undefined,
        updatedAt: undefined
    });
    assert.ok(membershipCreateOptions.session);
    assert.deepEqual(profileUpdate.filter, { org: orgId, user: userId });
    assert.deepEqual(profileUpdate.update.$setOnInsert, { org: orgId, user: userId });
    assert.equal(profileUpdate.options.upsert, true);
});


test("membership service serializes populated and missing organization references", async (t) => {
    const userId = id();
    const organization = {
        _id: id(),
        name: "North",
        slug: "north",
        status: "active"
    };
    const memberships = [
        {
            _id: id(),
            role: "trainer",
            status: "approved",
            user: userId,
            org: organization,
            createdAt: new Date()
        },
        {
            _id: id(),
            role: "trainee",
            status: "rejected",
            user: userId,
            org: null,
            createdAt: new Date(),
            rejectionReason: "No longer eligible"
        }
    ];
    t.mock.method(OrganizationMembership, "find", (filter) => {
        assert.deepEqual(filter, { user: userId });
        return createQuery(memberships);
    });
    t.mock.method(MembershipHistory, "find", () => createQuery([]));

    const result = await listMyMemberships(userId);

    assert.equal(result.length, 2);
    assert.equal(result[0].organization.id, organization._id.toString());
    assert.equal(result[0].organization.status, "active");
    assert.equal(result[1].organization, null);
    assert.equal(result[1].rejectionReason, "No longer eligible");
    assert.deepEqual(result[0].reviewFeedback, []);
});

test("membership owner can see only their correction feedback", async (t) => {
    const userId = id();
    const membershipId = id();
    const orgId = id();
    const feedback = {
        _id: id(),
        membership: membershipId,
        feedback: "Please update your qualifications.",
        occurredAt: new Date()
    };
    const membership = {
        _id: membershipId,
        user: userId,
        org: {
            _id: orgId,
            name: "North",
            slug: "north",
            status: "active"
        },
        role: "trainee",
        status: "pending",
        createdAt: new Date()
    };
    t.mock.method(OrganizationMembership, "find", (filter) => {
        assert.deepEqual(filter, { user: userId });
        return createQuery([membership]);
    });
    t.mock.method(MembershipHistory, "find", (filter) => {
        assert.deepEqual(filter, {
            user: userId,
            membership: { $in: [membershipId] },
            action: "correction_requested"
        });
        return createQuery([feedback]);
    });

    const [result] = await listMyMemberships(userId);

    assert.deepEqual(result.reviewFeedback, [
        {
            id: feedback._id.toString(),
            feedback: feedback.feedback,
            occurredAt: feedback.occurredAt
        }
    ]);
});


test("membership service lists pending requests with public user details and pagination", async (t) => {
    const orgId = id();
    const userId = id();
    const membership = {
        _id: id(),
        role: "trainee",
        status: "pending",
        user: {
            _id: userId,
            firstName: "Ada",
            lastName: "Lovelace",
            email: "ada@example.com"
        },
        createdAt: new Date()
    };
    let capturedFilter;
    t.mock.method(OrganizationMembership, "find", (filter) => {
        capturedFilter = filter;
        return createQuery([membership]);
    });
    t.mock.method(OrganizationMembership, "countDocuments", () => Promise.resolve(4));

    const result = await listPendingMemberships({
        orgId,
        page: 2,
        limit: 1
    });

    assert.deepEqual(capturedFilter, { org: orgId, status: "pending" });
    assert.equal(result.items[0].user.id, userId.toString());
    assert.equal(result.items[0].user.phone, null);
    assert.deepEqual(result.pagination, {
        page: 2,
        limit: 1,
        total: 4,
        totalPages: 4
    });
});

test("suspending a member serializes against tenant authorization changes", async (t) => {
    const orgId = id();
    const adminId = id();
    const traineeId = id();
    const targetMembership = {
        _id: id(),
        org: orgId,
        user: traineeId,
        role: "trainee",
        status: "approved",
        save: async () => {}
    };
    const identityLocks = [];

    t.mock.method(mongoose, "startSession", async () => createSession());
    t.mock.method(Organization, "findOneAndUpdate", () =>
        createQuery({ _id: orgId })
    );
    t.mock.method(User, "findOneAndUpdate", (filter) => {
        identityLocks.push(String(filter._id));
        return createQuery({
            _id: filter._id,
            status: "active",
            platformRole: "user"
        });
    });
    t.mock.method(OrganizationMembership, "findOne", (filter) =>
        createQuery(
            filter.role === "admin"
                ? { _id: id() }
                : targetMembership
        )
    );

    const result = await suspendMembership({
        membershipId: targetMembership._id,
        orgId,
        adminId
    });

    assert.equal(result.status, "suspended");
    assert.deepEqual(identityLocks, [String(adminId), String(traineeId)]);
});
