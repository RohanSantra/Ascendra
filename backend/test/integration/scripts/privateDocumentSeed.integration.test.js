import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { demoSeedObjectId } from "../../../scripts/lib/demo-seed-identities.js";

test("private document seeding reuses canonical assets and repairs interrupted links", async (t) => {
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

    const manifest = JSON.parse(
        await readFile(
            new URL("../../../scripts/assets/manifest.json", import.meta.url),
            "utf8"
        )
    );
    const canonicalResources = manifest.assets
        .filter((asset) =>
            [
                "professional-documents",
                "organization-applications",
                "competency-evidence"
            ].includes(asset.category)
        )
        .map((asset) => ({
            public_id: asset.cloudinaryPublicId,
            resource_type: asset.cloudinaryResourceType,
            type: "authenticated",
            asset_folder: asset.cloudinaryAssetFolder,
            bytes: asset.fileSize,
            format: asset.format
        }));
    t.mock.method(cloudinary.search, "expression", () => ({
        max_results() {
            return this;
        },
        async execute() {
            return { resources: canonicalResources };
        }
    }));
    t.mock.method(cloudinary.api, "resource", () =>
        assert.fail("Canonical inventory must avoid individual asset reads.")
    );
    t.mock.method(cloudinary.uploader, "upload", () =>
        assert.fail("Canonical assets must not be uploaded per owner.")
    );

    const args = [
        "--dataset",
        dataset,
        "--apply",
        "--upload",
        "--confirm-db",
        database
    ];
    await seedPrivateDocuments(args);
    await mongoose.connect(uri);
    assert.equal(await model("ProfessionalDocument").countDocuments(), 2);
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        2
    );
    const firstMembership = await model("OrganizationMembership")
        .findOne({ user: trainers[0] })
        .lean();
    const firstApplication = await model("Organization")
        .findOne({ _id: { $in: applications } })
        .lean();
    assert.equal(firstMembership.applicationDocuments.length, 1);
    assert.equal(firstApplication.supportingDocuments.length, 1);
    await mongoose.disconnect();

    await mongoose.connect(uri);
    await model("OrganizationMembership").collection.updateOne(
        { user: trainers[0] },
        { $set: { applicationDocuments: [] } }
    );
    await model("Organization").collection.updateOne(
        { _id: firstApplication._id },
        { $set: { supportingDocuments: [] } }
    );
    await mongoose.disconnect();

    await seedPrivateDocuments(args);
    await mongoose.connect(uri);
    assert.equal(await model("ProfessionalDocument").countDocuments(), 2);
    assert.equal(
        await model("OrganizationApplicationDocument").countDocuments(),
        2
    );
    assert.equal(
        (
            await model("OrganizationMembership")
                .findOne({ user: trainers[0] })
                .lean()
        ).applicationDocuments.length,
        1
    );
    assert.equal(
        (await model("Organization").findById(firstApplication._id).lean())
            .supportingDocuments.length,
        1
    );
});
