/**
 * @file membershipAdministrationLock.js
 * @module organizationMemberships/administration/membershipAdministrationLock.js
 * @description Provides transactional locking and authorization checks for
 * sensitive organization membership administration operations.
 *
 * The module serializes membership administration changes at the
 * organization level and revalidates the acting administrator inside
 * the active MongoDB transaction.
 *
 * It coordinates organization availability, identity authorization,
 * and current organization administrator membership checks before
 * allowing a protected membership operation to proceed.
 *
 * @security The acting user must have an active identity, must not be a
 * platform administrator, and must hold an approved, non-ended
 * administrator membership in the target organization.
 *
 * @transaction The organization revision increment and identity
 * authorization lock participate in the caller's transaction. Callers
 * must provide an active MongoDB session.
 */

import Organization from "../../organizations/organization.model.js";
import OrganizationMembership from "../organizationMembership.model.js";
import { lockIdentityAuthorization } from "../../auth/identityAuthorization.service.js";
import AppError from "../../../core/errors/AppError.js";

/**
 * @name lockMembershipAdministrator
 * @description Acquires the organization-level membership administration
 * lock and verifies that the acting user is still authorized to perform
 * a sensitive membership administration operation.
 *
 * The organization revision increment serializes competing administration
 * operations within the same organization. The actor's identity
 * authorization is then locked and checked alongside their current
 * administrator membership.
 *
 * All checks execute within the caller-provided transaction so that
 * authorization cannot be separated from the protected write operation.
 *
 * @param {object} options - Transactional authorization options.
 * @param {string|import("mongoose").Types.ObjectId} options.orgId
 * - Target organization identifier.
 * @param {string|import("mongoose").Types.ObjectId} options.actorId
 * - Identifier of the user performing the operation.
 * @param {import("mongoose").ClientSession} options.session
 * - Active MongoDB transaction session.
 *
 * @returns {Promise<void>} Resolves when the administrator is authorized.
 *
 * @throws {AppError} ORGANIZATION_NOT_AVAILABLE when the organization
 * does not exist or is no longer active.
 *
 * @throws {AppError} FORBIDDEN when the actor is inactive, is a platform
 * administrator, or does not have an approved and non-ended organization
 * administrator membership.
 */
export async function lockMembershipAdministrator({ orgId, actorId, session }) {
    /**
     * Incrementing the organization revision creates a write conflict
     * between concurrent membership administration transactions targeting
     * the same organization.
     *
     * Timestamps are disabled because this revision increment is an internal
     * concurrency-control operation, not a business-level organization update.
     */
    const organization = await Organization.findOneAndUpdate(
        {
            _id: orgId,
            status: "active"
        },
        {
            $inc: {
                membershipAdministrationRevision: 1
            }
        },
        {
            session,
            returnDocument: "after",
            timestamps: false
        }
    )
        .select("_id")
        .lean();

    if (!organization) {
        throw new AppError(
            "The organization is no longer active.",
            409,
            "ORGANIZATION_NOT_AVAILABLE"
        );
    }

    /**
     * Lock and retrieve the actor's identity authorization state within
     * the same transaction.
     *
     * This protects the operation against concurrent identity changes
     * that could invalidate the actor's authorization.
     */
    const actor = await lockIdentityAuthorization(actorId, session);

    /**
     * Recheck the administrator membership directly inside the transaction.
     *
     * The endedAt condition prevents historical administrator memberships
     * from authorizing new operations after their lifecycle has ended.
     */
    const membership = await OrganizationMembership.findOne({
        org: orgId,
        user: actorId,
        role: "admin",
        status: "approved",
        endedAt: null
    })
        .select("_id")
        .session(session)
        .lean();

    /**
     * Platform administrators are platform operators rather than
     * organization members and must not gain tenant-level administrative
     * authority through this operation.
     */
    if (
        actor.status !== "active" ||
        actor.platformRole === "platform_admin" ||
        !membership
    ) {
        throw new AppError(
            "An active organization administrator is required.",
            403,
            "FORBIDDEN"
        );
    }
}
