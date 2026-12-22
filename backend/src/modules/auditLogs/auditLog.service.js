/**
 * @file auditLog.service.js
 * Audit Log Service
 *
 * Owns the business logic for recording, retrieving, filtering, and
 * serializing audit events.
 *
 * Responsibilities:
 * - Validate audit event payload requirements.
 * - Resolve and normalize actor and resource information.
 * - Sanitize sensitive values before persisting audit records.
 * - Enforce organization and platform audit-log query scopes.
 * - Apply search, filtering, sorting, and pagination.
 * - Enrich audit records with actor and resource context.
 * - Convert persistence records into the API response structure.
 *
 * Security boundaries:
 * - Organization audit queries must always include the organization scope
 *   and organization ID.
 * - Platform audit queries must only expose platform-level records.
 * - Tenant lifecycle events must not be exposed through platform audit APIs.
 * - Audit records are append-only; this service does not update or delete
 *   existing audit records.
 *
 * This module coordinates persistence and context helpers. HTTP request
 * handling and response delivery belong to the controller layer.
 * @module auditLogs/auditLog.service.js
 * @description Coordinates business workflows for append-only audit events and scoped audit browsing.
 */

import { populateAuditActors, resolveAuditContext } from "./auditLogContext.js";

import mongoose from "mongoose";

import AuditLog from "./auditLog.model.js";

import AppError from "../../core/errors/AppError.js";

/**
 * Property names matching this pattern are excluded recursively from
 * audit metadata and before/after change snapshots.
 *
 * This prevents common authentication credentials and secret material
 * from being persisted or exposed through audit responses.
 */
const sensitiveKeyPattern =
    /(password|token|secret|session|cookie|authorization|refresh|access|mfa|otp|key|hash)/i;

/**
 * Normalize supported identifier values into strings.
 *
 * Actor and resource identifiers may originate from MongoDB ObjectIds
 * or string-based identifiers. Normalizing them provides a consistent
 * representation for audit response serialization.
 *
 * @param {*} value - Identifier or identifier-like value.
 * @returns {string|null} Normalized identifier or null.
 */
const normalizeId = (value) => {
    if (!value) {
        return null;
    }

    if (typeof value === "string") {
        return value;
    }

    if (value instanceof mongoose.Types.ObjectId) {
        return value.toString();
    }

    if (typeof value.toString === "function") {
        return value.toString();
    }

    return null;
};

/**
 * Recursively remove sensitive properties from an audit value.
 *
 * Audit metadata and change snapshots can contain copies of business
 * objects. Filtering is therefore performed recursively instead of
 * checking only the top-level properties.
 *
 * Arrays are limited to 25 entries to prevent unexpectedly large
 * snapshots from being stored or returned.
 *
 * @param {*} value - Value to sanitize.
 * @returns {*} Sanitized value.
 */
const sanitizeValue = (value) => {
    if (value === null || value === undefined) {
        return value;
    }

    if (
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean"
    ) {
        return value;
    }

    if (Array.isArray(value)) {
        return value.map((item) => sanitizeValue(item)).slice(0, 25);
    }

    if (typeof value === "object") {
        const safeObject = {};

        for (const [key, nestedValue] of Object.entries(value)) {
            if (sensitiveKeyPattern.test(key)) {
                continue;
            }

            safeObject[key] = sanitizeValue(nestedValue);
        }

        return safeObject;
    }

    return String(value);
};

/**
 * Sanitize audit change snapshots.
 *
 * Each change entry may contain before and after values copied from
 * business records. Reusing sanitizeValue ensures sensitive properties
 * are filtered from nested objects within those snapshots.
 *
 * Change entries are capped at 25 to bound the size of stored snapshots.
 *
 * @param {Array<Object>} changes - Audit change entries.
 * @returns {Array<Object>} Sanitized change entries.
 */
const sanitizeChanges = (changes) =>
    Array.isArray(changes)
        ? changes.map((change) => sanitizeValue(change)).slice(0, 25)
        : [];

/**
 * Convert a persisted audit record into the API response structure.
 *
 * Explicitly selecting response fields prevents the complete persistence
 * document from being exposed to API consumers.
 *
 * Actor information is grouped under actor, while resource information
 * is grouped under resource to provide a consistent response structure.
 *
 * @param {Object} event - Persisted audit record.
 * @returns {Object} Serialized audit event.
 */
const serializeAuditEvent = (event) => {
    const actor =
        event.actorId || event.actorType
            ? {
                  id: normalizeId(event.actorId),
                  type: event.actorType,
                  name: event.actorName ?? null,
                  email: event.actorEmail ?? null,
                  role: event.actorRole ?? null
              }
            : null;

    const resource = {
        type: event.resourceType,
        id: event.resourceId ?? null,
        name: event.resourceName ?? null
    };

    return {
        id: event._id.toString(),
        scope: event.scope,
        organizationId: event.organizationId
            ? normalizeId(event.organizationId)
            : null,
        actor,
        action: event.action,
        category: event.category,
        description: event.description,
        resource,
        status: event.status,
        severity: event.severity,
        occurredAt: event.occurredAt,
        metadata: sanitizeValue(event.metadata ?? {}),
        changes: sanitizeChanges(event.changes),
        requestId: event.requestId ?? null,
        correlationId: event.correlationId ?? null,
        ipAddress: event.ipAddress ?? null,
        userAgent: event.userAgent ?? null,
        source: event.source,
        createdAt: event.createdAt
    };
};

/**
 * Build a MongoDB search filter for audit-log listing.
 *
 * The search term is escaped before being used in a regular expression.
 * This ensures user-provided characters are interpreted as literal search
 * text rather than arbitrary regular-expression operators.
 *
 * Search is performed across the action, category, description, resource,
 * and actor snapshot fields.
 *
 * @param {string} search - User-provided search term.
 * @returns {Object|null} MongoDB search filter or null when no search exists.
 */
const buildSearchFilter = (search) => {
    if (!search || !search.trim()) {
        return null;
    }

    const normalizedSearch = search.trim();

    const regex = new RegExp(
        normalizedSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
    );

    return {
        $or: [
            { action: regex },
            { category: regex },
            { description: regex },
            { resourceType: regex },
            { resourceName: regex },
            { actorName: regex },
            { actorEmail: regex }
        ]
    };
};

/**
 * Record a new audit event.
 *
 * This is the central write operation for audit records. It validates
 * essential event information, enforces organization-scope requirements,
 * normalizes identifiers, sanitizes metadata and change snapshots, and
 * persists the resulting event.
 *
 * When a MongoDB session is supplied, the audit record participates in
 * the caller's transaction. This allows the business operation and its
 * corresponding audit event to commit or roll back together.
 *
 * Actor information is stored as a snapshot so the audit record retains
 * the actor details that existed when the event occurred.
 *
 * @param {Object} options - Audit event information.
 * @param {string} options.scope - Audit scope: organization or platform.
 * @param {string|null} [options.organizationId=null] - Organization ID.
 * @param {Object|null} [options.actor=null] - Actor snapshot.
 * @param {string} options.action - Event action identifier.
 * @param {string} options.category - Audit event category.
 * @param {string} options.description - Human-readable event description.
 * @param {Object} options.resource - Resource associated with the event.
 * @param {string} options.status - Event outcome.
 * @param {string} options.severity - Event severity.
 * @param {string} [options.source="api"] - Event origin.
 * @param {Date|string} [options.occurredAt=new Date()] - Event occurrence time.
 * @param {Object} [options.metadata={}] - Additional event metadata.
 * @param {Array<Object>} [options.changes=[]] - Before/after change snapshots.
 * @param {string|null} [options.requestId=null] - Request correlation ID.
 * @param {string|null} [options.correlationId=null] - Related operation ID.
 * @param {string|null} [options.ipAddress=null] - Request IP address.
 * @param {string|null} [options.userAgent=null] - Request user agent.
 * @param {import("mongoose").ClientSession|null} [options.session=null]
 *        Optional MongoDB transaction session.
 * @returns {Promise<Object>} Serialized audit event.
 * @throws {AppError} When required event information or organization scope
 *                    is missing.
 */
export const recordAuditEvent = async ({
    scope,
    organizationId = null,
    actor = null,
    action,
    category,
    description,
    resource,
    status,
    severity,
    source = "api",
    occurredAt = new Date(),
    metadata = {},
    changes = [],
    requestId = null,
    correlationId = null,
    ipAddress = null,
    userAgent = null,
    session = null
}) => {
    /*
     * Reject incomplete events before constructing a persistence payload.
     * This prevents malformed audit records from entering the audit trail.
     */
    if (!action || !category || !description || !resource?.type) {
        throw new AppError(
            "Audit event payload is incomplete.",
            400,
            "AUDIT_EVENT_INVALID"
        );
    }

    /*
     * Organization events must always identify their owning organization.
     * This requirement is essential for tenant isolation during retrieval.
     */
    if (scope === "organization" && !organizationId) {
        throw new AppError(
            "Organization scope requires an organization ID.",
            400,
            "ORGANIZATION_ID_REQUIRED"
        );
    }

    const actorId = actor?.id ? normalizeId(actor.id) : null;

    /*
     * Convert identifiers to ObjectIds before persistence so fields
     * referencing MongoDB documents use the expected schema type.
     *
     * Actor and organization details are stored as snapshots where
     * applicable, preserving historical audit information.
     */
    const payload = {
        scope,
        organizationId: organizationId
            ? new mongoose.Types.ObjectId(organizationId)
            : null,
        actorId: actorId ? new mongoose.Types.ObjectId(actorId) : null,
        actorType: actor?.type ?? "system",
        actorName: actor?.name ?? null,
        actorEmail: actor?.email ?? null,
        actorRole: actor?.role ?? null,
        action,
        category,
        description,
        resourceType: resource.type,
        resourceId: resource.id ?? null,
        resourceName: resource.name ?? null,
        status,
        severity,
        occurredAt: new Date(occurredAt),
        metadata: sanitizeValue(metadata ?? {}),
        changes: sanitizeChanges(changes),
        requestId,
        correlationId,
        ipAddress,
        userAgent,
        source
    };

    /*
     * Use the supplied transaction session when available. Without a
     * session, persist the audit event as a normal standalone operation.
     */
    const event = session
        ? (await AuditLog.create([payload], { session }))[0]
        : await AuditLog.create(payload);

    /*
     * Convert the Mongoose document into a plain object before serialization.
     * This keeps the serializer independent of Mongoose document methods.
     */
    return serializeAuditEvent(event.toObject ? event.toObject() : event);
};

/**
 * Retrieve paginated audit records belonging to one organization.
 *
 * The organization ID and organization scope are mandatory parts of the
 * base filter. All optional filters are added without replacing that
 * tenant boundary.
 *
 * Actor records are enriched after retrieval so historical actor snapshots
 * can be supplemented using the audit context helper.
 *
 * @param {Object} options - Organization audit query options.
 * @param {string} options.organizationId - Organization whose logs are read.
 * @param {number} [options.page=1] - Requested page number.
 * @param {number} [options.limit=20] - Maximum records per page.
 * @param {string} [options.search] - Search term.
 * @param {string} [options.category] - Category filter.
 * @param {string} [options.action] - Action filter.
 * @param {string} [options.status] - Event status filter.
 * @param {string} [options.severity] - Severity filter.
 * @param {string} [options.resourceType] - Resource type filter.
 * @param {string} [options.actorId] - Actor identifier filter.
 * @param {string} [options.sort="occurredAt"] - Requested sort field.
 * @param {string} [options.order="desc"] - Sort direction.
 * @returns {Promise<Object>} Audit events and pagination metadata.
 */
export const listOrganizationAuditLogs = async ({
    organizationId,
    page = 1,
    limit = 20,
    search,
    category,
    action,
    status,
    severity,
    resourceType,
    actorId,
    sort = "occurredAt",
    order = "desc"
}) => {
    /*
     * Tenant isolation:
     * Never construct an organization audit query without both the
     * organization scope and the owning organization ID.
     */
    const filter = {
        scope: "organization",
        organizationId: new mongoose.Types.ObjectId(organizationId)
    };

    /*
     * Apply only the optional filters supplied by the caller.
     * The mandatory organization scope remains part of every query.
     */
    if (category) {
        filter.category = category;
    }

    if (action) {
        filter.action = action;
    }

    if (status) {
        filter.status = status;
    }

    if (severity) {
        filter.severity = severity;
    }

    if (resourceType) {
        filter.resourceType = resourceType;
    }

    if (actorId) {
        filter.actorId = new mongoose.Types.ObjectId(actorId);
    }

    const searchFilter = buildSearchFilter(search);

    if (searchFilter) {
        Object.assign(filter, searchFilter);
    }

    /*
     * Restrict sorting to known fields. This prevents callers from
     * requesting arbitrary database fields for sorting.
     */
    const sortDirection = order === "asc" ? 1 : -1;

    const sortField = [
        "occurredAt",
        "action",
        "category",
        "resourceType",
        "status"
    ].includes(sort)
        ? sort
        : "occurredAt";

    /*
     * Calculate the offset for page-based pagination.
     * The controller/validation layer is responsible for validating
     * page and limit before they reach this service.
     */
    const skip = (page - 1) * limit;

    /*
     * Execute record retrieval and total-count calculation concurrently.
     * The _id tie-breaker makes ordering deterministic when multiple
     * records have the same primary sort value.
     *
     * Lean queries avoid the overhead of full Mongoose documents because
     * these records are read-only and will be serialized for responses.
     */
    const [events, total] = await Promise.all([
        AuditLog.find(filter)
            .sort({ [sortField]: sortDirection, _id: sortDirection })
            .skip(skip)
            .limit(limit)
            .lean(),
        AuditLog.countDocuments(filter)
    ]);

    return {
        events: (await populateAuditActors(events)).map((event) =>
            serializeAuditEvent(event)
        ),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

/**
 * Retrieve paginated platform-level audit records.
 *
 * Platform audit access is separate from organization audit access.
 * The base query only selects records explicitly marked with platform scope.
 *
 * Legacy membership hooks incorrectly used platform scope. Those records
 * remain stored for historical integrity, but membership lifecycle events
 * are excluded from platform audit APIs so tenant lifecycle activity is
 * not presented as platform-level activity.
 *
 * @param {Object} options - Platform audit query options.
 * @param {number} [options.page=1] - Requested page number.
 * @param {number} [options.limit=20] - Maximum records per page.
 * @param {string} [options.search] - Search term.
 * @param {string} [options.category] - Category filter.
 * @param {string} [options.action] - Action filter.
 * @param {string} [options.status] - Event status filter.
 * @param {string} [options.severity] - Severity filter.
 * @param {string} [options.resourceType] - Resource type filter.
 * @param {string} [options.actorId] - Actor identifier filter.
 * @param {string} [options.sort="occurredAt"] - Requested sort field.
 * @param {string} [options.order="desc"] - Sort direction.
 * @returns {Promise<Object>} Platform audit events and pagination metadata.
 */
export const listPlatformAuditLogs = async ({
    page = 1,
    limit = 20,
    search,
    category,
    action,
    status,
    severity,
    resourceType,
    actorId,
    sort = "occurredAt",
    order = "desc"
}) => {
    /*
     * Platform isolation:
     * Only platform-scoped records are eligible for this query.
     *
     * The membership exclusion is a compatibility safeguard for historical
     * records written by legacy hooks. These records are retained rather
     * than modified or deleted from the append-only audit history.
     */
    const filter = { scope: "platform", action: { $not: /^membership\./ } };

    if (category) {
        filter.category = category;
    }

    /*
     * Preserve the legacy membership exclusion when an action filter is
     * supplied. Both conditions must hold: the requested action must match,
     * and the action must not belong to the excluded membership namespace.
     */
    if (action) {
        filter.$and = [{ action }, { action: { $not: /^membership\./ } }];
    }

    if (status) {
        filter.status = status;
    }

    if (severity) {
        filter.severity = severity;
    }

    if (resourceType) {
        filter.resourceType = resourceType;
    }

    if (actorId) {
        filter.actorId = new mongoose.Types.ObjectId(actorId);
    }

    const searchFilter = buildSearchFilter(search);

    if (searchFilter) {
        Object.assign(filter, searchFilter);
    }

    /*
     * Restrict sorting to supported fields and normalize the direction.
     * A stable _id tie-breaker is used for consistent pagination.
     */
    const sortDirection = order === "asc" ? 1 : -1;

    const sortField = [
        "occurredAt",
        "action",
        "category",
        "resourceType",
        "status"
    ].includes(sort)
        ? sort
        : "occurredAt";

    const skip = (page - 1) * limit;

    /*
     * Fetch the current page and total matching record count concurrently.
     */
    const [events, total] = await Promise.all([
        AuditLog.find(filter)
            .sort({ [sortField]: sortDirection, _id: sortDirection })
            .skip(skip)
            .limit(limit)
            .lean(),
        AuditLog.countDocuments(filter)
    ]);

    return {
        events: (await populateAuditActors(events)).map((event) =>
            serializeAuditEvent(event)
        ),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

/**
 * Retrieve one audit record belonging to a specific organization.
 *
 * The record lookup combines the requested audit ID with the organization
 * scope and organization ID. This prevents an organization administrator
 * from retrieving an audit record belonging to another tenant by guessing
 * or supplying its identifier.
 *
 * After retrieval, actor information is enriched and resource context is
 * resolved to provide additional information for the detail response.
 *
 * @param {Object} options - Organization audit detail options.
 * @param {string} options.organizationId - Owning organization ID.
 * @param {string} options.id - Audit record ID.
 * @returns {Promise<Object>} Serialized audit record with context.
 * @throws {AppError} When no matching organization audit record exists.
 */
export const getOrganizationAuditLog = async ({ organizationId, id }) => {
    /*
     * Include all three conditions in the database query instead of
     * retrieving by ID first and checking organization ownership later.
     */
    const auditLog = await AuditLog.findOne({
        _id: id,
        scope: "organization",
        organizationId: new mongoose.Types.ObjectId(organizationId)
    }).lean();

    if (!auditLog) {
        throw new AppError(
            "Audit log was not found.",
            404,
            "AUDIT_LOG_NOT_FOUND"
        );
    }

    /*
     * Enrich the actor snapshot and resolve additional resource context.
     * The helper receives a one-record array to use the same enrichment
     * contract as the audit-list operations.
     */
    const [enriched] = await populateAuditActors([auditLog]);

    const context = await resolveAuditContext(enriched);

    const result = serializeAuditEvent(enriched);

    /*
     * Prefer the resource name already stored in the audit record.
     * Context resolution supplies a fallback when the snapshot has no name.
     */
    result.resource.name ||= context.resourceName || null;

    return { ...result, context };
};

/**
 * Retrieve one platform-level audit record.
 *
 * The lookup requires platform scope and applies the same legacy membership
 * exclusion used by the platform audit listing operation.
 *
 * This ensures a record hidden from platform audit listings cannot be
 * retrieved through the individual-record endpoint.
 *
 * @param {Object} options - Platform audit detail options.
 * @param {string} options.id - Audit record ID.
 * @returns {Promise<Object>} Serialized platform audit record with context.
 * @throws {AppError} When no matching platform audit record exists.
 */
export const getPlatformAuditLog = async ({ id }) => {
    /*
     * Apply platform scope and legacy membership exclusion directly
     * in the database query to maintain consistent access boundaries.
     */
    const auditLog = await AuditLog.findOne({
        _id: id,
        scope: "platform",
        action: { $not: /^membership\./ }
    }).lean();

    if (!auditLog) {
        throw new AppError(
            "Audit log was not found.",
            404,
            "AUDIT_LOG_NOT_FOUND"
        );
    }

    const [enriched] = await populateAuditActors([auditLog]);

    const context = await resolveAuditContext(enriched);

    const result = serializeAuditEvent(enriched);

    /*
     * Preserve the audit record's resource-name snapshot when available.
     * Resolved context is only used as a fallback.
     */
    result.resource.name ||= context.resourceName || null;

    return { ...result, context };
};
