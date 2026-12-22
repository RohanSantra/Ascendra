/**
 * @file auditLog.repository.js
 * @module auditLogs/auditLog.repository.js
 * @description Encapsulates database reads and writes for append-only audit events and scoped audit browsing.
 */

/*
 * Audit Log Repository
 *
 * Owns all persistence operations for audit records.
 *
 * This layer deliberately contains no request handling, authorization,
 * payload sanitization, or response formatting. Tenant and platform scope
 * restrictions are supplied by the service as explicit query filters.
 */

import AuditLog from "./auditLog.model.js";

/**
 * Persist a new audit event.
 *
 * When a session is supplied, the event participates in the caller's
 * transaction. This is important when the audited business operation and
 * its audit record must commit or roll back together.
 *
 * @param {Object} payload - Validated and sanitized audit event data.
 * @param {Object} [options]
 * @param {import("mongoose").ClientSession|null} [options.session=null]
 * @returns {Promise<Object>} The created Mongoose document.
 */
export const createAuditLog = async (payload, { session = null } = {}) => {
    if (session) {
        const [event] = await AuditLog.create([payload], { session });
        return event;
    }

    return AuditLog.create(payload);
};

/**
 * Retrieve a paginated set of audit records.
 *
 * The caller is responsible for constructing a properly scoped filter.
 *
 * @param {Object} options
 * @param {Object} options.filter - MongoDB filter.
 * @param {Object} options.sort - MongoDB sort definition.
 * @param {number} options.skip - Number of records to skip.
 * @param {number} options.limit - Maximum records to retrieve.
 * @returns {Promise<Array<Object>>} Lean audit records.
 */
export const findAuditLogs = async ({ filter, sort, skip, limit }) =>
    AuditLog.find(filter).sort(sort).skip(skip).limit(limit).lean();

/**
 * Count audit records matching a filter.
 *
 * @param {Object} filter - MongoDB filter.
 * @returns {Promise<number>} Matching record count.
 */
export const countAuditLogs = async (filter) => AuditLog.countDocuments(filter);

/**
 * Retrieve one audit record using the supplied scope-aware filter.
 *
 * @param {Object} filter - MongoDB filter.
 * @returns {Promise<Object|null>} Lean audit record or null.
 */
export const findAuditLog = async (filter) => AuditLog.findOne(filter).lean();
