import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { stat } from "node:fs/promises";
import { extname } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { demoSeedObjectId } from "../../../scripts/lib/demo-seed-identities.js";

test("private PDF seeding checkpoints verified records across quota failures and resumes without rereading completed assets", async (t) => {
    const replicaSet = await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: "wiredTiger" }
    });
    t.after(async () => {
        await mongoose.disconnect();
        await replicaSet.stop();
    });
    const database = "private_document_seed_regression";
    const uri = replicaSet.getUri(database);
    process.env.MONGODB_URI = uri;
    process.env.CLIENT_URL ||= "http://localhost:3000";
    process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
    process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
    process.env.NODE_ENV = "development";
    process.env.ASCENDRA_SEED_MAX_PROVIDER_WAIT_HOURS = "0";
    process.env.CLOUDINARY_CLOUD_NAME = "private-seed-regression";
    process.env.CLOUDINARY_API_KEY = "synthetic-key";
    process.env.CLOUDINARY_API_SECRET = "synthetic-secret";
    await import("../../../src/app.js");
    const { seedPrivateDocuments } =
        await import("../../../scripts/seed-demo-documents.js");
    const model = (name) => mongoose.model(name);
    const oid = () => new mongoose.Types.ObjectId();
    const dataset = "private-seed";
    const org = demoSeedObjectId(dataset, "organizations", "org-001");
    const trainers = ["001", "002"].map((index) =>
        demoSeedObjectId(dataset, "users", `org-001:trainer-${index}`)
    );
    const applicationKeys = ["pending", "pending-5"];
    const applicants = applicationKeys.map((statusKey) =>
        demoSeedObjectId(
            dataset,
            "applicant-user",
            `${String(org)}:${statusKey}`
        )
    );
    const applications = applicationKeys.map((statusKey) =>
        demoSeedObjectId(
            dataset,
            "application-organization",
            `${String(org)}:${statusKey}`
        )
    );
    const memberships = [oid(), oid()];
    await mongoose.connect(uri);
    await model("User").collection.insertMany(
        [...trainers, ...applicants].map((id, index) => ({
            _id: id,
            firstName: "Synthetic",
            lastName: `User${index}`,
            email: `user${index}@private-seed.test`,
            status: "active",
            platformRole: "user"
        }))
    );
    await model("Organization").collection.insertMany([
        {
            _id: org,
            slug: "demo-private-seed-active-001",
            name: "Demo organization",
            status: "active"
        },
        ...applications.map((id, index) => ({
            _id: id,
            slug: `application-private-seed-${index}`,
            name: `Application ${index}`,
            status: "pending",
            createdBy: applicants[index],
            supportingDocuments: []
        }))
    ]);
    await model("OrganizationMembership").collection.insertMany(
        trainers.map((id, index) => ({
            _id: memberships[index],
            org,
            user: id,
            role: "trainer",
            status: "approved",
            applicationDocuments: []
        }))
    );
    await mongoose.disconnect();

    const assets = new Map();
    let calls = 0;
    let quota = 1;
    let uploads = 0;
    const quotaError = {
        error: { http_code: 420, message: "Rate limit exceeded" }
    };
    t.mock.method(cloudinary.search, "expression", () => ({
        max_results() {
            return this;
        },
        async execute() {
            return { resources: [...assets.values()] };
        }
    }));
    const read = t.mock.method(cloudinary.api, "resource", () => {
        assert.fail("The inventory path should not read individual assets.");
    });
    t.mock.method(cloudinary.uploader, "upload", async (file, options) => {
        assert.equal(options.overwrite, false);
        calls += 1;
        if (calls > quota) throw quotaError;
        const asset = {
            public_id: options.public_id,
            resource_type: options.resource_type,
            type: "authenticated",
            asset_folder: options.asset_folder,
            format: extname(file).slice(1),
            bytes: (await stat(file)).size
        };
        assets.set(options.public_id, asset);
        uploads += 1;
        return asset;
    });
    const output = [];
    t.mock.method(console, "log", (...args) => output.push(args.join(" ")));
    const args = [
        "--dataset",
        dataset,
        "--apply",
        "--upload",
        "--confirm-db",
        database
    ];

    // The first quota failure must retain the first verified resume and its link.
    await assert.rejects(
        seedPrivateDocuments(args),
        (error) => error === quotaError
    );
    assert.equal(calls, 2);
    assert.equal(uploads, 1);
    assert.equal(
        output.some((line) =>
            line.includes("Private document seeding completed.")
        ),
        false
    );
    await mongoose.connect(uri);
    const firstDocument = await model("ProfessionalDocument").findOne().lean();
    assert.equal(await model("ProfessionalDocument").countDocuments(), 1);
    assert.equal(
        (
            await model("OrganizationMembership")
                .findOne({ user: firstDocument.user })
                .lean()
        ).applicationDocuments.length,
        1
    );
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        0
    );
    await mongoose.disconnect();

    // Skip the saved resume; checkpoint the second resume and first application.
    calls = 0;
    quota = 2;
    await assert.rejects(
        seedPrivateDocuments(args),
        (error) => error === quotaError
    );
    assert.equal(calls, 3);
    assert.equal(uploads, 3);
    await mongoose.connect(uri);
    assert.equal(await model("ProfessionalDocument").countDocuments(), 2);
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        1
    );
    const linkedApplication = await model("Organization")
        .findOne({
            _id: { $in: applications },
            "supportingDocuments.0": { $exists: true }
        })
        .lean();
    assert.ok(linkedApplication);
    await mongoose.disconnect();

    // A later quota window uploads only the final missing document.
    calls = 0;
    quota = Infinity;
    await seedPrivateDocuments(args);
    assert.equal(calls, 1);
    assert.equal(uploads, 4);
    assert.equal(cloudinary.config().hide_sensitive, true);
    await mongoose.connect(uri);
    assert.equal(await model("ProfessionalDocument").countDocuments(), 2);
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        2
    );
    // Simulate interruption between metadata and link persistence.
    await model("OrganizationMembership").collection.updateOne(
        { user: firstDocument.user },
        { $set: { applicationDocuments: [] } }
    );
    await model("Organization").collection.updateOne(
        { _id: linkedApplication._id },
        { $set: { supportingDocuments: [] } }
    );
    await mongoose.disconnect();

    // Completed metadata bypasses Cloudinary and repairs links even with no quota.
    calls = 0;
    quota = 0;
    await seedPrivateDocuments(args);
    assert.equal(calls, 0);
    assert.equal(read.mock.callCount(), 0);
    assert.equal(uploads, 4);
    await mongoose.connect(uri);
    assert.equal(
        (
            await model("OrganizationMembership")
                .findOne({ user: firstDocument.user })
                .lean()
        ).applicationDocuments.length,
        1
    );
    assert.equal(
        (await model("Organization").findById(linkedApplication._id).lean())
            .supportingDocuments.length,
        1
    );
    assert.equal(await model("ProfessionalDocument").countDocuments(), 2);
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        2
    );
});
