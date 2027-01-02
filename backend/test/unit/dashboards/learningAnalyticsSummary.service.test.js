import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import AssessmentAttempt from "../../../src/modules/assessments/assessmentAttempt/assessmentAttempt.model.js";
import {
    calculateAnalyticsRate,
    getAssessmentStatistics
} from "../../../src/modules/dashboards/learningAnalytics/learningAnalytics.summary.service.js";

test("analytics percentages are unavailable when no records form a denominator", () => {
    assert.equal(calculateAnalyticsRate(0, 0), null);
    assert.equal(calculateAnalyticsRate(1, 4), 25);
});

test("analytics do not treat attempts missing a passing threshold as passing", async (t) => {
    let pipeline;
    const org = new mongoose.Types.ObjectId();
    const activityRange = {
        $gte: new Date("2026-01-01T00:00:00.000Z"),
        $lt: new Date("2026-02-01T00:00:00.000Z")
    };

    t.mock.method(AssessmentAttempt, "aggregate", (aggregation) => {
        pipeline = aggregation;
        return Promise.resolve([]);
    });

    await getAssessmentStatistics({ org, course: { $in: [] } }, activityRange);

    const threshold = pipeline[1].$group.passed.$sum.$cond[0].$gte[1];
    assert.deepEqual(threshold, {
        $ifNull: ["$assessmentSnapshot.passingPercentage", 101]
    });
});
