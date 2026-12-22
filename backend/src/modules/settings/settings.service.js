/**
 * @file settings.service.js
 * @description Implements platform-wide and organization-specific settings
 * retrieval and updates.
 *
 * Responsibilities:
 * - Retrieve public and administrator-only platform settings.
 * - Retrieve organization settings within the active tenant context.
 * - Apply optimistic concurrency checks using settings revisions.
 * - Persist settings updates and their audit events atomically.
 *
 * @module settings/settings.service.js
 */

import mongoose from "mongoose";

import PlatformSettings from "./platformSettings.model.js";
import Organization from "../organizations/organization.model.js";

import { caseCategories } from "../support/supportCase.validation.js";
import { recordAuditEvent } from "../auditLogs/auditLog.service.js";

import AppError from "../../core/errors/AppError.js";
import { env } from "../../config/index.js";

/**
 * Retrieves the limited platform configuration needed by authenticated
 * users to access support-related functionality.
 *
 * Private settings such as application availability and configuration
 * details are deliberately excluded.
 *
 * @returns {Promise<Object>} Public support configuration.
 */
export async function getPublicPlatformSettings() {
    const record = await PlatformSettings.findOne({ key: "platform" })
        .select("supportEmail issueCategories -_id")
        .lean();

    return (
        record ?? {
            supportEmail: "",
            issueCategories: caseCategories
        }
    );
}

/**
 * Retrieves platform settings for an authenticated platform administrator.
 *
 * Infrastructure configuration is represented by boolean indicators.
 * Credentials and secrets are never included in the returned object.
 *
 * @returns {Promise<Object>} Platform settings and configuration indicators.
 */
export async function getPlatformSettings() {
    const record = await PlatformSettings.findOne({ key: "platform" })
        .select("-key -updatedBy -_id")
        .lean();

    return {
        ...(record ?? {
            revision: 0,
            supportEmail: "",
            issueCategories: caseCategories,
            allowOrganizationApplications: true
        }),
        emailConfigured: Boolean(
            env.email?.host && env.email?.port && env.email?.from
        ),
        mediaConfigured: Boolean(
            process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
        )
    };
}

/**
 * Updates platform-wide settings using optimistic concurrency control.
 *
 * The expected revision must match the currently persisted revision.
 * The settings update and its audit event execute within one transaction,
 * ensuring an audit record cannot be committed independently of the change.
 *
 * @param {Object} params
 * @param {Object} params.data Validated settings update fields.
 * @param {number} params.expectedRevision Revision supplied by the client.
 * @param {string} params.userId Authenticated platform administrator ID.
 * @returns {Promise<Object>} Updated platform settings.
 * @throws {AppError} If another update has changed the settings.
 */
export async function updatePlatformSettings({
    data,
    expectedRevision,
    userId
}) {
    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            result = await PlatformSettings.findOneAndUpdate(
                {
                    key: "platform",
                    revision: expectedRevision
                },
                {
                    $set: {
                        ...data,
                        updatedBy: userId
                    },
                    $inc: {
                        revision: 1
                    }
                },
                {
                    // A missing singleton record may be initialized only
                    // by a client submitting the initial revision (zero).
                    upsert: expectedRevision === 0,
                    returnDocument: "after",
                    runValidators: true,
                    session
                }
            ).lean();

            if (!result) {
                throw new AppError(
                    "Settings changed. Reload before saving.",
                    409,
                    "SETTINGS_CONFLICT"
                );
            }

            await recordAuditEvent({
                scope: "platform",
                actor: {
                    id: userId,
                    type: "platform_admin"
                },
                action: "settings.platform.updated",
                category: "security",
                description: "Platform settings updated.",
                resource: {
                    type: "platform_settings",
                    id: "platform"
                },
                status: "success",
                severity: "warning",
                metadata: data,
                session
            });
        });
    } catch (error) {
        // A concurrent first-time initialization can produce a duplicate
        // key error because the singleton record has a unique key index.
        if (error.code === 11000) {
            throw new AppError(
                "Settings changed. Reload before saving.",
                409,
                "SETTINGS_CONFLICT"
            );
        }

        throw error;
    } finally {
        await session.endSession();
    }

    return result;
}

/**
 * Retrieves settings for the authenticated user's active organization.
 *
 * The organization ID comes from the authenticated tenant context rather
 * than a client-supplied request parameter.
 *
 * @param {string} organizationId Active organization identifier.
 * @returns {Promise<Object>} Organization settings.
 */
export async function getOrganizationSettings(organizationId) {
    const org = await Organization.findById(organizationId)
        .select(
            "name description contactEmail contactPhone settings.timezone settingsRevision"
        )
        .lean();

    return {
        name: org.name,
        description: org.description ?? "",
        contactEmail: org.contactEmail ?? "",
        contactPhone: org.contactPhone ?? "",
        timezone: org.settings?.timezone ?? "Asia/Kolkata",
        revision: org.settingsRevision ?? 0
    };
}

/**
 * Updates settings for an organization using optimistic concurrency control.
 *
 * The organization update and its audit event are committed together.
 * Revision zero supports organizations that predate the settingsRevision
 * field; subsequent updates must match the persisted revision.
 *
 * @param {Object} params
 * @param {string} params.organizationId Active organization identifier.
 * @param {string} params.userId Authenticated administrator identifier.
 * @param {Object} params.data Validated organization settings fields.
 * @param {string} params.timezone Validated IANA timezone.
 * @param {number} params.expectedRevision Client's expected revision.
 * @returns {Promise<Object>} Updated organization settings summary.
 * @throws {AppError} If another update has changed the settings.
 */
export async function updateOrganizationSettings({
    organizationId,
    userId,
    data,
    timezone,
    expectedRevision
}) {
    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            result = await Organization.findOneAndUpdate(
                {
                    _id: organizationId,
                    ...(expectedRevision === 0
                        ? {
                              $or: [
                                  { settingsRevision: 0 },
                                  { settingsRevision: { $exists: false } }
                              ]
                          }
                        : {
                              settingsRevision: expectedRevision
                          })
                },
                {
                    $set: {
                        ...data,
                        "settings.timezone": timezone
                    },
                    $inc: {
                        settingsRevision: 1
                    }
                },
                {
                    returnDocument: "after",
                    runValidators: true,
                    session
                }
            )
                .select("name settingsRevision")
                .lean();

            if (!result) {
                throw new AppError(
                    "Settings changed. Reload before saving.",
                    409,
                    "SETTINGS_CONFLICT"
                );
            }

            await recordAuditEvent({
                scope: "organization",
                organizationId,
                actor: {
                    id: userId,
                    type: "user",
                    role: "admin"
                },
                action: "settings.organization.updated",
                category: "organization",
                description:
                    "Organization contact details and timezone updated.",
                resource: {
                    type: "organization",
                    id: organizationId
                },
                status: "success",
                severity: "info",
                metadata: { timezone },
                session
            });
        });
    } finally {
        await session.endSession();
    }

    return result;
}
