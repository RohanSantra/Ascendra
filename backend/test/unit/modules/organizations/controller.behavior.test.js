import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Organization from "../../../../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../../../../src/modules/organizationMemberships/organizationMembership.model.js";
import User from "../../../../src/modules/auth/user.model.js";
import { v2 as cloudinary } from "cloudinary";
import { ProfessionalDocumentUploadIntent } from "../../../../src/modules/users/professionalDocuments/professionalDocument.model.js";
import { getDiscoverableOrganizations } from "../../../../src/modules/organizations/organization.controller.js";
import { submitOrganizationApplication } from "../../../../src/modules/organizations/organization.controller.js";
import {
    getPendingOrganizationApplications,
    approveOrganization,
    rejectOrganization,
    suspendOrganizationController,
    reactivateOrganizationController
} from "../../../../src/modules/organizations/organization.controller.js";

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

const invoke = async (handler, req) => {
    let status;
    let body;
    const errors = [];
    const res = {
        req: {},
        status(value) {
            status = value;
            return this;
        },
        json(value) {
            body = value;
            return this;
        }
    };

    handler(req, res, (error) => errors.push(error));
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(errors, []);
    return { status, body };
};

test("organization discovery controller returns listed organizations and pagination", async (t) => {
    const orgId = id();
    const organization = {
        _id: orgId,
        name: "North",
        slug: "north",
        logo: null
    };
    t.mock.method(Organization, "find", () => query([organization]));
    t.mock.method(Organization, "countDocuments", () => Promise.resolve(1));

    const response = await invoke(getDiscoverableOrganizations, {
        validated: { query: { page: 1, limit: 10 } }
    });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data, [organization]);
    assert.deepEqual(response.body.meta, {
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1
    });
});

test("organization application controller returns the created application and pending membership", async (t) => {
    const applicantId = id();
    const logoIntentId = id();
    const logoPublicId = "550e8400-e29b-41d4-a716-446655440000";
    const logoMetadata = {
        intentId: logoIntentId.toString(),
        publicId: logoPublicId,
        resourceType: "image",
        originalName: "north.png",
        mimeType: "image/png",
        size: 16
    };
    const logoIntent = {
        _id: logoIntentId,
        user: applicantId,
        publicId: logoPublicId,
        resourceType: "image",
        type: "other",
        title: "Organization logo",
        originalName: "north.png",
        mimeType: "image/png",
        size: 16,
        kind: "organization_logo",
        status: "pending",
        verifiedAt: new Date()
    };
    const organization = {
        _id: id(),
        name: "North",
        slug: "north",
        status: "pending",
        logo: null,
        createdAt: new Date()
    };
    const membership = {
        _id: id(),
        role: "admin",
        status: "pending"
    };
    t.mock.method(mongoose, "startSession", async () => session());
    t.mock.method(User, "findOneAndUpdate", () =>
        query({ _id: applicantId, platformRole: "user", status: "active" })
    );
    t.mock.method(Organization, "exists", () => query(null));
    t.mock.method(Organization, "create", async ([data]) => {
        Object.assign(organization, data);
        return [organization];
    });
    t.mock.method(OrganizationMembership, "create", async () => [membership]);
    let uploadIntentFilter;
    t.mock.method(ProfessionalDocumentUploadIntent, "findOne", (filter) => {
        uploadIntentFilter = filter;
        return query(logoIntent);
    });
    t.mock.method(ProfessionalDocumentUploadIntent, "updateOne", async () => ({
        matchedCount: 1,
        modifiedCount: 1
    }));
    t.mock.method(cloudinary.api, "resource", async () => ({
        public_id: logoPublicId,
        resource_type: "image",
        type: "upload",
        asset_folder: `ascendra/users/${applicantId}/organization-logos`,
        bytes: 16,
        format: "png",
        etag: "logo-checksum",
        secure_url: "https://res.cloudinary.com/test/image/upload/north.png"
    }));
    const cloudinaryEnvironment = {
        cloudName: process.env.CLOUDINARY_CLOUD_NAME,
        apiKey: process.env.CLOUDINARY_API_KEY,
        apiSecret: process.env.CLOUDINARY_API_SECRET
    };
    process.env.CLOUDINARY_CLOUD_NAME = "test";
    process.env.CLOUDINARY_API_KEY = "test";
    process.env.CLOUDINARY_API_SECRET = "test";
    t.after(() => {
        if (cloudinaryEnvironment.cloudName === undefined) {
            delete process.env.CLOUDINARY_CLOUD_NAME;
        } else {
            process.env.CLOUDINARY_CLOUD_NAME = cloudinaryEnvironment.cloudName;
        }
        if (cloudinaryEnvironment.apiKey === undefined) {
            delete process.env.CLOUDINARY_API_KEY;
        } else {
            process.env.CLOUDINARY_API_KEY = cloudinaryEnvironment.apiKey;
        }
        if (cloudinaryEnvironment.apiSecret === undefined) {
            delete process.env.CLOUDINARY_API_SECRET;
        } else {
            process.env.CLOUDINARY_API_SECRET = cloudinaryEnvironment.apiSecret;
        }
    });

    const response = await invoke(submitOrganizationApplication, {
        user: { userId: applicantId.toString() },
        validated: {
            body: { name: "North", slug: "north", logo: logoMetadata }
        }
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.data.organization.id, organization._id);
    assert.equal(
        response.body.data.organization.logo.url,
        "https://res.cloudinary.com/test/image/upload/north.png"
    );
    assert.equal(String(uploadIntentFilter.user), applicantId.toString());
    assert.equal(String(uploadIntentFilter._id), logoIntentId.toString());
    assert.equal(uploadIntentFilter.kind, "organization_logo");
    assert.equal(response.body.data.membership.id, membership._id);
});

test("organization review and lifecycle controllers persist decisions", async (t) => {
    const orgId = id();
    const adminId = id();
    const applicantId = id();
    const organization = {
        _id: orgId,
        createdBy: applicantId,
        name: "North",
        slug: "north",
        status: "pending",
        logo: null,
        reviewHistory: [],
        save: async () => {}
    };
    const membership = {
        _id: id(),
        org: orgId,
        user: applicantId,
        role: "admin",
        status: "pending",
        save: async () => {}
    };
    t.mock.method(mongoose, "startSession", async () => session());
    t.mock.method(User, "findOneAndUpdate", () =>
        query({ _id: applicantId, platformRole: "user", status: "active" })
    );
    t.mock.method(Organization, "find", () => query([organization]));
    t.mock.method(Organization, "countDocuments", () => Promise.resolve(1));
    t.mock.method(Organization, "findOne", () => query(organization));
    t.mock.method(OrganizationMembership, "findOne", () => query(membership));

    const pending = await invoke(getPendingOrganizationApplications, {
        validated: { query: { page: 1, limit: 10 } }
    });
    assert.equal(pending.status, 200);
    assert.deepEqual(pending.body.data, [organization]);

    const approval = await invoke(approveOrganization, {
        user: { userId: adminId },
        validated: { params: { id: orgId.toString() } }
    });
    assert.equal(approval.status, 200);
    assert.equal(approval.body.data.organization.status, "active");
    assert.equal(approval.body.data.membership.status, "approved");

    organization.status = "pending";
    membership.status = "pending";
    const rejection = await invoke(rejectOrganization, {
        user: { userId: adminId },
        validated: {
            params: { id: orgId.toString() },
            body: { reason: "Incomplete application" }
        }
    });
    assert.equal(rejection.status, 200);
    assert.equal(rejection.body.data.organization.status, "rejected");
    assert.equal(
        rejection.body.data.membership.rejectionReason,
        "Incomplete application"
    );

    organization.status = "active";
    const suspension = await invoke(suspendOrganizationController, {
        user: { userId: adminId },
        validated: {
            params: { id: orgId.toString() },
            body: { reason: "Policy review" }
        }
    });
    assert.equal(suspension.status, 200);
    assert.equal(suspension.body.data.status, "suspended");

    organization.status = "suspended";
    const reactivation = await invoke(reactivateOrganizationController, {
        user: { userId: adminId },
        validated: {
            params: { id: orgId.toString() },
            body: { reason: "Review complete" }
        }
    });
    assert.equal(reactivation.status, 200);
    assert.equal(reactivation.body.data.status, "active");
});
