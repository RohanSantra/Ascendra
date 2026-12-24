/**
 * @file seed-error.js
 * @description Redacts provider credentials while keeping seed failures actionable.
 */

function redactSecrets(value, secrets) {
    let message = String(value ?? "Unknown seeding failure.");
    for (const secret of secrets) {
        if (secret) message = message.split(secret).join("[redacted]");
    }
    return message.replace(
        /((?:password|api[_-]?secret|access[_-]?token)\s*[:=]\s*)[^\s,;]+/gi,
        "$1[redacted]"
    );
}

/**
 * Formats a seed error without dumping Cloudinary request options or auth headers.
 * Rate limit reset timestamps stay machine-readable for the full seed coordinator.
 *
 * @param {unknown} error Seeder/provider failure.
 * @param {{secrets?:string[]}} [options] Values that must be redacted.
 * @returns {string} Safe, actionable failure detail.
 */
export function formatSeedError(error, { secrets = [] } = {}) {
    const status = Number(
        error?.http_code ??
            error?.statusCode ??
            error?.status ??
            error?.error?.http_code ??
            0
    );
    const rawMessage = error?.error?.message ?? error?.message;
    const message = redactSecrets(
        rawMessage ??
            "Unexpected seeding failure; provider request details omitted.",
        secrets
    );

    if (
        status === 420 ||
        status === 429 ||
        /rate limit exceeded|too many requests/i.test(message)
    ) {
        const reset = message.match(
            /Try again on (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) UTC/i
        )?.[1];
        const resetDate = reset
            ? new Date(`${reset.replace(" ", "T")}Z`)
            : null;
        const resetMarker =
            resetDate && Number.isFinite(resetDate.getTime())
                ? ` RATE_LIMIT_RESET_AT=${resetDate.toISOString()}.`
                : "";
        return `Provider rate limit reached${status ? ` (HTTP ${status})` : ""}: ${message}.${resetMarker} Rerun the same deterministic seed command after the quota reset to reconcile saved records and assets.`;
    }

    if (status > 0 || error?.request_options) {
        return `Provider request failed${status ? ` (HTTP ${status})` : ""}: ${message}`;
    }

    const detail =
        error instanceof Error ? (error.stack ?? error.message) : message;
    return redactSecrets(detail, secrets);
}
