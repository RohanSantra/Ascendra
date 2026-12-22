/**
 * Browser persistence helpers for the Ascendra onboarding wizard.
 *
 * Only non-secret onboarding progress is stored here. Passwords, access
 * tokens, refresh tokens, and server-authoritative approval states must
 * never be written to browser storage.
 */

const STORAGE_PREFIX = "ascendra:onboarding";
const STORAGE_VERSION = 1;

export const ONBOARDING_PATHS = Object.freeze({
  INDIVIDUAL: "individual",
  ORGANIZATION: "organization"
});

/**
 * Allow-lists the fields that may be persisted as an unfinished form draft.
 * This prevents credentials or unexpected form fields from entering storage.
 */
const PERSISTABLE_DRAFT_FIELDS = Object.freeze([
  "firstName",
  "lastName",
  "email",
  "phone",
  "name",
  "slug",
  "description",
  "contactEmail",
  "contactPhone",
  "address",
  "role",
  "selectedOrganizationId"
]);

const PERSISTABLE_ORGANIZATION_FIELDS = Object.freeze([
  "name",
  "slug",
  "description",
  "contactEmail",
  "contactPhone",
  "address"
]);

/**
 * Returns browser storage when available.
 *
 * The guard keeps this module safe to import in environments where
 * window or localStorage is unavailable.
 *
 * @returns {Storage | null}
 */
function getStorage() {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }

    return window.localStorage;
  } catch {
    // Storage can be unavailable in restricted browser contexts.
    return null;
  }
}

/**
 * Builds an account-scoped key.
 *
 * Anonymous progress is kept separate from authenticated account progress
 * so that another person using the same browser cannot inherit it.
 *
 * @param {string | null} ownerId Authenticated user identifier.
 * @returns {string}
 */
export function getOnboardingStorageKey(ownerId = null) {
  const normalizedOwnerId = typeof ownerId === "string" ? ownerId.trim() : "";

  return normalizedOwnerId
    ? `${STORAGE_PREFIX}:user:${encodeURIComponent(normalizedOwnerId)}`
    : `${STORAGE_PREFIX}:anonymous`;
}

/**
 * Removes fields that must not be persisted and normalizes supported values.
 *
 * @param {unknown} draft Untrusted draft data.
 * @returns {Record<string, unknown>}
 */
export function sanitizeOnboardingDraft(draft) {
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) {
    return {};
  }

  const safeDraft = PERSISTABLE_DRAFT_FIELDS.reduce((result, field) => {
    const value = draft[field];

    if (typeof value === "string") {
      result[field] = value.slice(0, 3000);
    }

    return result;
  }, {});

  if (
    draft.organization &&
    typeof draft.organization === "object" &&
    !Array.isArray(draft.organization)
  ) {
    safeDraft.organization = PERSISTABLE_ORGANIZATION_FIELDS.reduce(
      (organization, field) => {
        const value = draft.organization[field];

        if (typeof value === "string") {
          organization[field] = value.slice(0, 3000);
        }

        return organization;
      },
      {}
    );
  }

  return safeDraft;
}

/**
 * Validates and normalizes a stored onboarding progress record.
 *
 * The current step is treated as a UI restoration hint only. It does not
 * prove that an account, application, or membership has been approved.
 *
 * @param {unknown} value Parsed storage value.
 * @returns {{
 *   version: number,
 *   path: string | null,
 *   step: number,
 *   draft: Record<string, unknown>,
 *   updatedAt: string
 * } | null}
 */
function normalizeProgress(value) {
  if (
    !value ||
    typeof value !== "object" ||
    value.version !== STORAGE_VERSION
  ) {
    return null;
  }

  const path = Object.values(ONBOARDING_PATHS).includes(value.path)
    ? value.path
    : null;

  const legacyStep =
    typeof value.stepId === "number"
      ? value.stepId
      : typeof value.stepId === "string" && /^\d+$/.test(value.stepId)
        ? Number(value.stepId)
        : 0;
  const step =
    Number.isSafeInteger(value.step) && value.step >= 0
      ? value.step
      : Number.isSafeInteger(legacyStep) && legacyStep >= 0
        ? legacyStep
        : 0;

  const updatedAt =
    typeof value.updatedAt === "string" &&
    !Number.isNaN(Date.parse(value.updatedAt))
      ? value.updatedAt
      : new Date().toISOString();

  return {
    version: STORAGE_VERSION,
    path,
    step,
    draft: sanitizeOnboardingDraft(value.draft),
    updatedAt
  };
}

/**
 * Reads saved progress for the specified account or anonymous browser.
 *
 * Corrupt or outdated records are discarded rather than being allowed to
 * break the onboarding page.
 *
 * @param {string | null} ownerId Authenticated user identifier.
 * @returns {ReturnType<typeof normalizeProgress> | null}
 */
export function readOnboardingProgress(ownerId = null) {
  const storage = getStorage();

  if (!storage) {
    return null;
  }

  const key = getOnboardingStorageKey(ownerId);

  try {
    const serialized = storage.getItem(key);

    if (!serialized) {
      return null;
    }

    const progress = normalizeProgress(JSON.parse(serialized));

    if (!progress) {
      storage.removeItem(key);
    }

    return progress;
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage cleanup failures.
    }

    return null;
  }
}

/**
 * Persists non-secret onboarding progress.
 *
 * @param {object} progress Progress to save.
 * @param {string | null} ownerId Authenticated user identifier.
 * @returns {boolean} Whether the record was saved.
 */
export function writeOnboardingProgress(progress, ownerId = null) {
  const storage = getStorage();

  if (!storage || !progress || typeof progress !== "object") {
    return false;
  }

  const normalized = normalizeProgress({
    version: STORAGE_VERSION,
    path: progress.path,
    step: progress.step,
    draft: progress.draft,
    updatedAt: new Date().toISOString()
  });

  if (!normalized) {
    return false;
  }

  try {
    storage.setItem(
      getOnboardingStorageKey(ownerId),
      JSON.stringify(normalized)
    );

    return true;
  } catch {
    // Quota, privacy, or browser policy errors must not block the wizard.
    return false;
  }
}

/**
 * Removes saved progress for one account or the anonymous browser.
 *
 * This only clears local wizard state. It never cancels a submitted
 * membership request or organization application on the backend.
 *
 * @param {string | null} ownerId Authenticated user identifier.
 * @returns {void}
 */
export function clearOnboardingProgress(ownerId = null) {
  const storage = getStorage();

  if (!storage) {
    return;
  }

  try {
    storage.removeItem(getOnboardingStorageKey(ownerId));
  } catch {
    // Clearing local progress is best-effort.
  }
}

/**
 * Claims anonymous progress after the user explicitly completes the
 * account-creation/sign-in flow inside this wizard.
 *
 * This explicit hand-off avoids automatically exposing one browser user's
 * unfinished draft to a different account that later signs in.
 *
 * @param {string} ownerId Authenticated user identifier.
 * @returns {ReturnType<typeof normalizeProgress> | null}
 */
export function claimAnonymousOnboardingProgress(ownerId) {
  if (typeof ownerId !== "string" || !ownerId.trim()) {
    return null;
  }

  const storage = getStorage();

  if (!storage) {
    return null;
  }

  const anonymousProgress = readOnboardingProgress();

  if (!anonymousProgress) {
    return null;
  }

  const existingProgress = readOnboardingProgress(ownerId);
  const mergedProgress = {
    ...anonymousProgress,
    ...existingProgress,
    path: existingProgress?.path ?? anonymousProgress.path,
    step: existingProgress?.step ?? anonymousProgress.step,
    draft: {
      ...anonymousProgress.draft,
      ...existingProgress?.draft,
      organization: {
        ...anonymousProgress.draft.organization,
        ...existingProgress?.draft.organization
      }
    }
  };
  const saved = writeOnboardingProgress(mergedProgress, ownerId);

  if (!saved) {
    return null;
  }

  clearOnboardingProgress();

  return mergedProgress;
}
