import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Organization from "../../../../src/modules/organizations/organization.model.js";
import { pendingOrganizationApplicationsQuerySchema } from "../../../../src/modules/organizations/organization.validation.js";
import {
    listDiscoverableOrganizations,
    listPendingOrganizationApplications
} from "../../../../src/modules/organizations/organization.service.js";
import { prepareOrganizationLogoForSubmission } from "../../../../src/modules/organizations/organizationLogoUpload.service.js";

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

test("pending application selection scopes both records and totals to the exact ID", async (t) => {
    const applicationId = String(id());
    const filters = [];
    t.mock.method(Organization, "find", (filter) => {
        filters.push(filter);
        return createQuery([]);
    });
    t.mock.method(Organization, "countDocuments", async (filter) => {
        filters.push(filter);
        return 0;
    });
    const result = await listPendingOrganizationApplications({
        page: 1,
        limit: 10,
        applicationId
    });
    assert.deepEqual(filters, [
        { status: "pending", _id: applicationId },
        { status: "pending", _id: applicationId }
    ]);
    assert.equal(result.pagination.total, 0);
});

test("pending application filters validate exact IDs and reject unsafe or unsupported selectors", () => {
    const applicationId = String(id());
    assert.equal(
        pendingOrganizationApplicationsQuerySchema.parse({
            query: { applicationId }
        }).query.applicationId,
        applicationId
    );
    for (const query of [
        { applicationId: "invalid" },
        { applicationId: { $ne: null } },
        { status: "active" }
    ]) {
        assert.equal(
            pendingOrganizationApplicationsQuerySchema.safeParse({ query })
                .success,
            false
        );
    }
});

test("organization discovery scopes active results, escapes search, and paginates", async (t) => {
    const orgId = id();
    const organizations = [{ _id: orgId, name: "Alpha" }];
    let capturedFilter;
    let capturedSkip;
    let capturedLimit;

    t.mock.method(Organization, "find", (filter) => {
        capturedFilter = filter;
        const query = createQuery(organizations);
        const skip = query.skip;
        const limit = query.limit;
        query.skip = function (value) {
            capturedSkip = value;
            return skip.call(this, value);
        };
        query.limit = function (value) {
            capturedLimit = value;
            return limit.call(this, value);
        };
        return query;
    });
    t.mock.method(Organization, "countDocuments", () => Promise.resolve(7));

    const result = await listDiscoverableOrganizations({
        page: 2,
        limit: 3,
        search: "A.*"
    });

    assert.equal(capturedFilter.status, "active");
    assert.equal(capturedFilter.$or[0].name.$regex, "A\\.\\*");
    assert.equal(capturedFilter.$or[1].slug.$regex, "A\\.\\*");
    assert.equal(capturedSkip, 3);
    assert.equal(capturedLimit, 3);
    assert.deepEqual(result, {
        organizations: [{ ...organizations[0], logo: null }],
        pagination: { page: 2, limit: 3, total: 7, totalPages: 3 }
    });
});

test("organization applications reject missing logo metadata in the service layer", async () => {
    await assert.rejects(
        prepareOrganizationLogoForSubmission({
            userId: String(id()),
            logo: undefined
        }),
        (error) => error.code === "ORGANIZATION_LOGO_REQUIRED"
    );
});
