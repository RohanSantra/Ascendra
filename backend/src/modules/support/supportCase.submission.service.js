/**
 * @file supportCase.submission.service.js
 * @description Implements support-case submission and initial case setup.
 *
 * Responsibilities:
 * - Validate issue categories against current platform settings.
 * - Enforce organization and platform submission boundaries.
 * - Automatically classify sensitive issue categories as confidential.
 * - Resolve initial eligible handlers.
 * - Create the support case with its initial reference and history.
 * - Record the submission audit event.
 * - Queue notifications for the reporter and eligible handlers.
 *
 * Security boundaries:
 * - Organization submissions require an organization context.
 * - Platform administrators cannot submit support cases in any scope.
 * - Confidential cases must be submitted directly to Platform Support.
 * - Sensitive categories are automatically treated as confidential.
 * - Confidential cases are initially authorized only for eligible platform
 *   administrators with the confidential_cases permission.
 * - The reporter is excluded from the initial handler notification list.
 *
 * Transaction behavior:
 * - Supports an optional externally managed MongoDB session.
 * - When a session is supplied, the caller owns the transaction lifecycle.
 * - Otherwise, this service creates and manages its own transaction.
 *
 * @module support/supportCase.submission.service.js
 */

import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import SupportCase from "./supportCase.model.js";

import User from "../auth/user.model.js";
import OrganizationMembership from "../organizationMemberships/organizationMembership.model.js";
import PlatformSettings from "../settings/platformSettings.model.js";

import { audit, notify } from "./shared/supportCase.notification.service.js";
import { projectCase } from "./shared/supportCase.access.service.js";

import AppError from "../../core/errors/AppError.js";

/**
 * Creates the intentionally generic error returned when an organization
 * submission is attempted without a valid organization access context.
 *
 * @returns {AppError} Generic support-case not-found error.
 */
function deny() {
    return new AppError(
        "Support case not found or access is not authorized.",
        404,
        "CASE_NOT_FOUND"
    );
}

/**
 * Submits a new support case.
 *
 * The submission workflow:
 * 1. Checks whether the requested category is enabled.
 * 2. Validates the requested submission scope.
 * 3. Determines whether the case must be confidential.
 * 4. Resolves the initial handler candidates.
 * 5. Creates the case and its initial history entry.
 * 6. Records the audit event.
 * 7. Queues notifications for the reporter and eligible handlers.
 *
 * The generated reference uses cryptographically secure random bytes.
 * Confidential cases receive an explicit authorizedHandlers list, while
 * ordinary cases retain an empty list.
 *
 * @param {Object} context Authenticated support access context.
 * @param {string} context.userId Authenticated reporter identifier.
 * @param {string} context.scope Submission scope: platform or organization.
 * @param {string} [context.orgId] Active organization identifier.
 * @param {string} [context.role] Organization role.
 * @param {string} [context.platformRole] Platform role.
 * @param {Object} data Validated support-case submission data.
 * @param {Object} [options] Submission execution options.
 * @param {import("mongoose").ClientSession} [options.session]
 *        Optional externally managed MongoDB transaction session.
 * @returns {Promise<Object>} Newly created caller-safe support case.
 * @throws {AppError} If a platform administrator submits a case, the
 *         category is disabled, or the submission scope violates security
 *         rules.
 */
export async function submitCase(context, data, options = {}) {
    if (context.platformRole === "platform_admin") {
        throw new AppError(
            "Platform administrators cannot submit support cases.",
            403,
            "PLATFORM_SUPPORT_SUBMISSION_FORBIDDEN"
        );
    }

    // Read the current platform issue-category configuration before
    // accepting a submission.
    const settings = await PlatformSettings.findOne({
        key: "platform"
    })
        .select("issueCategories")
        .lean();

    if (settings && !settings.issueCategories.includes(data.category)) {
        throw new AppError(
            "This issue category is not currently enabled.",
            422,
            "ISSUE_CATEGORY_DISABLED"
        );
    }

    // Confidential submissions must enter the platform support boundary
    // directly; organization cases must not become confidential tenant cases.
    if (data.confidential && context.scope !== "platform") {
        throw new AppError(
            "Confidential cases must go directly to Platform Support.",
            422,
            "CONFIDENTIAL_DESTINATION_REQUIRED"
        );
    }

    if (
        context.scope === "organization" &&
        (!context.orgId || context.platformRole === "platform_admin")
    ) {
        throw deny();
    }

    // Sensitive categories are confidential even if the client did not
    // explicitly request confidential handling.
    const confidential =
        data.confidential ||
        ["security", "privacy", "data_exposure", "misconduct"].includes(
            data.category
        );

    if (confidential && context.scope !== "platform") {
        throw new AppError(
            "Use Platform Support for security, privacy or misconduct reports.",
            422,
            "CONFIDENTIAL_DESTINATION_REQUIRED"
        );
    }

    let handlers;

    if (context.scope === "platform") {
        // Platform cases are initially visible to active platform
        // administrators. Confidential cases narrow this group to
        // administrators with explicit confidential-case permission.
        handlers = await User.find({
            platformRole: "platform_admin",
            status: "active",
            ...(confidential && {
                platformPermissions: "confidential_cases"
            })
        })
            .select("_id")
            .lean();
    } else {
        // Organization cases are initially routed to approved
        // organization administrators only.
        handlers = await OrganizationMembership.find({
            org: context.orgId,
            role: "admin",
            status: "approved"
        })
            .select("user")
            .lean();
    }

    // Normalize the different handler query result shapes and exclude the
    // reporter so a user cannot receive their own handler notification.
    const handlerIds = handlers
        .map((handler) => handler.user ?? handler._id)
        .filter((id) => String(id) !== String(context.userId));

    // A supplied session means the caller controls transaction ownership.
    // This is required by workflows such as organization-case escalation,
    // which create a platform case as part of a larger transaction.
    const session = options.session ?? (await mongoose.startSession());

    let item;

    try {
        const write = async () => {
            // Generate a unique, non-sequential support reference.
            const reference = `ASC-${randomBytes(8)
                .toString("hex")
                .toUpperCase()}`;

            [item] = await SupportCase.create(
                [
                    {
                        ...data,

                        scope: context.scope,

                        org:
                            context.scope === "organization"
                                ? context.orgId
                                : null,

                        reporter: context.userId,

                        reporterRole:
                            context.platformRole === "platform_admin"
                                ? "platform_admin"
                                : (context.role ?? "user"),

                        reference,
                        confidential,

                        // Only confidential cases require an explicit
                        // per-case handler authorization list.
                        authorizedHandlers: confidential ? handlerIds : [],

                        history: [
                            {
                                action: "submitted",
                                actor: context.userId
                            }
                        ]
                    }
                ],
                { session }
            );

            // Initial audit and notifications share the case-creation
            // transaction to avoid recording an incomplete submission.
            await audit(context, item, "support.case.submitted", session);

            await notify(
                item,
                context.userId,
                `case:${item._id}:submitted`,
                session
            );

            for (const id of handlerIds) {
                await notify(item, id, `case:${item._id}:received`, session);
            }
        };

        if (options.session) {
            // Do not commit or close a session owned by the caller.
            await write();
        } else {
            await session.withTransaction(write);
        }
    } finally {
        // Release only sessions created by this service.
        if (!options.session) {
            await session.endSession();
        }
    }

    // Return the same caller-aware projection used by case retrieval.
    return projectCase(context, item.toObject());
}
