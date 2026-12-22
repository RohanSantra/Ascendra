import { describe, expect, it } from "vitest";

import {
  auditLogRecordSchema,
  auditLogListFiltersSchema,
  organizationAuditLogFiltersSchema,
  platformAuditLogFiltersSchema
} from "@/features/auditLogs/schemas/auditLog.schema.js";

describe("Audit log validation schemas", () => {
  it("accepts valid organization audit filters and normalizes numeric values", () => {
    const result = organizationAuditLogFiltersSchema.safeParse({
      organizationId: "507f1f77bcf86cd799439011",
      page: "2",
      limit: "10",
      order: "desc",
      status: "success"
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(2);
      expect(result.data.limit).toBe(10);
      expect(result.data.status).toBe("success");
    }
  });

  it("accepts platform audit filters with a trimmed search value", () => {
    const result = platformAuditLogFiltersSchema.safeParse({
      page: 1,
      limit: 20,
      search: "  user login  ",
      severity: "warning",
      sort: "occurredAt",
      order: "desc"
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.search).toBe("user login");
    }
  });

  it("parses a valid audit log record from backend payloads", () => {
    const result = auditLogRecordSchema.safeParse({
      id: "507f1f77bcf86cd799439011",
      scope: "organization",
      organizationId: "507f1f77bcf86cd799439012",
      actor: {
        id: "507f1f77bcf86cd799439013",
        type: "user",
        name: "Ada",
        email: "ada@example.com",
        role: "admin"
      },
      action: "membership.updated",
      category: "identity",
      description: "Updated membership role.",
      resource: {
        type: "membership",
        id: "507f1f77bcf86cd799439014",
        name: "Marketing team"
      },
      status: "success",
      severity: "info",
      occurredAt: "2025-09-01T12:00:00.000Z",
      metadata: { reason: "Approved" },
      changes: [{ field: "role", from: "trainer", to: "admin" }],
      source: "api"
    });

    expect(result.success).toBe(true);
  });

  it("rejects unexpected filter keys and invalid status values", () => {
    const result = auditLogListFiltersSchema.safeParse({
      page: 1,
      status: "unknown",
      extra: true
    });

    expect(result.success).toBe(false);
  });
});
