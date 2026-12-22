import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import * as auditValidation from "../../../../src/modules/auditLogs/auditLog.validation.js";
import * as auditService from "../../../../src/modules/auditLogs/auditLog.service.js";
import AuditLog from "../../../../src/modules/auditLogs/auditLog.model.js";

const objectId = () => new mongoose.Types.ObjectId().toString();

test("platform audit listing always applies platform scope", async (t) => {
    const filters = [];
    t.mock.method(AuditLog, "find", (filter) => {
        filters.push(filter);
        return { sort() { return this; }, skip() { return this; }, limit() { return this; }, lean: async () => [] };
    });
    t.mock.method(AuditLog, "countDocuments", async (filter) => { filters.push(filter); return 0; });
    const result = await auditService.listPlatformAuditLogs({ search: "suspension", status: "success" });
    assert.equal(result.pagination.total, 0);
    assert.equal(filters.length, 2);
    assert.ok(filters.every((filter) => filter.scope === "platform" && filter.status === "success"));
});

test("platform audit detail cannot retrieve an organization event", async (t) => {
    t.mock.method(AuditLog, "findOne", (filter) => {
        assert.equal(filter.scope, "platform");
        return { lean: async () => null };
    });
    await assert.rejects(() => auditService.getPlatformAuditLog({ id: objectId() }), { code: "AUDIT_LOG_NOT_FOUND" });
});

test("audit log schemas normalize values and reject unsafe payloads", async () => {
    const parsed = auditValidation.auditLogListQuerySchema.parse({
        query: {
            page: "2",
            limit: "10",
            search: "  org update  ",
            sort: "action",
            order: "desc"
        }
    });

    assert.equal(parsed.query.page, 2);
    assert.equal(parsed.query.limit, 10);
    assert.equal(parsed.query.search, "org update");
    assert.equal(parsed.query.sort, "action");

    assert.equal(
        auditValidation.auditLogListQuerySchema.safeParse({
            query: {
                actorId: "invalid-id"
            }
        }).success,
        false
    );

    await assert.rejects(
        () => auditService.recordAuditEvent({
            scope: "organization",
            organizationId: objectId(),
            resource: null,
            action: "user.updated",
            category: "organization",
            description: "Updated profile",
            status: "success",
            severity: "info"
        }),
        { name: "AppError" }
    );
});

test("audit event changes do not retain sensitive values", async (t) => {
    let createdDocument;
    t.mock.method(AuditLog, "create", async (document) => {
        createdDocument = document;
        return {
            toObject: () => ({
                _id: objectId(),
                ...document
            })
        };
    });

    const result = await auditService.recordAuditEvent({
        scope: "platform",
        resource: { type: "user", id: objectId() },
        action: "user.updated",
        category: "security",
        description: "Updated user",
        status: "success",
        severity: "warning",
        changes: [
            {
                field: "credentials",
                before: { password: "old", displayName: "User" },
                after: { refreshToken: "new", displayName: "Updated user" }
            }
        ]
    });

    assert.deepEqual(createdDocument.changes, [
        {
            field: "credentials",
            before: { displayName: "User" },
            after: { displayName: "Updated user" }
        }
    ]);
    assert.deepEqual(result.changes, createdDocument.changes);
});
