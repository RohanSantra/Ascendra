#!/usr/bin/env node

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
    connectDatabase,
    disconnectDatabase,
    env
} from "../src/config/index.js";
import User from "../src/modules/auth/user.model.js";
import Organization from "../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../src/modules/organizationMemberships/organizationMembership.model.js";
import Course from "../src/modules/courses/course.model.js";
import Enrollment from "../src/modules/enrollments/enrollment.model.js";
import {
    DEMO_APPLICATION_STATUS_KEYS,
    demoSeedApplicantUserId,
    isDemoSeedCoreUser,
    isDemoSeedCourse,
    isDemoSeedOrganization
} from "./lib/demo-seed-identities.js";

const backendDirectory = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    ".."
);

export function parseArgs(argv) {
    const options = { dataset: "ascendra-demo-v1", help: false };
    for (let index = 0; index < argv.length; index += 1) {
        const [name, ...inline] = argv[index].split("=");
        if (name === "--help" || name === "-h") options.help = true;
        else if (name === "--dataset") {
            options.dataset = inline.length ? inline.join("=") : argv[++index];
            if (!options.dataset || options.dataset.startsWith("--")) {
                throw new Error("--dataset requires a dataset namespace.");
            }
        } else {
            throw new Error(`Unknown manual-guide option: ${argv[index]}.`);
        }
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error("Invalid --dataset namespace.");
    }
    return options;
}

export function renderManualTestGuide({
    dataset,
    generatedAt,
    organizations,
    accounts,
    courses,
    enrollments
}) {
    const lines = [
        "# Ascendra local manual-testing guide",
        "",
        `- Dataset: \`${dataset}\``,
        `- Generated: ${generatedAt}`,
        "- All synthetic core and applicant accounts use the locally configured `DEMO_SEED_PASSWORD`; the password value is not stored in this guide.",
        "- The operational platform administrator is not a demo account; use the separate permission-free platform preview in the explorer.",
        "- Test only in a local or isolated development environment.",
        "",
        "## Organizations",
        "",
        ...organizations.map(
            (organization) =>
                `- ${organization.name} (\`${organization.slug}\`)`
        ),
        "",
        "## Sign-in accounts",
        "",
        "| Organization | Role | Name | Email |",
        "| --- | --- | --- | --- |",
        ...accounts.map(
            (account) =>
                `| ${account.organization} | ${account.role} | ${account.name} | \`${account.email}\` |`
        ),
        "",
        "## Course scenarios",
        "",
        "| Organization | Course | Status | Enrollment policy |",
        "| --- | --- | --- | --- |",
        ...courses.map(
            (course) =>
                `| ${course.organization} | ${course.title} | ${course.status} | ${course.enrollmentMode} |`
        ),
        "",
        "## Suggested role workflow",
        "",
        "1. As an organization administrator, inspect organization membership and trainer approvals.",
        "2. As a trainer, review assigned courses, curriculum materials, assessment attempts, and learner progress.",
        "3. As a trainee, use an open course to enroll; use approval-required and invitation-only courses to test their respective access paths.",
        "4. Complete required course materials and pass the evaluated assessment before checking completion, feedback, and certificate eligibility.",
        "5. Confirm another organization cannot access these records, then sign out and switch accounts.",
        "",
        "## Enrollment records",
        "",
        `The dataset currently contains ${enrollments.length} enrollment records for these seeded courses.`,
        "The guide contains account identifiers only; use the password configured in the local backend environment.",
        ""
    ];

    return `${lines.join("\n")}\n`;
}

export async function generateManualTestGuide({
    dataset = "ascendra-demo-v1",
    outputDirectory = path.join(
        backendDirectory,
        ".local-backups",
        "manual-testing"
    )
} = {}) {
    if (env.nodeEnv === "production") {
        throw new Error("Refusing to generate a demo guide in production.");
    }

    await connectDatabase();
    try {
        if (/prod|production|live/i.test(mongoose.connection.name)) {
            throw new Error(
                `Refusing to inspect production-looking database '${mongoose.connection.name}'.`
            );
        }

        const slug = dataset
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        const prefix = `demo-${slug}-`.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const organizations = (
            await Organization.find({
                slug: new RegExp(`^${prefix}`),
                status: "active"
            })
                .select("_id slug name")
                .lean()
        ).filter((organization) =>
            isDemoSeedOrganization(dataset, organization)
        );
        if (!organizations.length) {
            throw new Error(
                `No core-seeded organizations were found for dataset '${dataset}'.`
            );
        }
        const organizationById = new Map(
            organizations.map((organization) => [
                String(organization._id),
                organization
            ])
        );
        const orgIds = organizations.map((organization) => organization._id);
        const [memberships, candidateCourses] = await Promise.all([
            OrganizationMembership.find({
                org: { $in: orgIds },
                status: "approved",
                endedAt: null
            })
                .select("org user role")
                .lean(),
            Course.find({
                org: { $in: orgIds },
                status: { $ne: "cancelled" }
            })
                .select("_id org title status enrollmentMode")
                .lean()
        ]);
        const coreMemberships = memberships.filter((membership) =>
            isDemoSeedCoreUser(
                dataset,
                organizationById.get(String(membership.org)),
                membership.user
            )
        );
        const applicantUserIds = organizations.flatMap((organization) =>
            DEMO_APPLICATION_STATUS_KEYS.map((statusKey) =>
                demoSeedApplicantUserId(dataset, organization._id, statusKey)
            )
        );
        const users = await User.find({
            _id: {
                $in: [
                    ...coreMemberships.map((membership) => membership.user),
                    ...applicantUserIds
                ]
            }
        })
            .select("firstName lastName email")
            .lean();
        const userById = new Map(users.map((user) => [String(user._id), user]));
        const memberAccounts = coreMemberships.flatMap((membership) => {
            const user = userById.get(String(membership.user));
            const organization = organizationById.get(String(membership.org));
            if (!user || !organization) return [];
            return [
                {
                    organization: organization.name,
                    role: membership.role,
                    name: `${user.firstName} ${user.lastName}`,
                    email: user.email
                }
            ];
        });
        const applicationOrganizations = await Organization.find({
            createdBy: { $in: applicantUserIds }
        })
            .select("name slug status createdBy")
            .lean();
        const applicantAccounts = applicationOrganizations.flatMap(
            (application) => {
                const user = userById.get(String(application.createdBy));
                if (!user) return [];
                return [
                    {
                        organization: application.name,
                        role: `applicant (${application.status})`,
                        name: `${user.firstName} ${user.lastName}`,
                        email: user.email
                    }
                ];
            }
        );
        const accounts = [...memberAccounts, ...applicantAccounts];
        const selectedCourses = candidateCourses.filter((course) =>
            isDemoSeedCourse(
                dataset,
                organizationById.get(String(course.org)),
                course._id
            )
        );
        const courses = selectedCourses.map((course) => ({
            organization: organizationById.get(String(course.org)).name,
            title: course.title,
            status: course.status,
            enrollmentMode: course.enrollmentMode
        }));
        const enrollments = selectedCourses.length
            ? await Enrollment.find({
                  org: { $in: orgIds },
                  course: { $in: selectedCourses.map((course) => course._id) }
              })
                  .select("_id")
                  .lean()
            : [];
        const generatedAt = new Date().toISOString();
        const guide = renderManualTestGuide({
            dataset,
            generatedAt,
            organizations,
            accounts,
            courses,
            enrollments
        });
        await mkdir(outputDirectory, { recursive: true });
        const outputPath = path.join(outputDirectory, `${slug}-guide.md`);
        const manifestPath = path.join(
            outputDirectory,
            `${slug}-manifest.json`
        );
        const manifest = {
            generatedAt,
            dataset,
            organizationCount: organizations.length,
            accountCount: accounts.length,
            courseCount: courses.length,
            enrollmentCount: enrollments.length,
            organizations,
            accounts,
            courses
        };
        await writeFile(outputPath, guide, "utf8");
        await writeFile(
            manifestPath,
            `${JSON.stringify(manifest, null, 2)}\n`,
            "utf8"
        );
        return {
            outputPath,
            manifestPath,
            accountCount: accounts.length,
            courseCount: courses.length,
            enrollmentCount: enrollments.length
        };
    } finally {
        await disconnectDatabase();
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        console.log(
            "Generates a local, credential-free manual test guide from seeded records. Use --dataset NAME."
        );
    } else {
        generateManualTestGuide(options)
            .then((result) =>
                console.log(
                    `Manual test guide written to ${result.outputPath} and ${result.manifestPath} (${result.accountCount} accounts, ${result.courseCount} courses, ${result.enrollmentCount} enrollments).`
                )
            )
            .catch((error) => {
                console.error(
                    "Manual test guide generation failed:",
                    error?.message ?? error
                );
                process.exitCode = 1;
            });
    }
}
