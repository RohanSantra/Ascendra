import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import OrganizationMembership from "../../../../src/modules/organizationMemberships/organizationMembership.model.js";
import ProfessionalDocument from "../../../../src/modules/users/professionalDocuments/professionalDocument.model.js";
import {
    getProfessionalDocumentAccess,
    listOrganizationMemberProfessionalDocuments
} from "../../../../src/modules/users/professionalDocuments/professionalDocument.query.service.js";

const id = () => new mongoose.Types.ObjectId().toString();

const query = (value) => ({
    select() {
        return this;
    },
    lean() {
        return Promise.resolve(value);
    }
});

test("rejected applicants cannot retrieve application documents through member APIs", async (t) => {
    const orgId = id();
    const memberUserId = id();
    const documentId = id();
    const expectedScope = {
        org: orgId,
        user: memberUserId,
        endedAt: null,
        status: { $in: ["pending", "approved", "suspended"] }
    };

    t.mock.method(OrganizationMembership, "findOne", (filter) => {
        assert.deepEqual(filter, expectedScope);
        return query(null);
    });
    t.mock.method(ProfessionalDocument, "find", () => {
        assert.fail("A document query must not run without an eligible membership.");
    });
    t.mock.method(ProfessionalDocument, "findOne", () => {
        assert.fail("A document lookup must not run without an eligible membership.");
    });

    await assert.rejects(
        listOrganizationMemberProfessionalDocuments({ orgId, memberUserId }),
        { statusCode: 404, code: "NOT_FOUND" }
    );
    await assert.rejects(
        getProfessionalDocumentAccess({
            orgId,
            memberUserId,
            documentId
        }),
        { statusCode: 404, code: "NOT_FOUND" }
    );
});
