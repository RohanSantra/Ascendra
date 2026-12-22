/**
 * Shared frontend constants.
 *
 * Values representing backend-owned identifiers must remain aligned with
 * backend enums and API contracts. These constants support frontend
 * presentation and route checks; they do not replace server authorization.
 */
export const APP_NAME = "Ascendra";

export const APP_DESCRIPTION =
  "A digital capacity-building and learning management platform.";

export const API_VERSION = "v1";

export const DEFAULT_PAGE_SIZE = 10;

export const MAX_PAGE_SIZE = 100;

/**
 * Role identifiers matching the backend user and membership models.
 */
export const SUPPORTED_ROLES = Object.freeze({
  PLATFORM_ADMIN: "platform_admin",
  ORGANIZATION_ADMIN: "admin",
  TRAINER: "trainer",
  TRAINEE: "trainee"
});

export const STORAGE_KEYS = Object.freeze({
  THEME: "ascendra-theme"
});
