import test from "node:test";
import assert from "node:assert/strict";

import Enrollment from "../../../src/modules/enrollments/enrollment.model.js";
import LearningProgress from "../../../src/modules/learningProgress/learningProgress.model.js";
import AssessmentAttempt from "../../../src/modules/assessments/assessmentAttempt/assessmentAttempt.model.js";
import {
    getLearningAnalyticsLearners,
    openLearningAnalyticsLearnerExport
} from "../../../src/modules/dashboards/learningAnalytics/learningAnalytics.learners.service.js";

const orgId = "67a7a8d02751b91fba9d8732";
const activityRange = {
    $gte: new Date("2026-01-01T00:00:00.000Z"),
    $lt: new Date("2026-02-01T00:00:00.000Z")
};
const scope = {
    org: "organization-scope",
    course: { $in: ["authorized-course"] }
};

test("learner rows and their activity details use the selected period", async (t) => {
    let pipeline;
    t.mock.method(Enrollment, "aggregate", (stages) => {
        pipeline = stages;
        return Promise.resolve([
            {
                total: [{ value: 1 }],
                items: [{ _id: "enrollment" }]
            }
        ]);
    });

    const result = await getLearningAnalyticsLearners({
        scope,
        orgId,
        activityRange,
        page: 1,
        limit: 20
    });
    const detailStages = pipeline[2].$facet.items;
    const progressLookup = detailStages.find(
        (stage) => stage.$lookup?.from === LearningProgress.collection.name
    );
    const attemptLookup = detailStages.find(
        (stage) => stage.$lookup?.from === AssessmentAttempt.collection.name
    );

    assert.deepEqual(pipeline[0].$match, {
        ...scope,
        enrolledAt: activityRange
    });
    assert.deepEqual(
        progressLookup.$lookup.pipeline[0].$match.updatedAt,
        activityRange
    );
    assert.deepEqual(
        attemptLookup.$lookup.pipeline[0].$match.updatedAt,
        activityRange
    );
    assert.equal(detailStages.at(-1).$project.deadlineAt, 1);
    assert.equal(result.pagination.total, 1);
    assert.equal(result.items[0]._id, "enrollment");
});

test("full learner export returns an authorized bounded-batch cursor", async (t) => {
    let countMatch;
    let aggregatePipeline;
    let cursorOptions;
    const cursor = { close: async () => {} };
    t.mock.method(Enrollment, "countDocuments", (match) => {
        countMatch = match;
        return Promise.resolve(4);
    });
    t.mock.method(Enrollment, "aggregate", (stages) => {
        aggregatePipeline = stages;
        return {
            cursor: (options) => {
                cursorOptions = options;
                return cursor;
            }
        };
    });

    const result = await openLearningAnalyticsLearnerExport({
        scope,
        orgId,
        traineeId: "67a7a8d02751b91fba9d8733",
        activityRange
    });

    const { trainee, ...matchWithoutTrainee } = countMatch;
    assert.deepEqual(matchWithoutTrainee, {
        ...scope,
        enrolledAt: activityRange
    });
    assert.equal(String(trainee), "67a7a8d02751b91fba9d8733");
    assert.deepEqual(countMatch.course, scope.course);
    assert.equal(aggregatePipeline[0].$match.enrolledAt, activityRange);
    assert.equal(cursorOptions.batchSize, 100);
    assert.equal(result.total, 4);
    assert.equal(result.cursor, cursor);
});
