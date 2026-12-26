import test from "node:test";
import assert from "node:assert/strict";

import { createEvidenceSchema } from "../../../src/modules/competencyEvidence/submissions/competencyEvidence.validation.js";

const draft = {
    type: "qualification",
    competencies: [],
    skills: [],
    title: "",
    details: {},
    submissionStatus: "draft"
};

test("allows incomplete evidence to be saved as a draft", () => {
    const result = createEvidenceSchema.safeParse({ body: draft });
    assert.equal(result.success, true);
});

test("requires complete evidence details and title before submission", () => {
    const result = createEvidenceSchema.safeParse({
        body: { ...draft, submissionStatus: "submitted" }
    });
    assert.equal(result.success, false);
});

test("accepts complete qualification evidence for submission", () => {
    const result = createEvidenceSchema.safeParse({
        body: {
            ...draft,
            title: "Bachelor of Engineering",
            submissionStatus: "submitted",
            details: {
                qualificationName: "Bachelor of Engineering",
                institution: "Example Institute"
            }
        }
    });
    assert.equal(result.success, true);
});
