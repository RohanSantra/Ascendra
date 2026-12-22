import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import app from "../../../src/app.js";
import Certificate from "../../../src/modules/certifications/certificate.model.js";
import {
    startTestDatabase,
    clearTestDatabase,
    stopTestDatabase
} from "../../helpers/database.js";

let server, baseUrl;
const canonical = "a".repeat(40);
const legacy = "ABCDEF0123456789ABCDEF01";
before(async () => {
    await startTestDatabase();
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/certificates/verify`;
});
beforeEach(async () => {
    await clearTestDatabase();
    await Certificate.collection.insertMany(
        [canonical, legacy].map((verificationRef, index) => ({
            verificationRef,
            number: `ASC-TEST-${index}`,
            recipientPublicName: "Public Learner",
            recipientName: "Private Full Name",
            courseTitle: "Course title",
            organizationName: "Organization",
            org: new mongoose.Types.ObjectId(),
            trainee: new mongoose.Types.ObjectId(),
            course: new mongoose.Types.ObjectId(),
            curriculumVersion: 1,
            issuedAt: new Date("2026-11-24T00:00:00Z"),
            status: index ? "revoked" : "issued",
            revokedAt: index ? new Date("2026-11-24T01:00:00Z") : null
        }))
    );
});
after(async () => {
    if (server)
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve()))
        );
    await stopTestDatabase();
});

test("public verification accepts current and legacy references and preserves revocation status", async () => {
    for (const [index, reference] of [canonical, legacy].entries()) {
        const response = await fetch(`${baseUrl}/${reference}`);
        const body = await response.json();
        assert.equal(response.status, 200, JSON.stringify(body));
        assert.equal(body.data.status, index ? "revoked" : "issued");
        assert.equal(body.data.number, `ASC-TEST-${index}`);
        assert.equal(body.data.recipientName, undefined);
        assert.equal(body.data.org, undefined);
        assert.equal(body.data.trainee, undefined);
        assert.equal(body.data.verificationRef, undefined);
    }
});

test("public verification continues rejecting malformed references", async () => {
    for (const reference of [
        "a".repeat(24),
        "A".repeat(40),
        "g".repeat(40),
        "A".repeat(23),
        "a".repeat(41)
    ]) {
        const response = await fetch(`${baseUrl}/${reference}`);
        assert.equal(response.status, 422, reference);
    }
});

test("an unknown supported legacy reference returns not found rather than a validation failure", async () => {
    assert.equal((await fetch(`${baseUrl}/${"B".repeat(24)}`)).status, 404);
});
