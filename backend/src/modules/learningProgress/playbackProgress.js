/**
 * @file playbackProgress.js
 * @module learningProgress/playbackProgress.js
 * @description
 * Pure supporting logic for calculating video playback progress.
 *
 * Playback telemetry is evidence of activity, not proctoring. This module
 * credits only plausible forward playback observed between server requests.
 * Seeking, jumping forward, or reporting an arbitrary playback position does
 * not independently earn watched-time credit.
 *
 * The caller is responsible for persisting the returned state and enforcing
 * playback revision/concurrency checks.
 */

import AppError from "../../core/errors/AppError.js";

/**
 * Calculates verified playback progress from the previous playback state
 * and the latest client-reported playback position.
 *
 * Watched-time credit is granted only when:
 * - A previous playback timestamp exists.
 * - The elapsed time is positive and no greater than 35 seconds.
 * - Playback moved forward.
 * - The reported movement is plausible relative to elapsed server time.
 *
 * Credited intervals are merged with existing watched ranges. Completion
 * requires at least 90% watched coverage and a verified maximum position
 * reaching at least 90% of the video's duration.
 *
 * @param {Object} params - Playback calculation inputs.
 * @param {Object} params.existing - Previously persisted playback state.
 * @param {number} params.durationSeconds - Verified video duration in seconds.
 * @param {number} params.positionSeconds - Latest reported playback position.
 * @param {Date} [params.now=new Date()] - Server-side timestamp for this update.
 *
 * @returns {{
 *   positionSeconds: number,
 *   watchedSeconds: number,
 *   watchedRanges: Array<{start: number, end: number}>,
 *   maxPositionSeconds: number,
 *   lastPlaybackAt: Date,
 *   complete: boolean
 * }} Calculated playback state.
 *
 * @throws {AppError} VIDEO_METADATA_REQUIRED when the video duration is invalid.
 * @throws {AppError} PLAYBACK_INVALID when the reported position is invalid.
 * @throws {AppError} PLAYBACK_RANGE_LIMIT when too many discontinuous ranges exist.
 */
export function calculatePlaybackProgress({
    existing,
    durationSeconds,
    positionSeconds,
    now = new Date()
}) {
    // A verified duration is required before calculating a completion threshold.
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        throw new AppError(
            "Video duration must be verified by storage before playback completion can be recorded.",
            409,
            "VIDEO_METADATA_REQUIRED"
        );
    }

    // Permit a small client rounding tolerance, but never persist beyond duration.
    if (
        !Number.isFinite(positionSeconds) ||
        positionSeconds < 0 ||
        positionSeconds > durationSeconds + 2
    ) {
        throw new AppError(
            "Playback position is outside the video duration.",
            422,
            "PLAYBACK_INVALID"
        );
    }

    const position = Math.min(positionSeconds, durationSeconds);

    // Use server-observed elapsed time rather than trusting client-reported
    // playback duration. Negative clock differences receive no credit.
    const elapsed = existing.lastPlaybackAt
        ? Math.max(0, (now - new Date(existing.lastPlaybackAt)) / 1000)
        : 0;

    const delta = position - (existing.positionSeconds ?? 0);

    // Credit only plausible forward playback within the accepted request gap.
    // The multiplier allows modest timing variance without rewarding large seeks.
    const credit =
        elapsed > 0 && elapsed <= 35 && delta > 0 && delta <= elapsed * 2 + 2
            ? Math.min(delta, elapsed * 2)
            : 0;

    // Preserve previously watched intervals and add only the newly credited
    // interval. Sorting allows overlapping or adjacent intervals to merge.
    const ranges = [
        ...(existing.watchedRanges ?? []).map((range) => ({
            start: range.start,
            end: range.end
        })),
        ...(credit > 0 ? [{ start: position - credit, end: position }] : [])
    ].sort((a, b) => a.start - b.start);

    const watchedRanges = [];

    for (const range of ranges) {
        const last = watchedRanges.at(-1);

        if (last && range.start <= last.end) {
            last.end = Math.max(last.end, range.end);
        } else {
            watchedRanges.push({ ...range });
        }
    }

    // Bound stored telemetry to prevent unbounded growth from repeated seeking.
    if (watchedRanges.length > 1000) {
        throw new AppError(
            "Playback has too many discontinuous ranges. Contact your trainer.",
            409,
            "PLAYBACK_RANGE_LIMIT"
        );
    }

    // Merged ranges represent unique watched coverage, not total playback events.
    const watchedSeconds = Math.min(
        durationSeconds,
        watchedRanges.reduce(
            (total, range) => total + range.end - range.start,
            0
        )
    );

    // Track the furthest position reached through credited playback only.
    // A seek to the end therefore cannot independently satisfy completion.
    const maxPositionSeconds = Math.max(
        existing.maxPositionSeconds ?? 0,
        credit > 0 ? position : 0
    );

    return {
        positionSeconds: position,
        watchedSeconds,
        watchedRanges,
        maxPositionSeconds,
        lastPlaybackAt: now,
        complete:
            watchedSeconds >= durationSeconds * 0.9 &&
            maxPositionSeconds >= durationSeconds * 0.9
    };
}
