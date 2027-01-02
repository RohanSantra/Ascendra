/**
 * @file learningAnalytics.controller.js
 *
 * Handles HTTP requests for organization learning analytics and platform
 * operations analytics. Delegates reporting logic to the analytics services.
 *
 * @module dashboards/learningAnalytics/learningAnalytics.controller.js
 * @description Handles HTTP requests for organization learning analytics and platform operations analytics. Delegates reporting logic to the analytics services.
 */

import ApiResponse from "../../../core/responses/ApiResponse.js";
import {
    learningAnalytics,
    openLearningAnalyticsExport
} from "./learningAnalytics.service.js";

const LEARNER_EXPORT_COLUMNS = [
    "period_start_utc",
    "period_end_exclusive_utc",
    "exported_at_utc",
    "learner_name",
    "course_name",
    "enrollment_status",
    "enrolled_at_utc",
    "deadline_at_utc",
    "completed_resources",
    "watched_seconds",
    "best_assessment_score_pct",
    "evaluated_attempts",
    "last_activity_at_utc"
];

function csvCell(value) {
    if (value == null || value === "") return "";
    if (typeof value === "number")
        return Number.isFinite(value) ? String(value) : "";
    if (value instanceof Date) value = value.toISOString();
    const text = String(value);
    const firstNonWhitespace = text.trimStart()[0];
    const safe =
        text.charCodeAt(0) <= 0x1f ||
        ["=", "+", "-", "@"].includes(firstNonWhitespace)
            ? `'${text}`
            : text;
    return `"${safe.replaceAll('"', '""')}"`;
}

function learnerCsvRow(row, query, exportedAt) {
    return [
        query.from,
        query.to,
        exportedAt,
        [row.person?.firstName, row.person?.lastName].filter(Boolean).join(" "),
        row.courseInfo?.title,
        row.status,
        row.enrolledAt,
        row.deadlineAt,
        row.progress?.completedMaterials ?? 0,
        row.progress?.watchedSeconds ?? 0,
        row.assessment?.bestScore,
        row.assessment?.attempts ?? 0,
        row.progress?.lastActivityAt
    ]
        .map(csvCell)
        .join(",");
}

function writeChunk(response, chunk) {
    if (response.destroyed) return Promise.resolve(false);
    if (response.write(chunk)) return Promise.resolve(true);
    return new Promise((resolve) => {
        const finish = (writable) => {
            response.off("drain", onDrain);
            response.off("close", onClose);
            resolve(writable);
        };
        const onDrain = () => finish(true);
        const onClose = () => finish(false);
        response.once("drain", onDrain);
        response.once("close", onClose);
    });
}

function requestContext(req) {
    return {
        orgId: req.user.orgId,
        userId: req.user.userId,
        role: req.organizationMembership.role,
        platformRole: req.user.platformRole
    };
}
/**
 * Returns organization-level learning analytics.
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<object>} Standard API response.
 */
export async function getLearningAnalytics(req, res) {
    const result = await learningAnalytics(
        requestContext(req),
        req.validated.query
    );

    return ApiResponse.ok(res, "Learning analytics retrieved.", result);
}

/** Streams the complete filtered learner set without buffering it in memory. */
export async function exportLearningAnalytics(req, res) {
    const query = req.validated.query;
    const { cursor, total } = await openLearningAnalyticsExport(
        requestContext(req),
        query
    );
    const exportedAt = new Date().toISOString();

    res.status(200);
    res.set({
        "Cache-Control": "private, no-store",
        "Content-Disposition":
            'attachment; filename="ascendra-learning-insights.csv"',
        "Content-Type": "text/csv; charset=utf-8",
        "X-Exported-Record-Count": String(total)
    });
    res.flushHeaders();

    try {
        const header = `${LEARNER_EXPORT_COLUMNS.map(csvCell).join(",")}\r\n`;
        if (!(await writeChunk(res, `\uFEFF${header}`))) return;

        for await (const row of cursor) {
            if (
                !(await writeChunk(
                    res,
                    `${learnerCsvRow(row, query, exportedAt)}\r\n`
                ))
            )
                return;
        }

        if (!res.destroyed) res.end();
    } catch (error) {
        res.destroy(error);
        throw error;
    } finally {
        await cursor.close();
    }
}
