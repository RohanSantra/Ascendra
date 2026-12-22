import { apiClient } from "@/lib/api/apiClient.js";

import {
  auditLogPaginationSchema,
  auditLogRecordSchema,
  objectIdSchema,
  organizationAuditLogFiltersSchema,
  platformAuditLogFiltersSchema
} from "@/features/auditLogs/schemas/auditLog.schema.js";

function normalizeAuditLog(item) {
  if (!item || typeof item !== "object") {
    throw new Error("The server returned an invalid audit log entry.");
  }

  return auditLogRecordSchema.parse({
    ...item,
    id: item.id ?? item._id,
    actor: item.actor ?? {
      id: item.actorId ?? null,
      type: item.actorType ?? null,
      name: item.actorName ?? null,
      email: item.actorEmail ?? null,
      role: item.actorRole ?? null
    },
    resource: item.resource ?? {
      type: item.resourceType ?? "unknown",
      id: item.resourceId ?? null,
      name: item.resourceName ?? null
    },
    organizationId: item.organizationId ?? null
  });
}

function parsePagination(metadata) {
  return auditLogPaginationSchema.parse(metadata ?? {});
}

export async function getOrganizationAuditLogs(params = {}) {
  const query = organizationAuditLogFiltersSchema.parse(params);

  const response = await apiClient.get("/audit-logs", {
    organizationId: query.organizationId,
    params: {
      page: query.page,
      limit: query.limit,
      ...(query.search ? { search: query.search } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.severity ? { severity: query.severity } : {}),
      ...(query.resourceType ? { resourceType: query.resourceType } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.sort ? { sort: query.sort } : {}),
      ...(query.order ? { order: query.order } : {})
    }
  });

  const items = response.data?.data;

  if (!Array.isArray(items)) {
    throw new Error("The server returned an invalid audit log list.");
  }

  return {
    items: items.map((item) => normalizeAuditLog(item)),
    pagination: parsePagination(response.data?.meta)
  };
}

export async function getOrganizationAuditLog({ organizationId, auditLogId }) {
  const payload =
    organizationAuditLogFiltersSchema.shape.organizationId.parse(
      organizationId
    );
  const id = objectIdSchema.parse(auditLogId);

  const response = await apiClient.get(`/audit-logs/${id}`, {
    organizationId: payload
  });

  return normalizeAuditLog(response.data?.data);
}

export async function getPlatformAuditLogs(params = {}) {
  const query = platformAuditLogFiltersSchema.parse(params);

  const response = await apiClient.get("/audit-logs/platform", {
    params: {
      page: query.page,
      limit: query.limit,
      ...(query.search ? { search: query.search } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.severity ? { severity: query.severity } : {}),
      ...(query.resourceType ? { resourceType: query.resourceType } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.sort ? { sort: query.sort } : {}),
      ...(query.order ? { order: query.order } : {})
    }
  });

  const items = response.data?.data;

  if (!Array.isArray(items)) {
    throw new Error("The server returned an invalid platform audit log list.");
  }

  return {
    items: items.map((item) => normalizeAuditLog(item)),
    pagination: parsePagination(response.data?.meta)
  };
}

export async function getPlatformAuditLog(auditLogId) {
  const id = objectIdSchema.parse(auditLogId);

  const response = await apiClient.get(`/audit-logs/platform/${id}`);

  return normalizeAuditLog(response.data?.data);
}
