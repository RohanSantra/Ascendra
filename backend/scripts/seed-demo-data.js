#!/usr/bin/env node

/**
 * Ascendra multi-tenant demo-data seeder.
 *
 * Creates a repeatable, non-destructive demonstration dataset using the
 * actual Mongoose models in this backend. It deliberately does not create
 * platform administrators, sessions, password-reset tokens, fake audit logs,
 * or fake external file assets.
 *
 * Safety:
 * - Dry-run is the default. Writes require --apply.
 * - --apply also requires --confirm-db <exact-database-name>.
 * - Production mode and production-looking database names are rejected.
 * - Existing documents are never updated or deleted. Stable IDs make reruns
 *   additive and idempotent for records already created by this seeder.
 * - One shared demo password is hashed once and used for generated accounts.
 *
 * Usage (run from the backend root):
 *   node scripts/seed-demo-data.js
 *   node scripts/seed-demo-data.js --orgs 20 --min-trainees 50 --max-trainees 200 --requirements-per-org 60
 *   node scripts/seed-demo-data.js --apply --confirm-db ascendra_dev
 *   node scripts/seed-demo-data.js --orgs 12 --min-trainees 50 --max-trainees 80 \
 *     --min-trainers 6 --max-trainers 10 --apply --confirm-db ascendra_dev
 *   node scripts/seed-demo-data.js --apply --confirm-db ascendra_dev --upload-files
 *
 * Optional environment variable:
 *   DEMO_SEED_PASSWORD (required for apply mode)
 */

import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";

import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";
import { hashPassword } from "../src/modules/auth/auth.utils.js";

import User from "../src/modules/auth/user.model.js";
import Organization from "../src/modules/organizations/organization.model.js";
import OrganizationMembership from "../src/modules/organizationMemberships/organizationMembership.model.js";
import Competency from "../src/modules/competencies/competency.model.js";
import Skill from "../src/modules/skills/skill.model.js";
import TrainerProfile from "../src/modules/trainerProfiles/trainerProfile.model.js";
import CompetencyEvidence from "../src/modules/competencyEvidence/submissions/competencyEvidence.model.js";
import MatchingConfig from "../src/modules/matchingConfig/matchingConfig.model.js";
import TrainingRequirement from "../src/modules/trainingRequirements/trainingRequirement.model.js";
import MatchRun from "../src/modules/matchRun/matchRun.model.js";
import TrainerAssignment from "../src/modules/trainerAssignments/trainerAssignment.model.js";
import Course from "../src/modules/courses/course.model.js";
import CourseMaterial from "../src/modules/courseMaterials/courseMaterial.model.js";
import Enrollment from "../src/modules/enrollments/enrollment.model.js";
import Assessment from "../src/modules/assessments/assessment/assessment.model.js";
import AssessmentAttempt from "../src/modules/assessments/assessmentAttempt/assessmentAttempt.model.js";
import LearningProgress from "../src/modules/learningProgress/learningProgress.model.js";
import Feedback from "../src/modules/feedback/feedback.model.js";
import Announcement from "../src/modules/announcements/announcement.model.js";
import Notification from "../src/modules/notifications/notification.model.js";
import OrganizationInvitation from "../src/modules/organizationInvitations/organizationInvitation.model.js";
import { verifyCourseMaterialResource } from "../src/modules/courseMaterials/courseMaterial.storage.js";
import {
    courseMaterialType,
    listAscendraCloudinaryAssets,
    listSeedAssets,
    SEED_ASSET_ROOT,
    uploadAuthenticatedSeedAsset
} from "./lib/seed-assets.js";

const DATASET_VERSION = "ascendra-demo-v1";
const DAY_MS = 24 * 60 * 60 * 1000;
const PROFILE_PRESETS = {
    manual: {
        orgs: 1,
        minTrainees: 40,
        maxTrainees: 40,
        minTrainers: 3,
        maxTrainers: 3,
        requirementsPerOrg: 24
    },
    small: {
        orgs: 10,
        minTrainees: 50,
        maxTrainees: 50,
        minTrainers: 3,
        maxTrainers: 3,
        requirementsPerOrg: 12
    },
    standard: {
        orgs: 20,
        minTrainees: 50,
        maxTrainees: 200,
        minTrainers: 6,
        maxTrainers: 12,
        requirementsPerOrg: 60
    },
    large: {
        orgs: 20,
        minTrainees: 200,
        maxTrainees: 200,
        minTrainers: 12,
        maxTrainers: 12,
        requirementsPerOrg: 60
    }
};

const FIRST_NAMES = [
    "Aarav",
    "Aditi",
    "Aditya",
    "Aisha",
    "Akash",
    "Ananya",
    "Arjun",
    "Avani",
    "Dev",
    "Diya",
    "Ishaan",
    "Isha",
    "Kabir",
    "Kavya",
    "Meera",
    "Mira",
    "Neha",
    "Nikhil",
    "Riya",
    "Rohan",
    "Sana",
    "Siddharth",
    "Tara",
    "Vihaan",
    "Zara",
    "Ibrahim",
    "Farah",
    "Karan",
    "Leela",
    "Manav",
    "Naina",
    "Pranav"
];
const LAST_NAMES = [
    "Sharma",
    "Iyer",
    "Patel",
    "Rao",
    "Mehta",
    "Kapoor",
    "Das",
    "Nair",
    "Verma",
    "Sen",
    "Kulkarni",
    "Joshi",
    "Khan",
    "Mukherjee",
    "Pillai",
    "Reddy",
    "Chatterjee",
    "Bose",
    "Menon",
    "Malhotra",
    "Desai",
    "Banerjee",
    "Saxena",
    "Thomas"
];
const ORGANIZATION_NAMES = [
    "Northstar Skills Institute",
    "Cedarbridge Learning Network",
    "Meridian Workforce Academy",
    "Harbourview Training Collective",
    "Summit Professional Foundation",
    "Bluehaven Development Centre",
    "Pioneer Community Learning Trust",
    "Oakridge Technical Institute",
    "Brightpath Skills Alliance",
    "Crestline Capacity Academy",
    "Horizon Talent Foundation",
    "Silverfern Learning Society",
    "Redwood Vocational Network",
    "Riverstone Development Institute",
    "Westbridge Training Council",
    "Evergreen Skills Collaborative",
    "Atlas Community Academy",
    "Lighthouse Career Foundation",
    "Newfield Learning Partnership",
    "Unity Professional Institute",
    "Greenfield Capability Centre",
    "Beacon Workforce Society",
    "Eastgate Training Institute",
    "Aspire Learning Consortium",
    "Cobalt Skills Foundation",
    "Openbridge Development Network",
    "Springboard Training Centre",
    "Crownpoint Learning Trust",
    "Pathway Technical Academy",
    "TrueNorth Development Society",
    "Mapleleaf Workforce Institute",
    "Gateway Skills Network",
    "Stonebridge Learning Centre",
    "Coastal Professional Academy",
    "Vantage Capacity Foundation",
    "Mosaic Training Collective",
    "Clearwater Learning Society",
    "Vertex Workforce Academy",
    "Kindred Skills Institute",
    "Fieldstone Development Trust",
    "UrbanRise Learning Network",
    "BluePeak Training Foundation",
    "NoblePath Skills Council",
    "Greenline Professional Academy",
    "Keystone Learning Collaborative",
    "Crescent Workforce Institute",
    "Cloudberry Training Trust",
    "Ironwood Skills Academy",
    "Monarch Development Network",
    "NewHarbour Learning Centre"
];
const DOMAINS = [
    "Technology",
    "Healthcare",
    "Education",
    "Operations",
    "Finance",
    "Community Development",
    "Manufacturing",
    "Hospitality",
    "Entrepreneurship",
    "Digital Skills",
    "Agriculture",
    "Public Services"
];
const COMPETENCY_CATALOG = [
    [
        "Digital Literacy",
        "Use digital tools, information and systems safely and effectively."
    ],
    [
        "Communication",
        "Communicate clearly across written, verbal and collaborative channels."
    ],
    [
        "Problem Solving",
        "Analyse situations, evaluate options and implement practical solutions."
    ],
    [
        "Project Coordination",
        "Plan activities, coordinate resources and track delivery."
    ],
    [
        "Data Interpretation",
        "Interpret evidence and use data to support sound decisions."
    ],
    [
        "Leadership",
        "Guide teams, support colleagues and make accountable decisions."
    ],
    [
        "Customer Engagement",
        "Understand stakeholder needs and deliver appropriate support."
    ],
    ["Workplace Safety", "Apply relevant safety practices and risk awareness."],
    [
        "Quality Improvement",
        "Monitor outcomes and identify opportunities to improve processes."
    ],
    [
        "Instructional Practice",
        "Plan learning activities and facilitate learner development."
    ]
];
const SKILL_CATALOG = [
    [
        "Spreadsheet Analysis",
        "Create, inspect and interpret structured spreadsheet data.",
        "Digital"
    ],
    [
        "Presentation Design",
        "Prepare clear and accessible presentations.",
        "Communication"
    ],
    [
        "Facilitation",
        "Guide group learning and collaborative sessions.",
        "Teaching"
    ],
    [
        "Report Writing",
        "Produce concise, evidence-based reports.",
        "Communication"
    ],
    [
        "Project Planning",
        "Break work into tasks, milestones and deliverables.",
        "Operations"
    ],
    ["Data Collection", "Collect and organise reliable information.", "Data"],
    [
        "Digital Collaboration",
        "Use shared tools for coordinated team work.",
        "Digital"
    ],
    [
        "Coaching",
        "Support individual development through structured guidance.",
        "Teaching"
    ],
    [
        "Risk Assessment",
        "Identify hazards and assess practical controls.",
        "Safety"
    ],
    [
        "Quality Assurance",
        "Review work against agreed quality criteria.",
        "Operations"
    ],
    [
        "Stakeholder Mapping",
        "Identify stakeholders and plan engagement.",
        "Leadership"
    ],
    [
        "Learning Assessment",
        "Check learning outcomes using appropriate evidence.",
        "Teaching"
    ]
];
const COURSE_CATALOG = [
    [
        "Digital Workplace Essentials",
        "Build confidence with common workplace systems, digital collaboration and information handling."
    ],
    [
        "Professional Communication",
        "Practise clear workplace communication, reporting and constructive collaboration."
    ],
    [
        "Project Delivery Fundamentals",
        "Apply planning, coordination, risk and delivery practices to practical projects."
    ],
    [
        "Data Skills for Better Decisions",
        "Interpret structured information and communicate evidence-based conclusions."
    ],
    [
        "Facilitation and Learner Support",
        "Design inclusive learning sessions and support participants through feedback."
    ],
    [
        "Quality and Continuous Improvement",
        "Use simple quality methods to review processes and improve outcomes."
    ],
    [
        "Leadership in Practice",
        "Develop practical leadership, team coordination and decision-making skills."
    ],
    [
        "Workplace Safety Foundations",
        "Recognise common workplace risks and apply safe working practices."
    ]
];
const QUALIFICATIONS = [
    "Bachelor of Education",
    "Bachelor of Commerce",
    "Bachelor of Technology",
    "Master of Business Administration",
    "Diploma in Training and Development"
];
const CERTIFICATIONS = [
    "Instructional Design Certificate",
    "Project Management Certificate",
    "Digital Skills Facilitator Certificate",
    "Workplace Safety Certificate",
    "Data Analytics Certificate"
];
const INSTITUTIONS = [
    "Western Institute of Professional Studies",
    "National Centre for Applied Learning",
    "Coastal State University",
    "Metropolitan Skills College",
    "Central Institute of Technology"
];

/** Parse command-line options without introducing another dependency. */
export function parseArgs(argv) {
    const options = {
        apply: false,
        uploadFiles: false,
        profile: "standard",
        orgs: 20,
        minTrainees: 50,
        maxTrainees: 200,
        minTrainers: 6,
        maxTrainers: 12,
        requirementsPerOrg: 60,
        seed: 2026,
        dataset: DATASET_VERSION,
        confirmDb: null
    };
    const overrides = {};

    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--apply") options.apply = true;
        else if (token === "--upload-files") options.uploadFiles = true;
        else if (token === "--help" || token === "-h") options.help = true;
        else if (token.startsWith("--")) {
            const name = token.slice(2);
            const value = argv[index + 1];
            if (!value || value.startsWith("--"))
                throw new Error(`Missing value for ${token}.`);
            index += 1;
            const keyMap = {
                profile: "profile",
                orgs: "orgs",
                "min-trainees": "minTrainees",
                "max-trainees": "maxTrainees",
                "min-trainers": "minTrainers",
                "max-trainers": "maxTrainers",
                "requirements-per-org": "requirementsPerOrg",
                seed: "seed",
                dataset: "dataset",
                "confirm-db": "confirmDb"
            };
            const key = keyMap[name];
            if (!key) throw new Error(`Unknown option: ${token}`);
            overrides[key] = ["confirmDb", "dataset", "profile"].includes(key)
                ? value
                : Number(value);
        } else {
            throw new Error(`Unexpected argument: ${token}`);
        }
    }

    if (options.help) return options;
    options.profile = overrides.profile ?? options.profile;
    if (!PROFILE_PRESETS[options.profile]) {
        throw new Error(
            `--profile must be one of: ${Object.keys(PROFILE_PRESETS).join(", ")}.`
        );
    }
    Object.assign(options, PROFILE_PRESETS[options.profile], overrides);
    if (
        !Object.hasOwn(overrides, "dataset") &&
        options.profile !== "standard"
    ) {
        options.dataset = `ascendra-${options.profile}-v1`;
    }
    for (const [name, value, min, max] of [
        ["orgs", options.orgs, 1, 50],
        ["min-trainees", options.minTrainees, 8, 200],
        ["max-trainees", options.maxTrainees, 8, 200],
        ["min-trainers", options.minTrainers, 3, 40],
        ["max-trainers", options.maxTrainers, 3, 40],
        ["requirements-per-org", options.requirementsPerOrg, 6, 200],
        ["seed", options.seed, 1, Number.MAX_SAFE_INTEGER]
    ]) {
        if (!Number.isInteger(value) || value < min || value > max) {
            throw new Error(
                `--${name} must be an integer between ${min} and ${max}.`
            );
        }
    }
    if (options.minTrainees > options.maxTrainees)
        throw new Error("--min-trainees cannot exceed --max-trainees.");
    if (options.minTrainers > options.maxTrainers)
        throw new Error("--min-trainers cannot exceed --max-trainers.");
    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error(
            "--dataset must be 3-51 letters, numbers, dots, underscores or hyphens."
        );
    }
    if (options.uploadFiles && !options.apply) {
        throw new Error(
            "--upload-files requires --apply because it creates external Cloudinary assets."
        );
    }
    return options;
}

function printHelp() {
    console.log(`
Ascendra demo-data seeder

Options:
  --profile NAME        manual, small, standard, or large preset
  --orgs N              Number of organisations (1-50)
  --min-trainees N      Minimum trainees per organisation (8-200)
  --max-trainees N      Maximum trainees per organisation (8-200)
  --min-trainers N      Minimum trainers per organisation (3-40, default 6)
  --max-trainers N      Maximum trainers per organisation (3-40, default 12)
  --requirements-per-org N Number of training requirements per organisation (6-200, default 60)
  --seed N              Deterministic random seed (default 2026)
  --dataset NAME        Stable dataset namespace (default ${DATASET_VERSION})
  --apply               Actually write to MongoDB (otherwise dry-run)
  --confirm-db NAME     Required with --apply; exact MongoDB database name
  --upload-files        Upload one real authenticated demo PDF per generated course
  --help                Show this help

Examples:
  node scripts/seed-demo-data.js
  node scripts/seed-demo-data.js --orgs 15 --min-trainees 50 --max-trainees 120
  node scripts/seed-demo-data.js --apply --confirm-db ascendra_dev
  node scripts/seed-demo-data.js --apply --confirm-db ascendra_dev --upload-files

Applying records requires a locally configured DEMO_SEED_PASSWORD (at least 15 characters and at most 72 UTF-8 bytes).
`);
}

/** Stable pseudo-random generator; reruns produce the same dataset shape. */
function createRandom(seed) {
    let state = seed >>> 0;
    return {
        next() {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        },
        int(min, max) {
            return Math.floor(this.next() * (max - min + 1)) + min;
        },
        pick(values) {
            return values[this.int(0, values.length - 1)];
        },
        chance(probability) {
            return this.next() < probability;
        }
    };
}

/** Return a stable ObjectId for a seed namespace and logical record key. */
function stableObjectId(dataset, collection, key) {
    const digest = crypto
        .createHash("sha256")
        .update(`${dataset}:${collection}:${key}`)
        .digest("hex");
    return new mongoose.Types.ObjectId(digest.slice(0, 24));
}

function stableHex(dataset, key) {
    return crypto
        .createHash("sha256")
        .update(`${dataset}:${key}`)
        .digest("hex");
}

function slugify(value) {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function offsetDate(days, hours = 0) {
    return new Date(Date.now() + days * DAY_MS + hours * 60 * 60 * 1000);
}

function chooseStatus(rng, weightedStatuses) {
    const roll = rng.next();
    let cumulative = 0;
    for (const [status, weight] of weightedStatuses) {
        cumulative += weight;
        if (roll <= cumulative) return status;
    }
    return weightedStatuses.at(-1)[0];
}

function makeName(rng, index) {
    const firstName = FIRST_NAMES[index % FIRST_NAMES.length];
    const lastName = rng.pick(LAST_NAMES);
    return { firstName, lastName };
}

function buildAssessmentQuestions() {
    return [
        {
            questionId: "q1",
            questionText: "Which action best supports clear project delivery?",
            options: [
                {
                    optionId: "a",
                    text: "Agree responsibilities, milestones and checkpoints"
                },
                { optionId: "b", text: "Avoid documenting decisions" },
                {
                    optionId: "c",
                    text: "Wait until the deadline to review progress"
                },
                { optionId: "d", text: "Assign all work to one person" }
            ],
            correctOptionId: "a",
            marks: 2,
            explanation:
                "Clear responsibilities and checkpoints make delivery measurable."
        },
        {
            questionId: "q2",
            questionText:
                "What should you do before sharing a sensitive document?",
            options: [
                { optionId: "a", text: "Post it in a public channel" },
                {
                    optionId: "b",
                    text: "Check access permissions and intended recipients"
                },
                { optionId: "c", text: "Remove its title only" },
                { optionId: "d", text: "Use a personal account" }
            ],
            correctOptionId: "b",
            marks: 2,
            explanation:
                "Access should be limited to the people who need the information."
        },
        {
            questionId: "q3",
            questionText:
                "Which is the strongest way to communicate a data-based recommendation?",
            options: [
                { optionId: "a", text: "State an opinion without evidence" },
                { optionId: "b", text: "Hide the assumptions" },
                {
                    optionId: "c",
                    text: "Show the evidence, assumptions and limitations"
                },
                { optionId: "d", text: "Use the largest number available" }
            ],
            correctOptionId: "c",
            marks: 2,
            explanation:
                "Transparent evidence and limitations help others evaluate a recommendation."
        },
        {
            questionId: "q4",
            questionText:
                "What is an appropriate first step when a delivery risk is identified?",
            options: [
                {
                    optionId: "a",
                    text: "Ignore it until it becomes an incident"
                },
                {
                    optionId: "b",
                    text: "Record its impact and likelihood, then agree a response"
                },
                { optionId: "c", text: "Delete the project plan" },
                {
                    optionId: "d",
                    text: "Change the deadline without informing anyone"
                }
            ],
            correctOptionId: "b",
            marks: 2,
            explanation:
                "A risk should be assessed and assigned an appropriate response."
        },
        {
            questionId: "q5",
            questionText:
                "Which practice best supports continuous improvement?",
            options: [
                {
                    optionId: "a",
                    text: "Review outcomes and use feedback to adjust the process"
                },
                { optionId: "b", text: "Avoid measuring outcomes" },
                { optionId: "c", text: "Repeat every process unchanged" },
                { optionId: "d", text: "Collect feedback but never review it" }
            ],
            correctOptionId: "a",
            marks: 2,
            explanation:
                "Improvement is based on observing outcomes and acting on useful feedback."
        }
    ];
}

function stableUuid(dataset, key) {
    const hex = stableHex(dataset, key).slice(0, 32).split("");
    hex[12] = "4";
    hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
    const value = hex.join("");
    return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

/** Upload one reusable authenticated course document and verify its ownership. */
async function uploadVerifiedCourseAsset({
    dataset,
    orgId,
    courseId,
    asset,
    inventory
}) {
    const resourceType = asset.resourceType;
    const publicId =
        resourceType === "raw"
            ? `${stableUuid(dataset, `course-file:${courseId}`)}${asset.extension}`
            : stableUuid(dataset, `course-file:${courseId}`);
    const assetFolder = `ascendra/course-materials/${orgId}/${courseId}`;
    const resource = (
        await uploadAuthenticatedSeedAsset({
            asset,
            publicId,
            assetFolder,
            inventory
        })
    ).resource;

    return verifyCourseMaterialResource({
        resource,
        publicId,
        resourceType,
        orgId,
        courseId,
        expectedSize: asset.size,
        mimeType: asset.mimeType,
        originalName: asset.originalName
    });
}

/** Insert only missing stable IDs. The seeder never overwrites prior records. */
async function insertMissing(Model, records, label, batchSize = 400) {
    if (!records.length) return { inserted: 0, existing: 0 };
    const ids = records.map((record) => record._id);
    const existingIds = new Set();
    for (let offset = 0; offset < ids.length; offset += 800) {
        const batch = ids.slice(offset, offset + 800);
        const existing = await Model.find({ _id: { $in: batch } })
            .select("_id")
            .lean();
        existing.forEach((record) => existingIds.add(String(record._id)));
    }
    const missing = records.filter(
        (record) => !existingIds.has(String(record._id))
    );
    let inserted = 0;
    for (let offset = 0; offset < missing.length; offset += batchSize) {
        const batch = missing.slice(offset, offset + batchSize);
        try {
            const result = await Model.insertMany(batch, { ordered: true });
            inserted += result.length;
        } catch (error) {
            error.message = `${label} insert failed near batch ${Math.floor(offset / batchSize) + 1}: ${error.message}`;
            throw error;
        }
    }
    return { inserted, existing: records.length - inserted };
}

function makeDocumentId(options, collection, key) {
    return stableObjectId(options.dataset, collection, key);
}

/** Build all records in memory before the first write. */
export function buildDataset(options, passwordHash) {
    const rng = createRandom(options.seed);
    const counts = {};
    const collections = {
        users: [],
        organizations: [],
        memberships: [],
        competencies: [],
        skills: [],
        trainerProfiles: [],
        evidence: [],
        matchingConfigs: [],
        requirements: [],
        matchRuns: [],
        assignments: [],
        courses: [],
        materials: [],
        enrollments: [],
        assessments: [],
        attempts: [],
        progress: [],
        feedback: [],
        announcements: [],
        notifications: [],
        invitations: []
    };
    const orgContexts = [];
    const now = new Date();

    const add = (collection, record) => collections[collection].push(record);
    const id = (collection, key) => makeDocumentId(options, collection, key);

    for (let orgIndex = 0; orgIndex < options.orgs; orgIndex += 1) {
        const orgKey = `org-${String(orgIndex + 1).padStart(3, "0")}`;
        const rawName =
            options.profile === "manual" && orgIndex === 0
                ? "Ascendra Manual Testing Academy"
                : ORGANIZATION_NAMES[orgIndex % ORGANIZATION_NAMES.length];
        const orgName =
            orgIndex < ORGANIZATION_NAMES.length
                ? rawName
                : `${rawName} ${Math.floor(orgIndex / ORGANIZATION_NAMES.length) + 1}`;
        const orgSlug = `demo-${slugify(options.dataset)}-${slugify(rawName)}-${String(orgIndex + 1).padStart(3, "0")}`;
        const adminId = id("users", `${orgKey}:admin`);
        const adminName = makeName(rng, orgIndex + 10);
        const adminEmail =
            `admin.${orgKey}@${options.dataset}.test`.toLowerCase();
        const orgId = id("organizations", orgKey);
        const orgCreated = offsetDate(-rng.int(120, 900));

        add("users", {
            _id: adminId,
            ...adminName,
            email: adminEmail,
            passwordHash,
            phone: `+91${String(7000000000 + orgIndex * 7919).slice(0, 10)}`,
            platformRole: "user",
            status: "active",
            lastLoginAt: offsetDate(-rng.int(0, 25)),
            createdAt: orgCreated,
            updatedAt: now
        });

        add("organizations", {
            _id: orgId,
            name: orgName,
            slug: orgSlug,
            description: `${orgName} is a fictional demonstration organisation focused on workforce learning, practical training and measurable capability development.`,
            contactEmail:
                `contact.${orgKey}@${options.dataset}.test`.toLowerCase(),
            contactPhone: `+91${String(8000000000 + orgIndex * 6547).slice(0, 10)}`,
            address: `${rng.int(10, 999)}, ${rng.pick(["Learning Park", "Civic Centre Road", "Innovation Avenue", "Riverfront Campus", "Knowledge District"])}, ${rng.pick(["Pune", "Mumbai", "Bengaluru", "Hyderabad", "Kolkata", "Chennai", "Jaipur", "Kochi"])}, India`,
            status: "active",
            statusChangedAt: orgCreated,
            statusChangedBy: adminId,
            statusChangeReason: "Approved fictional demonstration tenant.",
            settings: { timezone: "Asia/Kolkata", maximumUploadSize: 10485760 },
            createdBy: adminId,
            createdAt: orgCreated,
            updatedAt: now
        });
        add("memberships", {
            _id: id("memberships", `${orgKey}:admin`),
            org: orgId,
            user: adminId,
            role: "admin",
            status: "approved",
            joinedAt: orgCreated,
            approvedBy: adminId,
            approvedAt: orgCreated,
            createdAt: orgCreated,
            updatedAt: now
        });

        const competencyIds = [];
        const competencies = COMPETENCY_CATALOG.slice(0, 8).map(
            ([name, description], index) => {
                const competencyId = id(
                    "competencies",
                    `${orgKey}:${slugify(name)}`
                );
                competencyIds.push(competencyId);
                add("competencies", {
                    _id: competencyId,
                    org: orgId,
                    name,
                    slug: slugify(name),
                    description,
                    category: DOMAINS[index % DOMAINS.length],
                    status:
                        index === 7 && orgIndex % 4 === 0
                            ? "archived"
                            : "active",
                    createdBy: adminId,
                    createdAt: offsetDate(-rng.int(60, 500)),
                    updatedAt: now
                });
                return { _id: competencyId, name, description };
            }
        );

        const skillIds = [];
        const skills = SKILL_CATALOG.slice(0, 10).map(
            ([name, description, category]) => {
                const skillId = id("skills", `${orgKey}:${slugify(name)}`);
                skillIds.push(skillId);
                add("skills", {
                    _id: skillId,
                    org: orgId,
                    name,
                    slug: slugify(name),
                    description,
                    competencies: competencyIds.slice(0, 3),
                    category,
                    status:
                        name === "Stakeholder Mapping" && orgIndex % 5 === 0
                            ? "archived"
                            : "active",
                    createdBy: adminId,
                    updatedBy: adminId,
                    createdAt: offsetDate(-rng.int(45, 400)),
                    updatedAt: now
                });
                return { _id: skillId, name, description, category };
            }
        );

        // One active matching configuration per organisation.
        const configId = id("matchingConfigs", `${orgKey}:active-v1`);
        add("matchingConfigs", {
            _id: configId,
            org: orgId,
            version: 1,
            isActive: true,
            weights: {
                competency: 0.3,
                skills: 0.25,
                qualification: 0.15,
                experience: 0.15,
                teaching: 0.1,
                certification: 0.05
            },
            thresholds: { strong: 0.8, partial: 0.5 },
            evidenceRules: {
                qualificationBasePoints: 2,
                certificationBasePoints: 3,
                experiencePointsPerYear: 0.5,
                experiencePointsCap: 5,
                teachingPointsPerYear: 0.5,
                teachingPointsCap: 3,
                assessmentScoreDivisor: 20,
                assessmentPointsCap: 5,
                halfLifeYears: 3,
                diminishingReturnFactor: 0.7,
                verifiedTrust: 1,
                selfReportedTrust: 0.5
            },
            proficiencyLevels: {
                beginner: 0,
                intermediate: 3,
                advanced: 6,
                expert: 9
            },
            tieBreakOrder: [
                "verifiedRatio",
                "recency",
                "load",
                "profileCompletedAt"
            ],
            defaultResultLimit: 20,
            algorithmVersion: "1.0.0",
            createdBy: adminId,
            updatedBy: adminId,
            createdAt: offsetDate(-rng.int(30, 240)),
            updatedAt: now
        });

        // Trainers: enough approved profiles to support matching and course ownership.
        const trainerCount = rng.int(options.minTrainers, options.maxTrainers);
        const trainerContexts = [];
        for (
            let trainerIndex = 0;
            trainerIndex < trainerCount;
            trainerIndex += 1
        ) {
            const trainerKey = `${orgKey}:trainer-${String(trainerIndex + 1).padStart(3, "0")}`;
            const trainerId = id("users", trainerKey);
            const trainerProfileId = id("trainerProfiles", trainerKey);
            const trainerName = makeName(rng, orgIndex * 5 + trainerIndex + 1);
            const trainerEmail =
                `trainer.${String(trainerIndex + 1).padStart(3, "0")}.${orgKey}@${options.dataset}.test`.toLowerCase();
            // Keep the minimum three demo trainers eligible for matching and
            // course assignment. Additional trainers retain lifecycle variety.
            const membershipStatus =
                trainerIndex < 3
                    ? "approved"
                    : chooseStatus(rng, [
                          ["approved", 0.82],
                          ["pending", 0.12],
                          ["rejected", 0.04],
                          ["suspended", 0.02]
                      ]);
            const membershipDate = offsetDate(-rng.int(3, 550));
            const membershipId = id("memberships", trainerKey);
            add("users", {
                _id: trainerId,
                ...trainerName,
                email: trainerEmail,
                passwordHash,
                phone: `+91${String(9000000000 + orgIndex * 100000 + trainerIndex * 733).slice(0, 10)}`,
                platformRole: "user",
                status: "active",
                lastLoginAt:
                    membershipStatus === "approved"
                        ? offsetDate(-rng.int(0, 40))
                        : null,
                createdAt: membershipDate,
                updatedAt: now
            });
            add("memberships", {
                _id: membershipId,
                org: orgId,
                user: trainerId,
                role: "trainer",
                status: membershipStatus,
                joinedAt:
                    membershipStatus === "approved" ? membershipDate : null,
                approvedBy: membershipStatus === "approved" ? adminId : null,
                approvedAt:
                    membershipStatus === "approved" ? membershipDate : null,
                rejectedBy: membershipStatus === "rejected" ? adminId : null,
                rejectedAt:
                    membershipStatus === "rejected" ? offsetDate(-3) : null,
                rejectionReason:
                    membershipStatus === "rejected"
                        ? "The membership request did not meet the organisation's current participation criteria."
                        : null,
                suspendedAt:
                    membershipStatus === "suspended" ? offsetDate(-2) : null,
                suspendedBy: membershipStatus === "suspended" ? adminId : null,
                createdAt: membershipDate,
                updatedAt: now
            });

            if (membershipStatus === "approved") {
                const approvalStatus = chooseStatus(rng, [
                    ["approved", 0.68],
                    ["pending", 0.22],
                    ["rejected", 0.07],
                    ["suspended", 0.03]
                ]);
                const evidenceCount = rng.int(2, 5);
                const verifiedCount = Math.min(
                    evidenceCount,
                    rng.int(0, evidenceCount)
                );
                const competencySummary = competencies
                    .slice(0, rng.int(3, 6))
                    .map((competency, summaryIndex) => {
                        const levelNum = rng.int(1, 4);
                        return {
                            competency: competency._id,
                            points: [0, 3, 6, 9][levelNum - 1] + rng.int(0, 2),
                            level: [
                                "beginner",
                                "intermediate",
                                "advanced",
                                "expert"
                            ][levelNum - 1],
                            levelNum,
                            evidenceCount: rng.int(1, 3),
                            verifiedEvidenceCount:
                                summaryIndex < verifiedCount ? 1 : 0
                        };
                    });
                const selectedSkills = skills.slice(0, rng.int(4, 7));
                const completedPct =
                    approvalStatus === "approved"
                        ? rng.int(75, 100)
                        : rng.int(25, 70);
                const profileCreated = membershipDate;
                add("trainerProfiles", {
                    _id: trainerProfileId,
                    org: orgId,
                    user: trainerId,
                    professionalDetails: {
                        headline: `${rng.pick(["Senior", "Lead", "Certified", "Workplace"])} ${rng.pick(["Learning Facilitator", "Technical Trainer", "Professional Coach", "Skills Specialist"])}`,
                        bio: `${trainerName.firstName} is a fictional trainer with experience supporting practical learning, coaching and workplace capability development.`,
                        specialization: DOMAINS[trainerIndex % DOMAINS.length],
                        currentDesignation: rng.pick([
                            "Training Manager",
                            "Learning Facilitator",
                            "Senior Trainer",
                            "Programme Specialist",
                            "Independent Consultant"
                        ])
                    },
                    approval: {
                        status: approvalStatus,
                        reviewedBy: [
                            "approved",
                            "rejected",
                            "suspended"
                        ].includes(approvalStatus)
                            ? adminId
                            : null,
                        reviewedAt:
                            approvalStatus === "pending"
                                ? null
                                : offsetDate(-rng.int(1, 60)),
                        rejectionReason:
                            approvalStatus === "rejected"
                                ? "Additional qualification evidence is required before eligibility can be approved."
                                : null,
                        suspendedBy:
                            approvalStatus === "suspended" ? adminId : null,
                        suspendedAt:
                            approvalStatus === "suspended"
                                ? offsetDate(-1)
                                : null,
                        suspensionReason:
                            approvalStatus === "suspended"
                                ? "Temporary review hold for demonstration purposes."
                                : null
                    },
                    competencySummary,
                    skills: selectedSkills.map((skill, skillIndex) => ({
                        skill: skill._id,
                        verified: skillIndex < verifiedCount,
                        evidenceCount: rng.int(1, 3)
                    })),
                    evidenceStats: {
                        total: evidenceCount,
                        verified: verifiedCount,
                        verifiedRatio: evidenceCount
                            ? verifiedCount / evidenceCount
                            : 0,
                        latestEvidenceAt: offsetDate(-rng.int(1, 120))
                    },
                    experience: {
                        industryYears: rng.int(2, 16),
                        teachingYears: rng.int(1, 12)
                    },
                    availability: {
                        status: rng.pick([
                            "available",
                            "available",
                            "limited",
                            "unavailable",
                            "on_leave"
                        ]),
                        activeTrainings:
                            approvalStatus === "approved" ? rng.int(0, 2) : 0,
                        maxConcurrentTrainings: 3
                    },
                    completion: {
                        percentage: completedPct,
                        profileCompletedAt:
                            completedPct === 100
                                ? offsetDate(-rng.int(1, 180))
                                : null
                    },
                    createdAt: profileCreated,
                    updatedAt: now
                });
                trainerContexts.push({
                    userId: trainerId,
                    profileId: trainerProfileId,
                    name: trainerName,
                    email: trainerEmail,
                    membershipStatus,
                    approvalStatus,
                    evidenceCount,
                    verifiedCount,
                    competencySummary,
                    selectedSkills
                });
            }
        }

        // At least several trainer profiles are approved for assignments.
        const assignableTrainers = trainerContexts.filter(
            (trainer) => trainer.approvalStatus === "approved"
        );
        if (assignableTrainers.length < 3) {
            for (const trainer of trainerContexts) {
                if (trainer.approvalStatus !== "approved") {
                    trainer.approvalStatus = "approved";
                    const profile = collections.trainerProfiles.find(
                        (record) =>
                            String(record._id) === String(trainer.profileId)
                    );
                    if (profile) {
                        profile.approval = {
                            status: "approved",
                            reviewedBy: adminId,
                            reviewedAt: offsetDate(-10),
                            rejectionReason: null,
                            suspendedBy: null,
                            suspendedAt: null,
                            suspensionReason: null
                        };
                        profile.completion = {
                            percentage: 92,
                            profileCompletedAt: offsetDate(-30)
                        };
                    }
                    if (assignableTrainers.length < 3)
                        assignableTrainers.push(trainer);
                }
                if (assignableTrainers.length >= 3) break;
            }
        }

        // Qualifications/certification/experience evidence. Profile summaries above
        // are deterministic snapshots for the demo fixture, not live service output.
        for (const trainer of trainerContexts) {
            const evidenceTypes = [
                "qualification",
                "certification",
                "experience",
                "teaching",
                "assessment"
            ];
            for (
                let evidenceIndex = 0;
                evidenceIndex < trainer.evidenceCount;
                evidenceIndex += 1
            ) {
                const evidenceKey = `${orgKey}:${String(trainer.userId)}:evidence-${evidenceIndex + 1}`;
                const evidenceType =
                    evidenceTypes[evidenceIndex % evidenceTypes.length];
                const status =
                    evidenceIndex < trainer.verifiedCount
                        ? "verified"
                        : chooseStatus(rng, [
                              ["self_reported", 0.82],
                              ["rejected", 0.18]
                          ]);
                const detail = {};
                if (evidenceType === "qualification") {
                    Object.assign(detail, {
                        qualificationName: rng.pick(QUALIFICATIONS),
                        institution: rng.pick(INSTITUTIONS),
                        fieldOfStudy: rng.pick(DOMAINS),
                        issuedAt: offsetDate(-rng.int(400, 3000))
                    });
                } else if (evidenceType === "certification") {
                    Object.assign(detail, {
                        certificateName: rng.pick(CERTIFICATIONS),
                        issuer: rng.pick(INSTITUTIONS),
                        credentialNumber: `DEMO-${orgIndex + 1}-${evidenceIndex + 1}-${String(trainer.userId).slice(-4)}`,
                        issuedAt: offsetDate(-rng.int(30, 900)),
                        expiresAt: offsetDate(rng.int(180, 1500))
                    });
                } else if (evidenceType === "experience") {
                    Object.assign(detail, {
                        organizationName: rng.pick(ORGANIZATION_NAMES),
                        designation: "Programme Specialist",
                        industry: DOMAINS[orgIndex % DOMAINS.length],
                        startDate: offsetDate(-rng.int(1200, 4000)),
                        endDate: offsetDate(-rng.int(30, 900)),
                        isOngoing: false
                    });
                } else if (evidenceType === "teaching") {
                    Object.assign(detail, {
                        subject: rng.pick(DOMAINS),
                        teachingStartDate: offsetDate(-rng.int(500, 2500)),
                        teachingEndDate: offsetDate(-rng.int(15, 250)),
                        isTeachingOngoing: false
                    });
                } else {
                    Object.assign(detail, {
                        assessmentName: "Applied Facilitation Knowledge Check",
                        score: 82,
                        maximumScore: 100,
                        takenAt: offsetDate(-rng.int(10, 500))
                    });
                }
                add("evidence", {
                    _id: id("evidence", evidenceKey),
                    org: orgId,
                    user: trainer.userId,
                    trainerProfile: trainer.profileId,
                    type: evidenceType,
                    competencies: trainer.competencySummary
                        .slice(0, 2)
                        .map((item) => item.competency),
                    skills: trainer.selectedSkills
                        .slice(0, 2)
                        .map((item) => item._id),
                    title:
                        evidenceType === "qualification"
                            ? detail.qualificationName
                            : evidenceType === "certification"
                              ? detail.certificateName
                              : evidenceType === "experience"
                                ? "Professional experience record"
                                : evidenceType === "teaching"
                                  ? "Teaching and facilitation experience"
                                  : "Applied knowledge assessment",
                    description: `Fictional ${evidenceType} evidence generated for trainer profile demonstration.`,
                    details: detail,
                    file: null,
                    verification: {
                        status,
                        verifiedBy:
                            status === "verified" || status === "rejected"
                                ? adminId
                                : null,
                        verifiedAt:
                            status === "verified"
                                ? offsetDate(-rng.int(1, 80))
                                : null,
                        rejectedBy: status === "rejected" ? adminId : null,
                        rejectedAt:
                            status === "rejected"
                                ? offsetDate(-rng.int(1, 50))
                                : null,
                        rejectionReason:
                            status === "rejected"
                                ? "The submitted demonstration evidence does not provide sufficient verification detail."
                                : null
                    },
                    isDeleted: false,
                    createdAt: offsetDate(-rng.int(1, 500)),
                    updatedAt: now
                });
            }
        }

        // Requirements include draft, ready, matched, assigned, cancelled and archived stages.
        const requirementTemplates = [
            { title: "Digital Workplace Support Cohort", status: "draft" },
            {
                title: "Community Project Coordination Programme",
                status: "ready"
            },
            {
                title: "Data Literacy Facilitator Requirement",
                status: "matched"
            },
            { title: "Professional Skills Trainer Cohort", status: "assigned" },
            { title: "Workplace Learning Programme", status: "assigned" },
            {
                title: "Leadership Development Facilitator Cohort",
                status: "assigned"
            },
            { title: "Operations Support Trainer Cohort", status: "assigned" },
            { title: "Digital Skills Delivery Cohort", status: "assigned" },
            { title: "Archived Programme Delivery Cohort", status: "assigned" },
            {
                title: "Archived Leadership Development Requirement",
                status: "archived"
            },
            {
                title: "Cancelled Operations Support Requirement",
                status: "cancelled"
            }
        ];

        /*
         * Expand the lifecycle templates to the requested volume.
         * Repeating the templates preserves a balanced mix of draft, ready,
         * matched, assigned, archived and cancelled requirements while
         * allowing thousands of downstream course and learner records.
         */
        const requirementSpecs = Array.from(
            { length: options.requirementsPerOrg },
            (_, index) => {
                const template =
                    requirementTemplates[index % requirementTemplates.length];
                const cycle =
                    Math.floor(index / requirementTemplates.length) + 1;

                return {
                    title: `${template.title} ${String(cycle).padStart(2, "0")}-${String(index + 1).padStart(3, "0")}`,
                    status: template.status
                };
            }
        );

        const requirements = [];
        requirementSpecs.forEach((spec, index) => {
            const requirementId = id(
                "requirements",
                `${orgKey}:requirement-${index + 1}`
            );
            const competencyRequirements = competencyIds
                .slice(index % 3, (index % 3) + 3)
                .map((competency, competencyIndex) => ({
                    competency,
                    minLevel: Math.min(4, competencyIndex + 2),
                    weight: [1.4, 1.1, 0.8][competencyIndex],
                    mustHave: competencyIndex === 0
                }));
            const skillRequirements = skillIds
                .slice(index % 4, (index % 4) + 3)
                .map((skill, skillIndex) => ({
                    skill,
                    mustHave: skillIndex === 0
                }));
            const requirement = {
                _id: requirementId,
                org: orgId,
                title: spec.title,
                description: `A fictional organisation-wide requirement for ${spec.title.toLowerCase()}, including capability expectations, delivery context and evidence criteria.`,
                competencies: competencyRequirements,
                requiredSkills: skillRequirements,
                qualificationKeywords: [
                    "training",
                    "facilitation",
                    "professional development"
                ],
                qualificationMustHave: false,
                requiredCertifications: [
                    { name: "Facilitation Certificate", mustHave: false },
                    { name: "Digital Skills Certificate", mustHave: false }
                ],
                minimumExperienceYears: 2 + (index % 4),
                minimumTeachingYears: 1 + (index % 3),
                status: spec.status,
                latestMatchRun: null,
                createdBy: adminId,
                updatedBy: adminId,
                createdAt: offsetDate(-rng.int(5, 220)),
                updatedAt: now
            };
            requirements.push(requirement);
        });

        // Create immutable match runs for matched/assigned requirements.
        const assignmentPlans = [];
        const matchableRequirements = requirements.filter((requirement) =>
            ["matched", "assigned"].includes(requirement.status)
        );
        for (
            let runIndex = 0;
            runIndex < matchableRequirements.length;
            runIndex += 1
        ) {
            const requirement = matchableRequirements[runIndex];
            const selected = assignableTrainers.slice(
                runIndex % Math.max(assignableTrainers.length, 1),
                (runIndex % Math.max(assignableTrainers.length, 1)) + 4
            );
            const candidates = selected.length
                ? selected
                : assignableTrainers.slice(0, 3);
            const results = candidates.map((trainer, rankIndex) => ({
                trainer: trainer.userId,
                trainerProfile: trainer.profileId,
                rank: rankIndex + 1,
                score: Math.max(0.52, 0.94 - rankIndex * 0.09),
                tier:
                    rankIndex === 0
                        ? "strong"
                        : rankIndex < 3
                          ? "partial"
                          : "none",
                provisional: rankIndex > 1,
                atCapacity: false,
                failedMustHave: [],
                breakdown: {
                    competency: 0.88 - rankIndex * 0.04,
                    skills: 0.9 - rankIndex * 0.05,
                    qualification: 0.82,
                    experience: 0.78,
                    teaching: 0.8,
                    certification: 0.7
                },
                gaps:
                    rankIndex > 1
                        ? [
                              {
                                  category: "experience",
                                  label: "Additional facilitation experience",
                                  have: "2 years",
                                  need: "4 years",
                                  mustHave: false,
                                  suggestion:
                                      "Add verified teaching or facilitation evidence."
                              }
                          ]
                        : [],
                explanation: [
                    "Competency and skill alignment is within the configured matching thresholds.",
                    "The result is a synthetic demonstration candidate, not a real recommendation."
                ]
            }));
            const matchRunId = id(
                "matchRuns",
                `${orgKey}:${String(requirement._id)}:run-1`
            );
            const configSnapshot = {
                version: 1,
                weights: {
                    competency: 0.3,
                    skills: 0.25,
                    qualification: 0.15,
                    experience: 0.15,
                    teaching: 0.1,
                    certification: 0.05
                },
                thresholds: { strong: 0.8, partial: 0.5 },
                algorithmVersion: "1.0.0"
            };
            const requirementSnapshot = {
                _id: requirement._id,
                title: requirement.title,
                competencies: requirement.competencies,
                requiredSkills: requirement.requiredSkills,
                qualificationKeywords: requirement.qualificationKeywords,
                requiredCertifications: requirement.requiredCertifications,
                minimumExperienceYears: requirement.minimumExperienceYears,
                minimumTeachingYears: requirement.minimumTeachingYears
            };
            add("matchRuns", {
                _id: matchRunId,
                org: orgId,
                requirement: requirement._id,
                requirementSnapshot,
                configSnapshot,
                algorithmVersion: "1.0.0",
                stats: {
                    candidatesEvaluated: candidates.length,
                    queryMs: rng.int(3, 25),
                    scoringMs: rng.int(1, 12),
                    totalMs: rng.int(5, 45)
                },
                outcome: results.some((result) => result.tier === "strong")
                    ? "strong_found"
                    : "partial_only",
                results,
                executedBy: adminId,
                createdAt: offsetDate(-rng.int(1, 35))
            });
            requirement.latestMatchRun = matchRunId;
            if (requirement.status === "assigned") {
                const chosenTrainer = candidates[0];
                assignmentPlans.push({
                    requirement,
                    trainer: chosenTrainer,
                    matchRunId,
                    planIndex: assignmentPlans.length
                });
            }
        }
        requirements.forEach((requirement) => add("requirements", requirement));

        const courseContexts = [];
        const courseStatuses = [
            "draft",
            "published",
            "ongoing",
            "completed",
            "cancelled",
            "archived"
        ];
        const manualCourseScenarios = [
            {
                key: "open",
                title: "MANUAL - Open enrollment",
                enrollmentMode: "open",
                enrollmentOpen: true,
                capacity: null
            },
            {
                key: "approval",
                title: "MANUAL - Approval required",
                enrollmentMode: "approval_required",
                enrollmentOpen: true,
                capacity: null
            },
            {
                key: "invitation",
                title: "MANUAL - Invitation only",
                enrollmentMode: "invitation_only",
                enrollmentOpen: true,
                capacity: null
            },
            {
                key: "full",
                title: "MANUAL - Full capacity",
                enrollmentMode: "open",
                enrollmentOpen: true,
                capacity: null
            },
            {
                key: "closed",
                title: "MANUAL - Closed enrollment",
                enrollmentMode: "open",
                enrollmentOpen: false,
                capacity: null
            },
            {
                key: "assessment-failure",
                title: "MANUAL - Assessment retry",
                enrollmentMode: "open",
                enrollmentOpen: true,
                capacity: null
            }
        ];
        assignmentPlans.forEach((plan, planIndex) => {
            const manualScenario =
                options.profile === "manual"
                    ? (manualCourseScenarios[planIndex] ?? null)
                    : null;
            const assignmentId = id(
                "assignments",
                `${orgKey}:assignment-${planIndex + 1}`
            );
            const startDate = offsetDate(-rng.int(35, 180));
            const courseStatus = manualScenario
                ? "published"
                : courseStatuses[planIndex % courseStatuses.length];
            const endDate = ["completed", "cancelled", "archived"].includes(
                courseStatus
            )
                ? offsetDate(-rng.int(2, 28))
                : offsetDate(rng.int(25, 120));
            const assignmentStatus = ["completed", "archived"].includes(
                courseStatus
            )
                ? "completed"
                : courseStatus === "cancelled"
                  ? "cancelled"
                  : courseStatus === "ongoing"
                    ? "in_progress"
                    : "assigned";
            add("assignments", {
                _id: assignmentId,
                org: orgId,
                requirement: plan.requirement._id,
                matchRun: plan.matchRunId,
                trainer: plan.trainer.userId,
                trainerProfile: plan.trainer.profileId,
                assignedBy: adminId,
                status: assignmentStatus,
                startDate,
                endDate,
                assignedAt: offsetDate(-rng.int(1, 80)),
                cancelledAt:
                    assignmentStatus === "cancelled" ? offsetDate(-2) : null,
                completedAt:
                    assignmentStatus === "completed" ? offsetDate(-3) : null,
                cancellationReason:
                    assignmentStatus === "cancelled"
                        ? "The demonstration cohort was closed before delivery."
                        : null,
                createdAt: offsetDate(-rng.int(1, 100)),
                updatedAt: now
            });
            const courseId = id("courses", `${orgKey}:course-${planIndex + 1}`);
            const [courseTitle, courseDescription] =
                COURSE_CATALOG[(orgIndex + planIndex) % COURSE_CATALOG.length];
            const courseRecord = {
                _id: courseId,
                org: orgId,
                title:
                    manualScenario?.title ??
                    `${courseTitle} â€” Cohort ${String(planIndex + 1).padStart(2, "0")}`,
                description: `${courseDescription} ${plan.requirement.title}. The content is fictional and intended for interface testing.`,
                trainer: plan.trainer.userId,
                trainerProfile: plan.trainer.profileId,
                trainerAssignment: assignmentId,
                requirement: plan.requirement._id,
                startDate,
                endDate,
                status: courseStatus,
                curriculumEnabled: true,
                requiresCurriculum: true,
                enrollmentMode:
                    manualScenario?.enrollmentMode ??
                    ["open", "approval_required", "invitation_only"][
                        planIndex % 3
                    ],
                enrollmentOpen: manualScenario?.enrollmentOpen ?? true,
                capacity: manualScenario?.capacity ?? null,
                enrollmentPolicyRevision: 0,
                createdBy: adminId,
                createdAt: offsetDate(-rng.int(1, 100)),
                updatedAt: now
            };
            add("courses", courseRecord);
            courseContexts.push({
                id: courseId,
                title: courseRecord.title,
                description: courseDescription,
                status: courseStatus,
                trainer: plan.trainer,
                assignmentId,
                courseIndex: planIndex,
                enrollmentMode: courseRecord.enrollmentMode,
                scenarioKey: manualScenario?.key ?? null,
                courseRecord
            });
        });

        // Create assessment fixtures for each course, including all question keys.
        const questions = buildAssessmentQuestions();
        const totalMarks = questions.reduce(
            (sum, question) => sum + question.marks,
            0
        );
        for (const course of courseContexts) {
            const assessmentId = id(
                "assessments",
                `${orgKey}:${String(course.id)}:assessment-1`
            );
            const assessmentKey = id(
                "assessmentKeys",
                `${orgKey}:${String(course.id)}:series-1`
            );
            const assessmentStatus = ["cancelled", "archived"].includes(
                course.status
            )
                ? "archived"
                : course.status === "draft"
                  ? "draft"
                  : "published";
            add("assessments", {
                _id: assessmentId,
                org: orgId,
                course: course.id,
                assessmentKey,
                title: `${course.title} â€” Knowledge Check`,
                description:
                    "A five-question synthetic multiple-choice assessment covering practical workplace learning outcomes.",
                questions,
                totalMarks,
                passingPercentage: 60,
                durationMinutes: 25,
                maxAttempts: 2,
                version: 1,
                status: assessmentStatus,
                createdBy: course.trainer.userId,
                publishedAt:
                    assessmentStatus === "published"
                        ? offsetDate(-rng.int(1, 40))
                        : null,
                createdAt: offsetDate(-rng.int(5, 90)),
                updatedAt: now
            });
            course.assessmentId = assessmentId;
            course.questions = questions;
        }

        // A realistic mix of trainee applications/memberships and user accounts.
        const traineeCount = rng.int(options.minTrainees, options.maxTrainees);
        const traineeContexts = [];
        for (
            let traineeIndex = 0;
            traineeIndex < traineeCount;
            traineeIndex += 1
        ) {
            const traineeKey = `${orgKey}:trainee-${String(traineeIndex + 1).padStart(4, "0")}`;
            const traineeId = id("users", traineeKey);
            const traineeName = makeName(rng, orgIndex * 17 + traineeIndex + 3);
            const traineeEmail =
                `trainee.${String(traineeIndex + 1).padStart(4, "0")}.${orgKey}@${options.dataset}.test`.toLowerCase();
            const membershipStatus = chooseStatus(rng, [
                ["approved", 0.78],
                ["pending", 0.13],
                ["rejected", 0.06],
                ["suspended", 0.03]
            ]);
            const memberSince = offsetDate(-rng.int(1, 650));
            const traineeMembershipId = id("memberships", traineeKey);
            const traineeUserStatus =
                traineeIndex % 97 === 0 ? "suspended" : "active";
            add("users", {
                _id: traineeId,
                ...traineeName,
                email: traineeEmail,
                passwordHash,
                phone: `+91${String(6000000000 + orgIndex * 100000 + traineeIndex * 17).slice(0, 10)}`,
                platformRole: "user",
                status: traineeUserStatus,
                lastLoginAt:
                    membershipStatus === "approved"
                        ? offsetDate(-rng.int(0, 45))
                        : null,
                createdAt: memberSince,
                updatedAt: now
            });
            add("memberships", {
                _id: traineeMembershipId,
                org: orgId,
                user: traineeId,
                role: "trainee",
                status: membershipStatus,
                joinedAt: membershipStatus === "approved" ? memberSince : null,
                approvedBy: membershipStatus === "approved" ? adminId : null,
                approvedAt:
                    membershipStatus === "approved" ? memberSince : null,
                rejectedBy: membershipStatus === "rejected" ? adminId : null,
                rejectedAt:
                    membershipStatus === "rejected"
                        ? offsetDate(-rng.int(1, 40))
                        : null,
                rejectionReason:
                    membershipStatus === "rejected"
                        ? "The request was not approved for this demonstration cohort."
                        : null,
                suspendedAt:
                    membershipStatus === "suspended" ? offsetDate(-2) : null,
                suspendedBy: membershipStatus === "suspended" ? adminId : null,
                createdAt: memberSince,
                updatedAt: now
            });
            if (
                membershipStatus === "approved" &&
                traineeUserStatus === "active" &&
                traineeIndex < Math.ceil(traineeCount * 0.62)
            ) {
                traineeContexts.push({
                    userId: traineeId,
                    name: traineeName,
                    email: traineeEmail,
                    memberSince
                });
            }
        }

        // Enrollments, material progress and assessment attempts are connected to
        // the same organisation/course/trainee graph, not independent fake rows.
        for (const course of courseContexts) {
            if (!["published", "ongoing", "completed"].includes(course.status))
                continue;
            const assessment = collections.assessments.find(
                (item) => String(item._id) === String(course.assessmentId)
            );
            const courseTrainees = traineeContexts.slice(
                0,
                Math.min(traineeContexts.length, rng.int(22, 38))
            );
            let occupiedSeats = 0;
            for (
                let traineeOffset = 0;
                traineeOffset < courseTrainees.length;
                traineeOffset += 1
            ) {
                const trainee =
                    courseTrainees[
                        (traineeOffset + course.courseIndex * 7) %
                            courseTrainees.length
                    ];
                const enrollmentKey = `${orgKey}:${String(course.id)}:${String(trainee.userId)}`;
                const enrollmentId = id("enrollments", enrollmentKey);
                let enrollmentStatus;
                if (course.scenarioKey === "full")
                    enrollmentStatus = "enrolled";
                else if (
                    course.scenarioKey === "assessment-failure" &&
                    traineeOffset === 0
                )
                    enrollmentStatus = "in_progress";
                else if (course.status === "completed")
                    enrollmentStatus = chooseStatus(rng, [
                        ["completed", 0.78],
                        ["withdrawn", 0.08],
                        ["in_progress", 0.1],
                        ["enrolled", 0.04]
                    ]);
                else
                    enrollmentStatus = chooseStatus(rng, [
                        ["in_progress", 0.55],
                        ["enrolled", 0.35],
                        ["completed", 0.08],
                        ["withdrawn", 0.02]
                    ]);
                if (!["withdrawn", "cancelled"].includes(enrollmentStatus)) {
                    occupiedSeats += 1;
                }
                const enrolledAt = offsetDate(-rng.int(1, 120));
                const startedAt = ["in_progress", "completed"].includes(
                    enrollmentStatus
                )
                    ? offsetDate(-rng.int(1, 80))
                    : null;
                const completedAt =
                    enrollmentStatus === "completed"
                        ? offsetDate(-rng.int(0, 20))
                        : null;
                add("enrollments", {
                    _id: enrollmentId,
                    org: orgId,
                    course: course.id,
                    trainee: trainee.userId,
                    status: enrollmentStatus,
                    enrolledAt,
                    startedAt,
                    completedAt,
                    withdrawnAt:
                        enrollmentStatus === "withdrawn"
                            ? offsetDate(-3)
                            : null,
                    cancelledAt: null,
                    createdAt: enrolledAt,
                    updatedAt: now
                });

                const attemptWeights =
                    enrollmentStatus === "completed"
                        ? [
                              ["evaluated", 0.82],
                              ["submitted", 0.05],
                              ["in_progress", 0.03],
                              ["expired", 0.1]
                          ]
                        : [
                              ["evaluated", 0.25],
                              ["submitted", 0.12],
                              ["in_progress", 0.48],
                              ["expired", 0.15]
                          ];
                const attemptStatus =
                    enrollmentStatus === "completed" ||
                    (course.scenarioKey === "assessment-failure" &&
                        traineeOffset === 0)
                        ? "evaluated"
                        : chooseStatus(rng, attemptWeights);
                if (assessment?.status === "published") {
                    const attemptId = id(
                        "attempts",
                        `${enrollmentKey}:attempt-1`
                    );
                    const started = offsetDate(-rng.int(0, 20));
                    const expires =
                        attemptStatus === "in_progress"
                            ? offsetDate(1, 4)
                            : offsetDate(-1);
                    const isAssessmentFailure =
                        course.scenarioKey === "assessment-failure" &&
                        traineeOffset === 0;
                    const answers =
                        attemptStatus === "in_progress"
                            ? [
                                  {
                                      questionId: "q1",
                                      selectedOptionId: "a"
                                  },
                                  {
                                      questionId: "q2",
                                      selectedOptionId: "b"
                                  }
                              ]
                            : questions.map((question) => ({
                                  questionId: question.questionId,
                                  selectedOptionId:
                                      enrollmentStatus === "completed"
                                          ? question.correctOptionId
                                          : isAssessmentFailure
                                            ? question.correctOptionId === "d"
                                                ? "a"
                                                : "d"
                                            : chooseStatus(rng, [
                                                  [
                                                      question.correctOptionId,
                                                      0.78
                                                  ],
                                                  [
                                                      question.correctOptionId ===
                                                      "d"
                                                          ? "a"
                                                          : "d",
                                                      0.22
                                                  ]
                                              ])
                              }));
                    const score =
                        attemptStatus !== "evaluated"
                            ? null
                            : questions.reduce((total, question) => {
                                  const answer = answers.find(
                                      (item) =>
                                          item.questionId ===
                                          question.questionId
                                  );
                                  return (
                                      total +
                                      (answer?.selectedOptionId ===
                                      question.correctOptionId
                                          ? question.marks
                                          : 0)
                                  );
                              }, 0);
                    const percentage =
                        score === null ? null : (score / totalMarks) * 100;
                    add("attempts", {
                        _id: attemptId,
                        org: orgId,
                        assessment: assessment._id,
                        course: course.id,
                        trainee: trainee.userId,
                        attemptNumber: 1,
                        assessmentVersion: 1,
                        assessmentSnapshot: {
                            title: assessment.title,
                            description: assessment.description,
                            questions,
                            totalMarks,
                            passingPercentage: 60,
                            durationMinutes: 25
                        },
                        answers,
                        score,
                        totalMarks,
                        percentage,
                        status: attemptStatus,
                        startedAt: started,
                        expiresAt: expires,
                        submittedAt: ["submitted", "evaluated"].includes(
                            attemptStatus
                        )
                            ? offsetDate(-1)
                            : null,
                        evaluatedAt:
                            attemptStatus === "evaluated"
                                ? offsetDate(-1)
                                : null,
                        createdAt: started,
                        updatedAt: now
                    });
                }

                // CourseMaterial records are created only after a real file has
                // been uploaded and verified through the backend's Cloudinary flow.
                const existingMaterialId = id(
                    "materials",
                    `${orgKey}:${String(course.id)}:pdf-1`
                );
                course.materialId = existingMaterialId;
                course.materialOwnerId = course.trainer.userId;

                // Feedback is unique per trainee/course. It appears for completed
                // and some in-progress enrollments to populate moderation screens.
                if (
                    ["completed", "in_progress"].includes(enrollmentStatus) &&
                    rng.chance(0.68)
                ) {
                    const feedbackStatus = rng.chance(0.94)
                        ? "submitted"
                        : "hidden";
                    add("feedback", {
                        _id: id("feedback", enrollmentKey),
                        org: orgId,
                        course: course.id,
                        enrollment: enrollmentId,
                        trainee: trainee.userId,
                        trainer: course.trainer.userId,
                        category: rng.pick([
                            "course",
                            "trainer",
                            "material",
                            "general"
                        ]),
                        rating: rng.int(3, 5),
                        comment: rng.pick([
                            "The sessions were practical and easy to follow. The examples helped connect the material to day-to-day work.",
                            "Good pace and useful exercises. I would appreciate one more worked example in the next cohort.",
                            "The trainer explained the concepts clearly and encouraged questions.",
                            "The course was useful. More time for group practice would make it even stronger.",
                            "The materials were organised and the activities helped reinforce the learning outcomes."
                        ]),
                        status: feedbackStatus,
                        statusUpdatedBy:
                            feedbackStatus === "hidden" ? adminId : null,
                        statusUpdatedAt:
                            feedbackStatus === "hidden" ? offsetDate(-2) : null,
                        createdAt: offsetDate(-rng.int(0, 60)),
                        updatedAt: now
                    });
                }

                // A progress record is added later if a verified material exists.
                course._enrollmentRefs ??= [];
                course._enrollmentRefs.push({
                    enrollmentId,
                    traineeId: trainee.userId,
                    enrollmentStatus
                });
            }
            if (course.scenarioKey === "full") {
                course.courseRecord.capacity = Math.max(1, occupiedSeats);
            }
        }

        // Announcements demonstrate draft, published and archived visibility.
        const announcementSpecs = [
            {
                status: "published",
                audience: "everyone",
                title: "Welcome to the new learning cycle"
            },
            {
                status: "published",
                audience: "trainees",
                title: "Upcoming cohort learning sessions"
            },
            {
                status: "draft",
                audience: "trainers",
                title: "Trainer development roundtable"
            },
            {
                status: "archived",
                audience: "everyone",
                title: "Previous cycle completion notice"
            }
        ];
        announcementSpecs.forEach((spec, index) =>
            add("announcements", {
                _id: id("announcements", `${orgKey}:announcement-${index + 1}`),
                org: orgId,
                title: spec.title,
                message: `This is a fictional ${spec.audience} announcement for ${orgName}. It demonstrates the ${spec.status} announcement state and provides realistic text for the organisation communication interface.`,
                audience: spec.audience,
                status: spec.status,
                publishedAt:
                    spec.status === "published"
                        ? offsetDate(-rng.int(0, 35))
                        : null,
                expiresAt:
                    spec.status === "published"
                        ? offsetDate(rng.int(30, 120))
                        : null,
                createdBy: adminId,
                updatedBy: adminId,
                createdAt: offsetDate(-rng.int(1, 70)),
                updatedAt: now
            })
        );

        // Invitations store only token hashes. No raw invitation token is generated
        // for users to accept; pending entries are intentionally just test fixtures.
        const invitationStatuses = [
            "pending",
            "accepted",
            "revoked",
            "expired"
        ];
        invitationStatuses.forEach((status, index) => {
            const email =
                `invited.${index + 1}.${orgKey}@${options.dataset}.test`.toLowerCase();
            const acceptedUser = traineeContexts[index]?.userId ?? null;
            add("invitations", {
                _id: id("invitations", `${orgKey}:invitation-${index + 1}`),
                org: orgId,
                email,
                role: index % 2 === 0 ? "trainee" : "trainer",
                tokenHash: stableHex(
                    options.dataset,
                    `${orgKey}:invitation-token-${index + 1}`
                ),
                status,
                invitedBy: adminId,
                expiresAt:
                    status === "expired" ? offsetDate(-2) : offsetDate(14),
                acceptedBy: status === "accepted" ? acceptedUser : null,
                acceptedAt: status === "accepted" ? offsetDate(-1) : null,
                revokedBy: status === "revoked" ? adminId : null,
                revokedAt: status === "revoked" ? offsetDate(-1) : null,
                createdAt: offsetDate(-rng.int(0, 35)),
                updatedAt: now
            });
        });

        // Seed in-app messages for admins, trainers and trainees at varied read states.
        const recipientPool = [
            { userId: adminId, role: "admin" },
            ...trainerContexts.slice(0, 3).map((trainer) => ({
                userId: trainer.userId,
                role: "trainer"
            })),
            ...traineeContexts
                .slice(0, 12)
                .map((trainee) => ({ userId: trainee.userId, role: "trainee" }))
        ];
        recipientPool.forEach((recipient, index) => {
            const type = [
                "announcement_published",
                "course_assigned",
                "enrollment_updated",
                "assessment_available",
                "assessment_evaluated",
                "general"
            ][index % 6];
            const status = ["read", "unread", "archived"][index % 3];
            add("notifications", {
                _id: id("notifications", `${orgKey}:notification-${index + 1}`),
                org: orgId,
                recipient: recipient.userId,
                actor: adminId,
                type,
                title:
                    type === "announcement_published"
                        ? "New organisation announcement"
                        : type === "course_assigned"
                          ? "A trainer has been assigned"
                          : type === "enrollment_updated"
                            ? "Your enrolment has been updated"
                            : type === "assessment_available"
                              ? "Assessment available"
                              : type === "assessment_evaluated"
                                ? "Assessment results are ready"
                                : "Welcome to Ascendra",
                message: `A demonstration ${type.replaceAll("_", " ")} event has been created for ${orgName}. This message is synthetic test content.`,
                resource: null,
                channels: ["in_app"],
                status,
                readAt: status === "read" ? offsetDate(-1) : null,
                expiresAt: null,
                metadata: {
                    demoDataset: options.dataset,
                    audienceRole: recipient.role
                },
                createdAt: offsetDate(-rng.int(0, 30)),
                updatedAt: now
            });
        });

        orgContexts.push({
            orgId,
            orgName,
            adminId,
            competencyIds,
            skillIds,
            trainerContexts,
            traineeCount,
            courseContexts
        });
    }

    counts.organizations = collections.organizations.length;
    counts.users = collections.users.length;
    counts.traineesPerOrganization = `${options.minTrainees}-${options.maxTrainees}`;
    counts.trainersPerOrganization = `${options.minTrainers}-${options.maxTrainers}`;
    counts.requirementsPerOrganization = options.requirementsPerOrg;
    for (const [key, value] of Object.entries(collections))
        counts[key] = value.length;
    return { collections, orgContexts, counts };
}

/** Add one reusable course document and its progress rows when requested. */
async function buildCloudinaryMaterials(options, dataset, applyWrites) {
    if (!options.uploadFiles)
        return {
            insertedMaterials: 0,
            insertedProgress: 0,
            skipped: "--upload-files not supplied"
        };
    if (
        !env.cloudinary.cloudName ||
        !env.cloudinary.apiKey ||
        !env.cloudinary.apiSecret
    ) {
        throw new Error(
            "--upload-files requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the backend environment."
        );
    }
    cloudinary.config({
        cloud_name: env.cloudinary.cloudName,
        api_key: env.cloudinary.apiKey,
        api_secret: env.cloudinary.apiSecret,
        secure: true
    });
    const documentAssets = await listSeedAssets(
        path.join(SEED_ASSET_ROOT, "course-materials", "documents"),
        {
            extensions: [".pdf", ".doc", ".docx", ".ppt", ".pptx"],
            maxBytes: 500 * 1024 * 1024
        }
    );
    if (!documentAssets.length) {
        throw new Error(
            "No supported course documents are available in scripts/assets/course-materials/documents."
        );
    }
    const inventory = await listAscendraCloudinaryAssets();
    let insertedMaterials = 0;
    let insertedProgress = 0;
    let assetIndex = 0;
    for (const org of dataset.orgContexts) {
        for (const course of org.courseContexts) {
            if (
                !["draft", "published", "ongoing", "completed"].includes(
                    course.status
                )
            )
                continue;
            const materialId = course.materialId;
            let material = await CourseMaterial.findById(materialId).lean();
            if (!material) {
                const asset =
                    documentAssets[assetIndex++ % documentAssets.length];
                const file = await uploadVerifiedCourseAsset({
                    dataset: options.dataset,
                    orgId: String(org.orgId),
                    courseId: String(course.id),
                    asset,
                    inventory
                });
                const now = new Date();
                const materialRecord = {
                    _id: materialId,
                    org: org.orgId,
                    course: course.id,
                    title: `${course.title} â€” Learning Notes`,
                    description:
                        "Synthetic reusable learning resource from the Ascendra development asset library.",
                    materialType: courseMaterialType(asset.extension),
                    file,
                    uploadedBy: course.materialOwnerId,
                    displayOrder: 1,
                    status: "active",
                    createdAt: now,
                    updatedAt: now
                };
                await CourseMaterial.create(materialRecord);
                insertedMaterials += 1;
            }
            const progressRows = [];
            for (const enrollment of course._enrollmentRefs ?? []) {
                const key = `${String(course.id)}:${String(enrollment.traineeId)}:${String(materialId)}`;
                const status =
                    enrollment.enrollmentStatus === "completed"
                        ? "completed"
                        : enrollment.enrollmentStatus === "in_progress"
                          ? "in_progress"
                          : "not_started";
                const startedAt =
                    status === "not_started" ? null : offsetDate(-2);
                progressRows.push({
                    _id: stableObjectId(options.dataset, "progress", key),
                    org: org.orgId,
                    course: course.id,
                    enrollment: enrollment.enrollmentId,
                    trainee: enrollment.traineeId,
                    material: materialId,
                    status,
                    startedAt,
                    lastAccessedAt: startedAt,
                    completedAt: status === "completed" ? offsetDate(-1) : null,
                    createdAt: startedAt ?? new Date(),
                    updatedAt: new Date()
                });
            }
            if (applyWrites) {
                const result = await insertMissing(
                    LearningProgress,
                    progressRows,
                    "LearningProgress"
                );
                insertedProgress += result.inserted;
            }
        }
    }
    return { insertedMaterials, insertedProgress, skipped: null };
}

const MODEL_INSERT_ORDER = [
    ["users", User, "User"],
    ["organizations", Organization, "Organization"],
    ["memberships", OrganizationMembership, "OrganizationMembership"],
    ["competencies", Competency, "Competency"],
    ["skills", Skill, "Skill"],
    ["trainerProfiles", TrainerProfile, "TrainerProfile"],
    ["evidence", CompetencyEvidence, "CompetencyEvidence"],
    ["matchingConfigs", MatchingConfig, "MatchingConfig"],
    ["requirements", TrainingRequirement, "TrainingRequirement"],
    ["matchRuns", MatchRun, "MatchRun"],
    ["assignments", TrainerAssignment, "TrainerAssignment"],
    ["courses", Course, "Course"],
    ["enrollments", Enrollment, "Enrollment"],
    ["assessments", Assessment, "Assessment"],
    ["attempts", AssessmentAttempt, "AssessmentAttempt"],
    ["feedback", Feedback, "Feedback"],
    ["announcements", Announcement, "Announcement"],
    ["notifications", Notification, "Notification"],
    ["invitations", OrganizationInvitation, "OrganizationInvitation"]
];

function safetyCheck(options, databaseName) {
    if (env.nodeEnv === "production") {
        throw new Error("Refusing to seed because NODE_ENV=production.");
    }
    if (/prod|production|live/i.test(databaseName)) {
        throw new Error(
            `Refusing to seed a production-looking database name: ${databaseName}`
        );
    }
    if (options.apply && !options.confirmDb) {
        throw new Error("--apply requires --confirm-db <exact-database-name>.");
    }
    if (options.apply && options.confirmDb !== databaseName) {
        throw new Error(
            `Database confirmation mismatch. Connected database is '${databaseName}', but --confirm-db was '${options.confirmDb}'.`
        );
    }
    if (options.apply) {
        const password = process.env.DEMO_SEED_PASSWORD;
        if (!password) {
            throw new Error(
                "Set DEMO_SEED_PASSWORD in the local backend environment before applying seed records."
            );
        }
        if (password.length < 15) {
            throw new Error(
                "DEMO_SEED_PASSWORD must be at least 15 characters."
            );
        }
        if (Buffer.byteLength(password, "utf8") > 72) {
            throw new Error(
                "DEMO_SEED_PASSWORD must not exceed 72 UTF-8 bytes."
            );
        }
    }
}

async function main() {
    let options;
    try {
        options = parseArgs(process.argv.slice(2));
        if (options.help) {
            printHelp();
            return;
        }
        if (env.nodeEnv === "production")
            throw new Error(
                "NODE_ENV=production is not permitted for demo seeding."
            );
        await connectDatabase();
        const databaseName = mongoose.connection.name;
        safetyCheck(options, databaseName);

        console.log("\nASCENDRA DEMO DATA SEEDER");
        console.log("-------------------------");
        console.log(`Database: ${databaseName}`);
        console.log(`Profile: ${options.profile}`);
        console.log(
            `Mode: ${options.apply ? "APPLY â€” database writes enabled" : "DRY RUN â€” no database writes"}`
        );
        console.log(`Organisations: ${options.orgs}`);
        console.log(
            `Trainees per organisation: ${options.minTrainees}-${options.maxTrainees}`
        );
        console.log(
            `Trainers per organisation: ${options.minTrainers}-${options.maxTrainers}`
        );
        console.log(`Dataset namespace: ${options.dataset}`);
        console.log(
            `Cloudinary materials: ${options.uploadFiles ? "enabled" : "disabled"}`
        );

        const passwordHash = options.apply
            ? await hashPassword(process.env.DEMO_SEED_PASSWORD)
            : "DRY_RUN_HASH";
        const dataset = buildDataset(options, passwordHash);
        console.log("\nPlanned records:");
        for (const [name, value] of Object.entries(dataset.counts)) {
            console.log(`  ${name.padEnd(24)} ${value}`);
        }

        if (!options.apply) {
            console.log("\nDry run complete. Nothing was written.");
            console.log(
                "Review the counts, then rerun with --apply --confirm-db <exact-database-name>."
            );
            return;
        }

        console.log("\nWriting records in dependency order...");
        const summary = {};
        for (const [collectionKey, Model, label] of MODEL_INSERT_ORDER) {
            const result = await insertMissing(
                Model,
                dataset.collections[collectionKey],
                label
            );
            summary[label] = result;
            console.log(
                `  ${label.padEnd(24)} inserted ${String(result.inserted).padStart(5)} | already present ${result.existing}`
            );
        }

        if (options.uploadFiles) {
            console.log(
                "\nUploading authenticated course PDFs and creating progress records..."
            );
            const materialResult = await buildCloudinaryMaterials(
                options,
                dataset,
                true
            );
            console.log(
                `  CourseMaterial inserted ${materialResult.insertedMaterials}`
            );
            console.log(
                `  LearningProgress inserted ${materialResult.insertedProgress}`
            );
        } else {
            console.log(
                "\nCourseMaterial/LearningProgress file-backed rows were skipped."
            );
            console.log(
                "Use --upload-files with valid Cloudinary credentials to upload real authenticated PDFs and create linked progress records."
            );
        }

        console.log("\nCompleted successfully.");
        console.log(
            "Generated accounts use the locally configured DEMO_SEED_PASSWORD. Change it before exposing this database beyond local testing."
        );
        console.log(
            "Records are fictional. No platform administrator account was created or modified."
        );
        console.log(
            "The seeder is additive: it does not update or delete records from earlier runs."
        );
        console.log(
            "Course certificates are issued after curriculum content is seeded and authoritative completion checks pass."
        );
    } catch (error) {
        console.error("\nDemo seeding failed:", error?.stack || error);
        process.exitCode = 1;
    } finally {
        await disconnectDatabase().catch((error) => {
            console.error("Failed to close MongoDB connection:", error.message);
            process.exitCode = 1;
        });
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    await main();
}
