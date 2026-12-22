import test from "node:test";
import assert from "node:assert/strict";
import {
    validateEvidenceFile,
    getEvidenceFileAccess,
    MAX_EVIDENCE_FILE_SIZE
} from "../../../src/modules/competencyEvidence/attachments/evidenceAttachment.storage.js";

test("evidence upload validates actual bytes, extension, MIME and maximum size", () => {
    const pdf = {
        originalname: "degree.pdf",
        mimetype: "application/pdf",
        buffer: Buffer.from("%PDF-1.7 test")
    };
    assert.equal(validateEvidenceFile(pdf).checksum.length, 64);
    assert.throws(
        () =>
            validateEvidenceFile({
                ...pdf,
                buffer: Buffer.from("<html>fake PDF")
            }),
        { code: "INVALID_EVIDENCE_FILE" }
    );
    assert.throws(
        () => validateEvidenceFile({ ...pdf, originalname: "degree.svg" }),
        { code: "INVALID_EVIDENCE_FILE" }
    );
    assert.throws(
        () => validateEvidenceFile({ ...pdf, mimetype: "text/html" }),
        { code: "INVALID_EVIDENCE_FILE" }
    );
    assert.throws(
        () =>
            validateEvidenceFile({
                ...pdf,
                buffer: Buffer.alloc(MAX_EVIDENCE_FILE_SIZE + 1)
            }),
        { code: "INVALID_EVIDENCE_FILE" }
    );
    assert.throws(() => validateEvidenceFile(), {
        code: "INVALID_EVIDENCE_FILE"
    });
    const png = {
        originalname: "proof.png",
        mimetype: "image/png",
        buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    };
    assert.equal(validateEvidenceFile(png).extension, ".png");
    assert.equal(
        validateEvidenceFile({
            originalname: "proof.jpg",
            mimetype: "image/jpeg",
            buffer: Buffer.from([255, 216, 255])
        }).extension,
        ".jpg"
    );
});

test("unvalidated legacy and cross-organization storage keys never receive a download URL", () => {
    const org = "111111111111111111111111",
        evidence = "222222222222222222222222";
    for (const file of [
        null,
        { storageProvider: "cloudinary", storageKey: "anything.pdf" },
        {
            verifiedUpload: true,
            storageProvider: "cloudinary",
            storageKey: `ascendra/evidence/333333333333333333333333/${evidence}/00000000-0000-0000-0000-000000000000.pdf`
        }
    ]) {
        assert.throws(() => getEvidenceFileAccess(file, org, evidence), {
            code: "EVIDENCE_ATTACHMENT_UNAVAILABLE"
        });
    }
});
