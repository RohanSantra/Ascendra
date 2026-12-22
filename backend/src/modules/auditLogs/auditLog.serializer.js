/**
 * @file auditLog.serializer.js
 * Audit Log Serializer
 *
 * Owns the transformation of persisted audit records into safe, predictable
 * API response data.
 *
 * Responsibilities:
 * - Remove sensitive values from metadata and change snapshots.
 * - Normalize MongoDB identifiers into strings.
 * - Convert supported BSON and JavaScript values into JSON-safe values.
 * - Expose an explicit response structure instead of raw persistence records.
 *
 * Security boundary:
 * Audit records can contain snapshots of business data. Sanitization is
 * therefore performed when records are created and again when they are
 * serialized for API responses.
 *
 * This module does not perform authorization, tenant scoping, persistence,
 * or request handling.
 * @module auditLogs/auditLog.serializer.js
 * @description Projects safe API representations for append-only audit events and scoped audit browsing.
 */

import mongoose from "mongoose";

/**
 * Maximum recursion depth when sanitizing nested metadata.
 * Prevents excessively deep objects from consuming unbounded resources.
 */
const MAX_SANITIZE_DEPTH = 8;

/**
 * Maximum number of properties processed from a single object.
 */
const MAX_OBJECT_PROPERTIES = 100;

/**
 * Maximum number of array elements processed from a single array.
 */
const MAX_ARRAY_ITEMS = 100;

/**
 * Maximum length of a string included in serialized metadata.
 */
const MAX_STRING_LENGTH = 4000;

/**
 * Sensitive property names that must never appear in audit snapshots.
 *
 * Keys are normalized before comparison, so variations such as
 * access_token, accessToken and ACCESS-TOKEN are handled consistently.
 */
const SENSITIVE_KEYS = new Set([
    "password",
    "passwd",
    "pwd",
    "passwordhash",
    "hashedpassword",

    "token",
    "accesstoken",
    "refreshtoken",
    "idtoken",
    "authtoken",
    "bearertoken",
    "verificationtoken",
    "resettoken",

    "secret",
    "clientsecret",
    "clientsecretvalue",

    "authorization",
    "auth",
    "cookie",
    "setcookie",

    "session",
    "sessionid",
    "sessiontoken",

    "apikey",
    "privatekey",
    "secretkey",
    "encryptionkey",
    "signingkey",

    "otp",
    "mfa",
    "totp",
    "recoverycode",
    "recoverycodes",

    "passwordsalt",
    "salt",
    "credential",
    "credentials",

    "passwordreset",
    "passwordresettoken"
]);

/**
 * Normalize a property name before checking whether it is sensitive.
 *
 * @param {string} key - Original object property name.
 * @returns {string} Normalized property name.
 */
const normalizeKey = (key) => key.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();

/**
 * Determine whether an object property contains sensitive information.
 *
 * Exact normalized names are preferred over broad substring matching.
 * This prevents legitimate properties such as keyboardLayout and
 * accessibilitySettings from being removed accidentally.
 *
 * @param {string} key - Object property name.
 * @returns {boolean} Whether the property must be excluded.
 */
const isSensitiveKey = (key) => {
    const normalizedKey = normalizeKey(key);

    if (SENSITIVE_KEYS.has(normalizedKey)) {
        return true;
    }

    /*
     * Catch common credential variations without matching unrelated
     * words that merely contain fragments such as "key" or "access".
     */
    return (
        normalizedKey.startsWith("password") ||
        normalizedKey.endsWith("password") ||
        normalizedKey.endsWith("passwordhash") ||
        normalizedKey.endsWith("secret") ||
        normalizedKey.endsWith("token") ||
        normalizedKey.endsWith("apikey") ||
        normalizedKey.endsWith("privatekey") ||
        normalizedKey.endsWith("recoverycode")
    );
};

/**
 * Normalize supported identifier values into strings.
 *
 * MongoDB ObjectIds are explicitly supported. Existing string identifiers
 * are preserved because resource identifiers may not always be ObjectIds.
 *
 * @param {*} value - Identifier or identifier-like value.
 * @returns {string|null} Normalized identifier or null.
 */
const normalizeId = (value) => {
    if (value === null || value === undefined) {
        return null;
    }

    if (typeof value === "string") {
        return value;
    }

    if (value instanceof mongoose.Types.ObjectId) {
        return value.toString();
    }

    /*
     * Support BSON ObjectIds from compatible MongoDB packages without
     * accepting arbitrary objects as identifiers.
     */
    if (
        typeof value === "object" &&
        value._bsontype === "ObjectId" &&
        typeof value.toHexString === "function"
    ) {
        return value.toHexString();
    }

    return null;
};

/**
 * Sanitize a value recursively.
 *
 * Supported values:
 * - Strings, numbers and booleans.
 * - Dates, serialized as ISO strings.
 * - MongoDB ObjectIds, serialized as strings.
 * - Maps, converted into plain objects.
 * - Arrays and ordinary objects.
 *
 * Circular references, excessive nesting and unsupported binary values
 * are handled safely.
 *
 * @param {*} value - Value to sanitize.
 * @param {WeakSet<object>} [visited=new WeakSet()] - Current recursion path.
 * @param {number} [depth=0] - Current recursion depth.
 * @returns {*} Sanitized JSON-compatible value.
 */
export const sanitizeAuditValue = (
    value,
    visited = new WeakSet(),
    depth = 0
) => {
    if (value === null || value === undefined) {
        return value;
    }

    if (typeof value === "string") {
        return value.length > MAX_STRING_LENGTH
            ? `${value.slice(0, MAX_STRING_LENGTH)}...[truncated]`
            : value;
    }

    if (typeof value === "number" || typeof value === "boolean") {
        return Number.isFinite(value) || typeof value === "boolean"
            ? value
            : null;
    }

    if (typeof value === "bigint") {
        return value.toString();
    }

    if (typeof value !== "object") {
        return String(value);
    }

    /*
     * Convert dates before ordinary object processing. Date instances do
     * not expose their date value through enumerable object properties.
     */
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value.toISOString();
    }

    /*
     * Binary data must not be copied into audit API responses.
     */
    if (
        Buffer.isBuffer(value) ||
        ArrayBuffer.isView(value) ||
        value instanceof ArrayBuffer
    ) {
        return "[Binary data omitted]";
    }

    /*
     * ObjectIds must be converted before generic object traversal.
     */
    const normalizedId = normalizeId(value);

    if (normalizedId !== null) {
        return normalizedId;
    }

    /*
     * Decimal128 is a BSON numeric type. Preserve its readable value
     * instead of converting it into an empty object.
     */
    if (
        value._bsontype === "Decimal128" &&
        typeof value.toString === "function"
    ) {
        return value.toString();
    }

    /*
     * Avoid processing objects beyond the configured nesting limit.
     */
    if (depth >= MAX_SANITIZE_DEPTH) {
        return "[Maximum nesting depth reached]";
    }

    /*
     * Detect circular references on the current recursion path.
     * Removing objects from the WeakSet after processing allows the same
     * non-circular object to appear in multiple independent properties.
     */
    if (visited.has(value)) {
        return "[Circular reference omitted]";
    }

    visited.add(value);

    try {
        if (Array.isArray(value)) {
            return value
                .slice(0, MAX_ARRAY_ITEMS)
                .map((item) => sanitizeAuditValue(item, visited, depth + 1));
        }

        /*
         * Convert Maps into plain objects so their contents remain
         * JSON-compatible and receive the same sensitive-key filtering.
         */
        if (value instanceof Map) {
            const safeObject = {};

            for (const [key, nestedValue] of [...value.entries()].slice(
                0,
                MAX_OBJECT_PROPERTIES
            )) {
                if (typeof key !== "string" || isSensitiveKey(key)) {
                    continue;
                }

                safeObject[key] = sanitizeAuditValue(
                    nestedValue,
                    visited,
                    depth + 1
                );
            }

            return safeObject;
        }

        /*
         * Only enumerable own properties are included. This prevents
         * inherited properties from becoming part of an audit snapshot.
         */
        const safeObject = {};
        const entries = Object.entries(value).slice(0, MAX_OBJECT_PROPERTIES);

        for (const [key, nestedValue] of entries) {
            if (isSensitiveKey(key)) {
                continue;
            }

            /*
             * Avoid special object keys that can modify object prototypes
             * when serialized or subsequently consumed.
             */
            if (
                key === "__proto__" ||
                key === "prototype" ||
                key === "constructor"
            ) {
                continue;
            }

            safeObject[key] = sanitizeAuditValue(
                nestedValue,
                visited,
                depth + 1
            );
        }

        return safeObject;
    } finally {
        visited.delete(value);
    }
};

/**
 * Sanitize audit change snapshots.
 *
 * Only the fields defined by the audit change contract are exposed.
 * Before and after values are recursively sanitized so credentials cannot
 * leak through historical change snapshots.
 *
 * Change entries are not arbitrarily truncated because they represent
 * historical audit evidence.
 *
 * @param {Array<Object>} changes - Audit change entries.
 * @returns {Array<Object>} Sanitized change entries.
 */
export const sanitizeAuditChanges = (changes) => {
    if (!Array.isArray(changes)) {
        return [];
    }

    return changes.map((change) => ({
        field: change?.field ?? null,
        label: change?.label ?? null,
        before: sanitizeAuditValue(change?.before),
        after: sanitizeAuditValue(change?.after)
    }));
};

/**
 * Convert a persisted audit record into the stable API response shape.
 *
 * Explicit field selection prevents internal Mongoose fields and
 * unapproved persistence properties from leaking into API responses.
 *
 * The caller must perform authorization and tenant scoping before
 * retrieving the audit record.
 *
 * @param {Object} event - Audit record from persistence.
 * @returns {Object} Serialized audit event.
 * @throws {TypeError} When the supplied audit record is invalid.
 */
export const serializeAuditEvent = (event) => {
    if (!event || typeof event !== "object") {
        throw new TypeError(
            "A valid audit event is required for serialization."
        );
    }

    const actor =
        event.actorId || event.actorType
            ? {
                  id: normalizeId(event.actorId),
                  type: event.actorType ?? null,
                  name: event.actorName ?? null,
                  email: event.actorEmail ?? null,
                  role: event.actorRole ?? null
              }
            : null;

    const resource = {
        type: event.resourceType ?? null,
        id: normalizeId(event.resourceId),
        name: event.resourceName ?? null
    };

    return {
        id: normalizeId(event._id),

        scope: event.scope,

        organizationId: normalizeId(event.organizationId),

        actor,

        action: event.action,
        category: event.category,
        description: event.description,

        resource,

        status: event.status,
        severity: event.severity,

        occurredAt: event.occurredAt,

        metadata: sanitizeAuditValue(event.metadata ?? {}),

        changes: sanitizeAuditChanges(event.changes),

        requestId: event.requestId ?? null,
        correlationId: event.correlationId ?? null,

        ipAddress: event.ipAddress ?? null,
        userAgent: event.userAgent ?? null,

        source: event.source,

        createdAt: event.createdAt
    };
};
