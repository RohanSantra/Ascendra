/**
 * @file organizationMembership.model.js
 * @module organizationMemberships/organizationMembership.model.js
 * @description Defines persistence schemas and indexes for organization applications and membership lifecycle.
 */

import { installBusinessEventHooks } from "../notifications/events/businessEventHooks.js";
import {
    captureMembershipBeforeSave,
    recordMembershipAfterSave
} from "./history/membershipHistory.service.js";
import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

/**
 * Represents a user's membership and role within an organization.
 *
 * Membership approval is separate from trainer eligibility approval.
 * A trainer can have an approved membership while their TrainerProfile
 * is still pending review.
 *
 * @name organizationMembershipSchema
 */
const organizationMembershipSchema = new Schema(
    {
        org: {
            type: Schema.Types.ObjectId,
            ref: "Organization",
            required: true
        },
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        role: {
            type: String,
            enum: ["admin", "trainer", "trainee"],
            required: true
        },
        status: {
            type: String,
            enum: ["pending", "approved", "rejected", "suspended"],
            default: "pending",
            required: true
        },
        applicationDocuments: [
            { type: Schema.Types.ObjectId, ref: "ProfessionalDocument" }
        ],
        joinedAt: {
            type: Date,
            default: null
        },
        requestedAt: { type: Date, default: null },
        approvedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        approvedAt: {
            type: Date,
            default: null
        },
        rejectedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        rejectedAt: {
            type: Date,
            default: null
        },
        rejectionReason: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: null
        },
        suspendedAt: {
            type: Date,
            default: null
        },
        suspendedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        endedAt: {
            type: Date,
            default: null
        },
        endedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        endReason: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: null
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

/**
 * Prevents a user from having duplicate membership records
 * within the same organization.
 */
organizationMembershipSchema.index(
    { org: 1, user: 1 },
    {
        unique: true,
        name: "membership_org_user_unique"
    }
);

/**
 * Enforces Ascendra's one-active-approved-membership policy.
 * Rejected, pending, suspended and historical records remain available.
 */
organizationMembershipSchema.index(
    { user: 1 },
    {
        unique: true,
        partialFilterExpression: { status: "approved", endedAt: null },
        name: "membership_one_active_approved_per_user"
    }
);

/**
 * Supports organization membership lists filtered by role and status.
 */
organizationMembershipSchema.index(
    { org: 1, role: 1, status: 1 },
    { name: "membership_org_role_status" }
);

/**
 * Supports retrieving a user's memberships and approval states.
 */
organizationMembershipSchema.index(
    { user: 1, status: 1 },
    { name: "membership_user_status" }
);

installBusinessEventHooks(organizationMembershipSchema, {
    domain: "membership",
    recipient: "user",
    category: "membership",
    title: "Organization membership",
    path: "/workspace/memberships",
    account: true,
    auditOrganization: true,
    watch: ["role", "endedAt"],
    beforeSave: captureMembershipBeforeSave,
    afterSave: recordMembershipAfterSave
});

const OrganizationMembership =
    models.OrganizationMembership ||
    model("OrganizationMembership", organizationMembershipSchema);

/**
 * Defines the exported organization membership used by this module.
 */
export default OrganizationMembership;
