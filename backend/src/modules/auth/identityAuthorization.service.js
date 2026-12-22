/**
 * @file identityAuthorization.service.js
 * Identity Authorization Service
 *
 * Provides transaction-level safeguards for authorization-changing
 * operations involving user identities.
 *
 * Responsibilities:
 * - Serialize concurrent authorization changes on the same user.
 * - Revalidate the live identity before granting tenant membership.
 * - Prevent platform administrators from acquiring organization
 *   memberships.
 * - Prevent inactive accounts from receiving organization memberships.
 *
 * Authorization model:
 * Platform administrators are platform operators and must remain separate
 * from organization-member identities.
 *
 * A user document contains an internal authorizationRevision field.
 * Authorization-changing workflows increment this field inside their
 * transaction to create a write conflict with concurrent transactions
 * attempting to modify authorization state for the same identity.
 *
 * Important:
 * Callers own the MongoDB transaction and must invoke the locking
 * operation before performing the associated authorization change.
 *
 * @module auth/identityAuthorization.service.js
 * @description Provides transaction-safe identity authorization safeguards.
 */

import User from "./user.model.js";
import AppError from "../../core/errors/AppError.js";

/**
 * Serialize authorization-changing workflows for the same user identity.
 *
 * Every authorization-changing workflow must acquire this write inside
 * its transaction before granting tenant membership or changing the
 * platform role.
 *
 * Incrementing authorizationRevision creates a write against the user
 * document. Concurrent transactions attempting the same operation
 * therefore cannot both safely commit based on stale authorization
 * snapshots; MongoDB transaction conflicts and retries provide the
 * serialization mechanism.
 *
 * The revision is an internal concurrency-control field:
 * - It is not an authentication token claim.
 * - It does not represent a profile version.
 * - It does not modify normal Mongoose timestamps.
 *
 * The caller owns the session and transaction lifecycle.
 *
 * @param {string|import("mongoose").Types.ObjectId} userId
 * Subject user identifier.
 * @param {import("mongoose").ClientSession} session
 * Caller-owned MongoDB transaction session.
 * @returns {Promise<Object>} Minimal current authorization state.
 * @throws {Error} When no active transaction is supplied.
 * @throws {AppError} When the user does not exist.
 */
export async function lockIdentityAuthorization(userId, session) {
    /*
     * Authorization locks must never be acquired outside a transaction.
     * The caller is responsible for starting, committing, aborting,
     * and ending the session.
     */
    if (
        !session ||
        (typeof session.inTransaction === "function" &&
            !session.inTransaction())
    ) {
        throw new Error(
            "Identity authorization changes require a transaction."
        );
    }

    /*
     * Increment the internal authorization revision to serialize
     * concurrent authorization-changing operations for this identity.
     *
     * timestamps: false prevents this internal concurrency-control write
     * from changing the user's profile updatedAt timestamp.
     */
    const user = await User.findOneAndUpdate(
        {
            _id: userId
        },
        {
            $inc: {
                authorizationRevision: 1
            }
        },
        {
            session,
            returnDocument: "after",
            timestamps: false
        }
    )
        .select("_id platformRole status")
        .lean();

    if (!user) {
        throw new AppError(
            "User account was not found.",
            404,
            "USER_NOT_FOUND"
        );
    }

    return user;
}

/**
 * Require an eligible tenant identity before granting organization access.
 *
 * Acquires the authorization write lock and then checks the latest
 * authorization state inside the caller's transaction.
 *
 * A tenant membership grant is rejected when:
 * - The identity has the platform_admin role.
 * - The account is not active.
 *
 * Platform administrators must use a separate tenant identity rather
 * than acquiring organization membership through a platform account.
 *
 * This function does not create or modify organization memberships.
 * The calling membership workflow remains responsible for enforcing
 * membership rules, including the single-active-organization policy.
 *
 * @param {string|import("mongoose").Types.ObjectId} userId
 * Target user identifier.
 * @param {import("mongoose").ClientSession} session
 * Caller-owned MongoDB transaction session.
 * @returns {Promise<Object>} Verified user authorization state.
 * @throws {Error} When the transaction is missing or inactive.
 * @throws {AppError} When the user does not exist, is a platform
 * administrator, or is not active.
 */
export async function requireTenantIdentityForWrite(userId, session) {
    /*
     * Lock first, then evaluate the authorization state returned by
     * the transactional write.
     */
    const user = await lockIdentityAuthorization(userId, session);

    /*
     * Platform-level operators cannot become organization members.
     */
    if (user.platformRole === "platform_admin") {
        throw new AppError(
            "Use a separate tenant identity; platform administrators cannot hold organization memberships.",
            409,
            "TENANT_IDENTITY_CONFLICT"
        );
    }

    /*
     * Only active accounts may receive organization memberships.
     */
    if (user.status !== "active") {
        throw new AppError(
            "An active account is required for organization membership changes.",
            409,
            "TENANT_IDENTITY_INACTIVE"
        );
    }

    return user;
}
