import { useQuery } from "@tanstack/react-query";

import {
  getOrganizationAuditLog,
  getOrganizationAuditLogs,
  getPlatformAuditLog,
  getPlatformAuditLogs
} from "@/features/auditLogs/api/auditLogs.api.js";
import {
  objectIdSchema,
  organizationAuditLogFiltersSchema,
  platformAuditLogFiltersSchema
} from "@/features/auditLogs/schemas/auditLog.schema.js";

export const auditLogKeys = {
  all: ["audit-logs"],
  organization: (organizationId, params = {}) => [
    ...auditLogKeys.all,
    "organization",
    organizationId,
    params
  ],
  organizationDetail: (organizationId, auditLogId) => [
    ...auditLogKeys.all,
    "organization",
    organizationId,
    "detail",
    auditLogId
  ],
  platform: (params = {}) => [...auditLogKeys.all, "platform", params],
  platformDetail: (auditLogId) => [
    ...auditLogKeys.all,
    "platform",
    "detail",
    auditLogId
  ]
};

export function useOrganizationAuditLogs(params = {}, options = {}) {
  const parsedQuery = organizationAuditLogFiltersSchema.safeParse(params);
  const query = parsedQuery.success ? parsedQuery.data : null;

  return useQuery({
    queryKey: auditLogKeys.organization(
      query?.organizationId ?? null,
      query ?? params
    ),
    queryFn: () => getOrganizationAuditLogs(query),
    enabled: Boolean(query) && (options.enabled ?? true),
    staleTime: 30_000
  });
}

export function useOrganizationAuditLog(
  { organizationId, auditLogId },
  options = {}
) {
  const validOrganizationId = objectIdSchema.safeParse(organizationId);
  const validAuditLogId = objectIdSchema.safeParse(auditLogId);

  return useQuery({
    queryKey: auditLogKeys.organizationDetail(
      validOrganizationId.success ? organizationId : undefined,
      validAuditLogId.success ? auditLogId : undefined
    ),
    queryFn: () =>
      getOrganizationAuditLog({
        organizationId: validOrganizationId.data,
        auditLogId: validAuditLogId.data
      }),
    enabled:
      Boolean(validOrganizationId.success && validAuditLogId.success) &&
      (options.enabled ?? true),
    staleTime: 30_000
  });
}

export function usePlatformAuditLogs(params = {}, options = {}) {
  const query = platformAuditLogFiltersSchema.parse(params);

  return useQuery({
    queryKey: auditLogKeys.platform(query),
    queryFn: () => getPlatformAuditLogs(query),
    enabled: options.enabled ?? true,
    staleTime: 30_000
  });
}

export function usePlatformAuditLog(auditLogId, options = {}) {
  const validAuditLogId = objectIdSchema.safeParse(auditLogId);

  return useQuery({
    queryKey: auditLogKeys.platformDetail(
      validAuditLogId.success ? auditLogId : undefined
    ),
    queryFn: () => getPlatformAuditLog(validAuditLogId.data),
    enabled: Boolean(validAuditLogId.success) && (options.enabled ?? true),
    staleTime: 30_000
  });
}
