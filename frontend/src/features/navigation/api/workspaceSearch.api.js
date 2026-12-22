import { apiClient } from "@/lib/api/apiClient.js";
import {
  normalizeSearch,
  readableStatus,
  validResultId
} from "../utils/navigationSearch.js";
const idOf = (record) => record?.id ?? record?._id;

/** Cancellable searches use existing role-scoped endpoints; personal files use the account-owned collection. */
export async function searchWorkspaceRecords({
  kind,
  term,
  organizationId,
  role,
  signal
}) {
  let endpoint,
    params = { page: 1, limit: 6, search: term };
  if (kind === "courses") endpoint = "/courses";
  if (kind === "people") {
    endpoint = "/memberships/members";
    params.status = "approved";
  }
  if (kind === "organizations") endpoint = "/organizations/platform";
  if (kind === "applications") endpoint = "/organizations/applications/pending";
  if (kind === "documents") {
    endpoint = "/users/me/professional-profile/documents";
    params = undefined;
  }
  if (!endpoint) throw new Error("Unsupported search category.");
  const response = await apiClient.get(endpoint, {
    ...(["courses", "people"].includes(kind) && organizationId
      ? { organizationId }
      : {}),
    params,
    signal
  });
  const data = response.data?.data;
  const rows = kind === "documents" ? data?.documents : data;
  if (!Array.isArray(rows))
    throw new Error("Search results could not be read. Try again.");
  return rows.flatMap((row) => {
    const id = idOf(row);
    if (!validResultId(id)) return [];
    if (kind === "courses")
      return [
        {
          id,
          kind,
          label: row.title || "Untitled course",
          description: `${role === "trainer" ? "Your course" : role === "trainee" ? "Course catalogue" : "Course"} · ${readableStatus(row.status)}`,
          path:
            role === "trainee"
              ? `/workspace/course-catalogue/${id}`
              : `/workspace/courses/${id}`,
          icon: "BookOpen"
        }
      ];
    if (kind === "people") {
      const person = row.user;
      if (!person || typeof person !== "object") return [];
      const label =
        [person.firstName, person.lastName].filter(Boolean).join(" ").trim() ||
        person.email;
      return label
        ? [
            {
              id,
              kind,
              label,
              description: `${row.role === "trainee" ? "Learner" : readableStatus(row.role)} · Organisation member`,
              path: `/workspace/members/${id}`,
              icon: "UserRound"
            }
          ]
        : [];
    }
    if (kind === "organizations" || kind === "applications") {
      const pending = kind === "applications" || row.status === "pending";
      return [
        {
          id,
          kind: pending ? "applications" : "organizations",
          label: row.name || "Organisation",
          description: pending
            ? "Pending organisation application"
            : `${readableStatus(row.status)} · Open in directory`,
          path: pending
            ? `/workspace/organization-applications?applicationId=${id}`
            : `/workspace/platform-organizations?search=${encodeURIComponent((row.name ?? "").slice(0, 120))}`,
          icon: pending ? "ClipboardCheck" : "Building2"
        }
      ];
    }
    const label = row.title || row.originalName || "Personal document";
    if (
      !normalizeSearch(`${label} ${row.originalName ?? ""}`).includes(
        normalizeSearch(term)
      )
    )
      return [];
    return [
      {
        id,
        kind,
        label,
        description: `Your document · ${readableStatus(row.type)}`,
        path: `/workspace/documents/${id}`,
        icon: "FileText"
      }
    ];
  });
}

/** Only use an explicit server total. Missing metadata is not evidence of an empty list. */
export async function getNavigationTotal({
  endpoint,
  organizationId,
  params = {},
  signal
}) {
  const response = await apiClient.get(endpoint, {
    ...(organizationId ? { organizationId } : {}),
    params: { page: 1, limit: 1, ...params },
    signal
  });
  const metadata = response.data?.meta?.pagination ?? response.data?.meta;
  if (!Number.isInteger(metadata?.total) || metadata.total < 0)
    throw new Error("Navigation count is unavailable.");
  return metadata.total;
}
