/**
 * @file governanceGuard.model.js
 * @description Defines the global serialization guard for platform
 * administrator governance operations.
 *
 * Responsibilities:
 * - Maintain a single global governance lock document.
 * - Serialize concurrent changes to platform administrator availability.
 * - Protect last-administrator and governance-administrator invariants.
 *
 * The guard is separate from identityAuthorizationRevision:
 * - This model serializes governance changes across different users.
 * - The user authorization revision serializes changes to one identity.
 *
 * @module users/administration/governanceGuard.model.js
 */

import mongoose from "mongoose";

const { Schema, models, model } = mongoose;

/**
 * @name governanceGuardSchema
 * @description Stores the revision used to serialize global governance
 * operations.
 */
const governanceGuardSchema = new Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            immutable: true,
            trim: true
        },

        revision: {
            type: Number,
            required: true,
            default: 0,
            min: 0
        }
    },
    {
        timestamps: false,
        versionKey: false,
        strict: "throw"
    }
);

const GovernanceGuard =
    models.GovernanceGuard || model("GovernanceGuard", governanceGuardSchema);

export default GovernanceGuard;
