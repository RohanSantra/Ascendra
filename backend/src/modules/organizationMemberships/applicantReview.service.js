/**
 * @file applicantReview.service.js
 * @module organizationMemberships/applicantReview.service.js
 * @description Provides tenant-scoped, application-only data for administrator
 * review of pending organization membership requests.
 */

import mongoose from "mongoose";

import AppError from "../../core/errors/AppError.js";
import OrganizationMembership from "./organizationMembership.model.js";
import {
    listMembershipHistory,
    recordMembershipReviewFeedback
} from "./history/membershipHistory.service.js";
import { lockMembershipAdministrator } from "./administration/membershipAdministrationLock.js";
import User from "../auth/user.model.js";
import ProfessionalProfile from "../users/professionalProfile/professionalProfile.model.js";
import { serializeProfessionalProfile } from "../users/professionalProfile/professionalProfile.serializer.js";
import TrainerProfile from "../trainerProfiles/trainerProfile.model.js";
import { listOrganizationMemberProfessionalDocuments } from "../users/professionalDocuments/professionalDocument.service.js";
import { createPrivateCloudinaryFileAccess } from "../users/professionalDocuments/professionalDocument.storage.service.js";

const notFound = () =>
    new AppError(
        "Pending membership request was not found in this organization.",
        404,
        "MEMBERSHIP_NOT_FOUND"
    );

const serializeTrainerProfile = (profile) => {
    if (!profile) return null;

    return {
        professionalDetails: {
            headline: profile.professionalDetails?.headline ?? "",
            bio: profile.professionalDetails?.bio ?? "",
            specialization: profile.professionalDetails?.specialization ?? "",
            currentDesignation:
                profile.professionalDetails?.currentDesignation ?? ""
        },
        experience: {
            industryYears: profile.experience?.industryYears ?? 0,
            teachingYears: profile.experience?.teachingYears ?? 0
        },
        competencies: (profile.competencySummary ?? [])
            .filter((item) => item.competency?.name)
            .map((item) => ({
                name: item.competency.name,
                level: item.level ?? null
            })),
        skills: (profile.skills ?? [])
            .filter((item) => item.skill?.name)
            .map((item) => ({
                name: item.skill.name,
                verified: Boolean(item.verified)
            }))
    };
};

const serializeHistory = (records) =>
    records.map((record) => ({
        id: record.id,
        action: record.action,
        occurredAt: record.occurredAt,
        actor: {
            name: record.actor?.name ?? "Former account",
            role: record.actor?.role ?? null
        },
        feedback:
            record.feedback ??
            (record.action === "rejected"
                ? (record.after?.rejectionReason ?? null)
                : null)
    }));

/**
 * Retrieves only information explicitly useful for reviewing a pending
 * application. The membership and all role-specific data are scoped to the
 * administrator's organization; private documents are limited to the
 * membership's applicationDocuments allowlist.
 */
export async function getPendingMembershipReview({ orgId, membershipId }) {
    const membership = await OrganizationMembership.findOne({
        _id: membershipId,
        org: orgId,
        status: "pending",
        endedAt: null
    })
        .select("org user role status requestedAt createdAt")
        .lean();

    if (!membership) throw notFound();

    const [user, profile, trainerProfile, documents, history] =
        await Promise.all([
            User.findById(membership.user)
                .select("firstName lastName email phone profileImage")
                .lean(),
            ProfessionalProfile.findOne({ user: membership.user })
                .select(
                    "headline bio qualifications experience skills interests"
                )
                .lean(),
            membership.role === "trainer"
                ? TrainerProfile.findOne({
                      org: orgId,
                      user: membership.user
                  })
                      .select(
                          "professionalDetails competencySummary skills experience"
                      )
                      .populate([
                          {
                              path: "competencySummary.competency",
                              select: "name",
                              match: { org: orgId }
                          },
                          {
                              path: "skills.skill",
                              select: "name",
                              match: { org: orgId }
                          }
                      ])
                      .lean()
                : null,
            listOrganizationMemberProfessionalDocuments({
                orgId: String(orgId),
                memberUserId: String(membership.user)
            }),
            listMembershipHistory({
                orgId,
                userId: membership.user,
                page: 1,
                limit: 50
            })
        ]);

    if (!user) {
        throw new AppError(
            "Applicant account was not found.",
            404,
            "MEMBERSHIP_APPLICANT_NOT_FOUND"
        );
    }

    let profileImage = null;
    if (
        user.profileImage?.storageProvider === "cloudinary" &&
        user.profileImage.storageKey
    ) {
        const access = createPrivateCloudinaryFileAccess({
            ...user.profileImage,
            _id: user._id,
            type: "profile_image",
            title: "Profile image",
            resourceType: "image"
        });
        profileImage = {
            url: access.url,
            expiresAt: access.expiresAt
        };
    }

    const professionalProfile = serializeProfessionalProfile(profile);
    const profileDetails = {
        headline: professionalProfile.headline,
        bio: professionalProfile.bio,
        qualifications: professionalProfile.qualifications,
        experience: professionalProfile.experience,
        skills: professionalProfile.skills,
        interests: professionalProfile.interests
    };

    return {
        membership: {
            id: String(membership._id),
            role: membership.role,
            status: membership.status,
            submittedAt: membership.requestedAt ?? membership.createdAt
        },
        applicant: {
            id: String(user._id),
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            phone: user.phone ?? null,
            profileImage
        },
        professionalProfile: profileDetails,
        trainerProfile: serializeTrainerProfile(trainerProfile),
        documents,
        history: serializeHistory(history.items)
    };
}

/**
 * Requests applicant corrections without changing membership status. The
 * feedback is recorded as an immutable, organization-scoped history event.
 */
export async function requestMembershipCorrection({
    orgId,
    membershipId,
    adminId,
    feedback
}) {
    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            await lockMembershipAdministrator({
                orgId,
                actorId: adminId,
                session
            });

            const membership = await OrganizationMembership.findOne({
                _id: membershipId,
                org: orgId,
                status: "pending",
                endedAt: null
            })
                .session(session)
                .lean();

            if (!membership) throw notFound();

            result = await recordMembershipReviewFeedback({
                membership,
                actorId: adminId,
                feedback,
                session
            });
        });
    } finally {
        await session.endSession();
    }

    return {
        id: String(result._id),
        action: result.action,
        feedback: result.feedback,
        occurredAt: result.occurredAt
    };
}
