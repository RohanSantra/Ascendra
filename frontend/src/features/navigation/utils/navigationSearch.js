/** Match readable words, aliases and small typing mistakes without indexing private identifiers. */
export function normalizeSearch(value = "") {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
const aliases = {
  "/workspace": "home dashboard overview",
  "/workspace/my-learning": "my courses enrolled study lessons library",
  "/workspace/course-catalogue":
    "catalog catalogues discover browse programmes programs",
  "/workspace/curriculum":
    "curriculum builder cirriculam lessons modules syllabus authoring course studio training",
  "/workspace/courses": "course studio training author assigned",
  "/workspace/course-management": "course studio training management",
  "/workspace/course-materials":
    "documents videos files resources uploads learning",
  "/workspace/professional-profile":
    "resume cv certificates qualification upload documents",
  "/workspace/journey":
    "applications membership approval verification status organisation organization",
  "/workspace/members": "people colleagues learners trainees trainers progress",
  "/workspace/calendar": "calendar calender deadlines schedule events dates",
  "/workspace/account-settings":
    "settings preferences appearance theme security password",
  "/workspace/support": "help tickets support issues reports",
  "/workspace/organization-applications":
    "pending applications review approval organizations organisations",
  "/workspace/notification-operations":
    "email smtp deliveries failures notification delivery"
};

function nearWord(a, b) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0,
    j = 0,
    misses = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++misses > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return misses + (a.length - i) + (b.length - j) <= 1;
}
export function matchScore(item, query) {
  const term = normalizeSearch(query);
  if (!term) return 1;
  const title = normalizeSearch(item.label);
  const haystack = normalizeSearch(
    `${item.label} ${item.section ?? ""} ${item.description ?? ""} ${aliases[item.path] ?? ""}`
  );
  const words = haystack.split(" ");
  if (
    !term
      .split(" ")
      .every(
        (token) =>
          haystack.includes(token) ||
          words.some((word) => nearWord(token, word))
      )
  )
    return 0;
  return title === term
    ? 100
    : title.startsWith(term)
      ? 80
      : title.includes(term)
        ? 60
        : haystack.includes(term)
          ? 40
          : 20;
}
export function searchNavigation(sections, query) {
  return sections
    .flatMap((section) =>
      section.items.map((item) => ({
        ...item,
        kind: "pages",
        section: section.label,
        description: section.label
      }))
    )
    .map((item) => ({ ...item, score: matchScore(item, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
}
export const validResultId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
export const readableStatus = (value) =>
  typeof value === "string" ? value.replaceAll("_", " ") : "";

/** Separate totals from actionable queues; an unknown/failed count is never reported as zero. */
export function organizationBadges(data) {
  if (!data || typeof data !== "object") return {};
  const count = (value, label, attention = false) =>
    Number.isInteger(value) && value >= 0
      ? { value, label, attention }
      : undefined;
  const roles = Object.values(data.memberships?.byRoleAndStatus ?? {});
  const sum = (status) =>
    roles.length && roles.every((row) => Number.isInteger(row[status]))
      ? roles.reduce((total, row) => total + row[status], 0)
      : undefined;
  return {
    "/workspace/members": count(sum("approved"), "approved members"),
    "/workspace/membership-requests": count(
      sum("pending"),
      "pending membership requests",
      true
    ),
    "/workspace/trainer-approvals": count(
      data.overview?.pendingTrainerApprovals,
      "trainers awaiting verification",
      true
    ),
    "/workspace/evidence-verification": count(
      data.competencyEvidence?.byVerificationStatus?.self_reported,
      "evidence items awaiting verification",
      true
    ),
    "/workspace/courses": count(data.courses?.total, "courses"),
    "/workspace/training-requirements": count(
      data.trainingRequirements?.total,
      "training requirements"
    ),
    "/workspace/assignments": count(
      data.trainerAssignments?.total,
      "trainer assignments"
    ),
    "/workspace/enrollments": count(
      data.enrollments?.total,
      "enrollment records"
    ),
    "/workspace/matching-history": count(
      data.matching?.totalRuns,
      "matching runs"
    )
  };
}
export function platformBadges(data) {
  const badge = (value, label, attention = false) =>
    Number.isInteger(value) && value >= 0
      ? { value, label, attention }
      : undefined;
  return {
    "/workspace/organization-applications": badge(
      data?.organizations?.lifecycle?.pending,
      "organisations awaiting review",
      true
    ),
    "/workspace/platform-organizations": badge(
      data?.overview?.totalOrganizations,
      "organisations"
    ),
    "/workspace/platform-users": badge(
      data?.overview?.totalUsers,
      "platform accounts"
    )
  };
}
