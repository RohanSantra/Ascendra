import test from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { randomBytes } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:1/document_seed_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
process.env.CLOUDINARY_CLOUD_NAME = "private-document-seed-test";
process.env.CLOUDINARY_API_KEY = "synthetic-api-key";
process.env.CLOUDINARY_API_SECRET = "synthetic-api-secret";

// Importing the helper must not run the CLI or connect to any database.
const { ensurePrivatePdf, formatPrivateDocumentSeedError } =
    await import("../../../scripts/seed-demo-documents.js");
const { verifyProfessionalCloudinaryResource } =
    await import("../../../src/modules/users/professionalDocuments/professionalDocument.storage.service.js");
const buffer = Buffer.from("%PDF-1.4\nSynthetic private seed PDF\n%%EOF\n");
const userId = "507f1f77bcf86cd799439011";
const publicId = "c12367c5-a490-47ab-9e4b-68af90beba77.pdf";
const assetFolder = `ascendra/users/${userId}/professional-documents`;
const input = { buffer, publicId, assetFolder };
const resource = (overrides = {}) => ({
    public_id: publicId,
    resource_type: "raw",
    type: "authenticated",
    asset_folder: assetFolder,
    bytes: buffer.length,
    ...overrides
});

test("reuses a verified raw PDF without format metadata and remains compatible with professional verification", async (t) => {
    const existing = resource();
    const read = t.mock.method(
        cloudinary.api,
        "resource",
        async (id, options) => {
            assert.equal(id, publicId);
            assert.deepEqual(options, {
                resource_type: "raw",
                type: "authenticated"
            });
            return existing;
        }
    );
    const upload = t.mock.method(cloudinary.uploader, "upload_stream", () => {
        assert.fail("An existing valid asset must not be uploaded again.");
    });
    assert.equal(await ensurePrivatePdf(input), existing);
    assert.equal(read.mock.callCount(), 1);
    assert.equal(
        await verifyProfessionalCloudinaryResource({
            publicId,
            resourceType: "raw",
            userId,
            kind: "document",
            mimeType: "application/pdf",
            size: buffer.length
        }),
        existing
    );
    assert.equal(read.mock.callCount(), 2);
    assert.equal(upload.mock.callCount(), 0);
});

test("accepts an organization application raw PDF when format is absent", async (t) => {
    const folder =
        "ascendra/organization-applications/507f1f77bcf86cd799439012";
    const existing = resource({ asset_folder: folder });
    t.mock.method(cloudinary.api, "resource", async () => existing);
    assert.equal(
        await ensurePrivatePdf({ ...input, assetFolder: folder }),
        existing
    );
});

for (const format of ["pdf", "PDF", null]) {
    test(`accepts valid raw PDF metadata with format ${JSON.stringify(format)}`, async (t) => {
        const existing = resource({ format });
        t.mock.method(cloudinary.api, "resource", async () => existing);
        assert.equal(await ensurePrivatePdf(input), existing);
    });
}

for (const [field, value] of [
    ["public_id", "another-file.pdf"],
    ["resource_type", "image"],
    ["type", "upload"],
    ["asset_folder", "another-users-folder"],
    ["bytes", buffer.length + 1],
    ["format", "docx"],
    ["format", ""]
]) {
    test(`rejects mismatched ${field} and names the failed check`, async (t) => {
        t.mock.method(cloudinary.api, "resource", async () =>
            resource({ [field]: value })
        );
        await assert.rejects(ensurePrivatePdf(input), (error) => {
            assert.match(error.message, /Cloudinary verification failed/);
            assert.ok(error.message.includes(`mismatched ${field}`));
            return true;
        });
    });
}

test("rejects a non-PDF public ID when provider format is missing", async (t) => {
    t.mock.method(cloudinary.api, "resource", async () =>
        resource({ public_id: "another-file.txt" })
    );
    await assert.rejects(
        ensurePrivatePdf({ ...input, publicId: "another-file.txt" }),
        /mismatched format/
    );
});

test("uploads only a missing asset with private non-overwriting options, then verifies its metadata", async (t) => {
    const uploaded = resource();
    let present = false;
    const read = t.mock.method(cloudinary.api, "resource", async () => {
        if (!present) throw { error: { http_code: 404 } };
        return uploaded;
    });
    const upload = t.mock.method(
        cloudinary.uploader,
        "upload_stream",
        (options, callback) => {
            assert.deepEqual(options, {
                resource_type: "raw",
                type: "authenticated",
                asset_folder: assetFolder,
                public_id: publicId,
                overwrite: false,
                unique_filename: false,
                use_filename: false
            });
            const chunks = [];
            return new Writable({
                write(chunk, _encoding, done) {
                    chunks.push(chunk);
                    done();
                },
                final(done) {
                    assert.deepEqual(Buffer.concat(chunks), buffer);
                    present = true;
                    callback(null, uploaded);
                    done();
                }
            });
        }
    );
    assert.equal(await ensurePrivatePdf(input), uploaded);
    assert.equal(read.mock.callCount(), 2);
    assert.equal(upload.mock.callCount(), 1);
    assert.equal(await ensurePrivatePdf(input), uploaded);
    assert.equal(upload.mock.callCount(), 1);
    assert.equal(read.mock.callCount(), 3);
});

test("propagates provider authorization failures without attempting an upload", async (t) => {
    const failure = Object.assign(
        new Error("Synthetic provider access denied"),
        { http_code: 403 }
    );
    t.mock.method(cloudinary.api, "resource", async () => {
        throw failure;
    });
    const upload = t.mock.method(cloudinary.uploader, "upload_stream", () =>
        assert.fail("Must not upload after access denial.")
    );
    await assert.rejects(ensurePrivatePdf(input), (error) => error === failure);
    assert.equal(upload.mock.callCount(), 0);
});

test("does not treat a successful upload response as verified storage metadata", async (t) => {
    let reads = 0;
    t.mock.method(cloudinary.api, "resource", async () => {
        if (reads++ === 0) throw { http_code: 404 };
        return resource({ type: "upload" });
    });
    t.mock.method(
        cloudinary.uploader,
        "upload_stream",
        (_options, callback) =>
            new Writable({
                write(_chunk, _encoding, done) {
                    done();
                },
                final(done) {
                    callback(null, resource());
                    done();
                }
            })
    );
    await assert.rejects(ensurePrivatePdf(input), /mismatched type/);
});

function withoutProviderWait(t) {
    const previousLimit = process.env.ASCENDRA_SEED_MAX_PROVIDER_WAIT_HOURS;
    process.env.ASCENDRA_SEED_MAX_PROVIDER_WAIT_HOURS = "0";
    t.after(() => {
        if (previousLimit === undefined)
            delete process.env.ASCENDRA_SEED_MAX_PROVIDER_WAIT_HOURS;
        else process.env.ASCENDRA_SEED_MAX_PROVIDER_WAIT_HOURS = previousLimit;
    });
}

for (const status of [420, 429]) {
    test(`stops on HTTP ${status} without retries or an upload and prints safe reset guidance`, async (t) => {
        withoutProviderWait(t);
        t.mock.method(Date, "now", () => Date.parse("2026-11-22T11:00:00Z"));
        const failure = {
            request_options: { auth: "synthetic-key:do-not-print-this-secret" },
            error: {
                http_code: status,
                message:
                    "Rate Limit Exceeded. Try again on 2026-11-22 12:00:00 UTC"
            }
        };
        const read = t.mock.method(cloudinary.api, "resource", async () => {
            throw failure;
        });
        const upload = t.mock.method(cloudinary.uploader, "upload_stream", () =>
            assert.fail("Must not upload on quota exhaustion.")
        );
        await assert.rejects(
            ensurePrivatePdf(input),
            (error) =>
                error.cause === failure &&
                /safe wait window/.test(error.message)
        );
        const output = formatPrivateDocumentSeedError(failure);
        assert.ok(output.includes(`HTTP ${status}`));
        assert.match(output, /22 Nov 2026/);
        assert.match(output, /5:30 pm IST/i);
        assert.match(output, /resume/);
        assert.equal(output.includes("request_options"), false);
        assert.equal(output.includes("do-not-print-this-secret"), false);
        assert.equal(read.mock.callCount(), 1);
        assert.equal(upload.mock.callCount(), 0);
    });
}

test("quota failure without a reset timestamp still explains how to resume", () => {
    const output = formatPrivateDocumentSeedError({
        http_code: 420,
        message: "Rate limited"
    });
    assert.match(output, /provider's quota reset/);
    assert.match(output, /Completed document records and links are saved/);
});

test("provider failures and unknown objects do not dump request credentials", () => {
    const provider = {
        error: { http_code: 401 },
        request_options: { auth: "do-not-print" }
    };
    assert.match(
        formatPrivateDocumentSeedError(provider),
        /credentials and access permissions/
    );
    assert.equal(
        formatPrivateDocumentSeedError(provider).includes("do-not-print"),
        false
    );
    assert.equal(
        formatPrivateDocumentSeedError({
            request_options: provider.request_options
        }).includes("do-not-print"),
        false
    );
    assert.equal(
        formatPrivateDocumentSeedError(
            new Error("Invalid synthetic-api-key:synthetic-api-secret")
        ),
        "Invalid [redacted]:[redacted]"
    );
});

test("a post-upload quota failure leaves the uploaded asset available for one-read recovery", async (t) => {
    withoutProviderWait(t);
    let present = false;
    let limited = true;
    const read = t.mock.method(cloudinary.api, "resource", async () => {
        if (!present) throw { http_code: 404 };
        if (limited) throw { error: { http_code: 420 } };
        return resource();
    });
    const upload = t.mock.method(
        cloudinary.uploader,
        "upload_stream",
        (_options, callback) =>
            new Writable({
                write(_chunk, _encoding, done) {
                    done();
                },
                final(done) {
                    present = true;
                    callback(null, resource());
                    done();
                }
            })
    );
    await assert.rejects(
        ensurePrivatePdf(input),
        (error) =>
            error.cause?.error?.http_code === 420 &&
            /safe wait window/.test(error.message)
    );
    assert.equal(read.mock.callCount(), 2);
    limited = false;
    assert.deepEqual(await ensurePrivatePdf(input), resource());
    assert.equal(read.mock.callCount(), 3);
    assert.equal(upload.mock.callCount(), 1);
});
