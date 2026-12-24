/**
 * @file provider-retry.js
 * @description Conservative retry and wait handling for provider reads.
 */

const DEFAULT_MAX_WAIT_HOURS = 12;
const MAX_TRANSIENT_DELAY_MS = 30 * 1000;

function getDefaultMaxWaitMs() {
    const configuredValue = process.env.ASCENDRA_SEED_MAX_PROVIDER_WAIT_HOURS;
    const configuredHours = configuredValue?.trim()
        ? Number(configuredValue)
        : Number.NaN;
    const hours =
        Number.isFinite(configuredHours) &&
        configuredHours >= 0 &&
        configuredHours <= 24
            ? configuredHours
            : DEFAULT_MAX_WAIT_HOURS;
    return hours * 60 * 60 * 1000;
}

function getStatus(error) {
    return Number(
        error?.http_code ??
            error?.statusCode ??
            error?.status ??
            error?.error?.http_code ??
            0
    );
}

function getErrorText(error) {
    return String(error?.error?.message ?? error?.message ?? "");
}

function getRetryAt(error) {
    const message = getErrorText(error);
    const cloudinaryReset = message.match(
        /Try again on (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) UTC/i
    )?.[1];

    if (cloudinaryReset) {
        const value = new Date(`${cloudinaryReset.replace(" ", "T")}Z`);
        if (Number.isFinite(value.getTime())) return value;
    }

    const headers = error?.response?.headers ?? error?.headers ?? {};
    const retryAfter = headers["retry-after"] ?? headers["Retry-After"];
    if (retryAfter != null) {
        const seconds = Number(retryAfter);
        if (Number.isFinite(seconds)) {
            return new Date(Date.now() + Math.max(0, seconds) * 1000);
        }
        const value = new Date(retryAfter);
        if (Number.isFinite(value.getTime())) return value;
    }

    return null;
}

function isTransientNetworkError(error) {
    const code = String(error?.code ?? "");
    return (
        [
            "ECONNRESET",
            "ECONNREFUSED",
            "ETIMEDOUT",
            "EAI_AGAIN",
            "ENETUNREACH",
            "ECONNABORTED"
        ].includes(code) ||
        /socket hang up|network error|request timeout/i.test(
            getErrorText(error)
        )
    );
}

function formatDate(date) {
    return (
        new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            dateStyle: "medium",
            timeStyle: "short"
        }).format(date) + " IST"
    );
}

function wait(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Retries provider reads on transient network errors and waits for advertised
 * quota resets instead of repeatedly calling a rate-limited provider.
 * Uploads are intentionally handled by the calling seeder so ambiguous
 * network failures can be reconciled against the next inventory pass.
 *
 * @param {() => Promise<unknown>} operation Provider read operation.
 * @param {{label?:string,maxAttempts?:number,maxWaitMs?:number}} [options]
 * @returns {Promise<unknown>}
 */
export async function withProviderReadRetry(
    operation,
    {
        label = "provider read",
        maxAttempts = 8,
        maxWaitMs = getDefaultMaxWaitMs()
    } = {}
) {
    const startedAt = Date.now();

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
            return await operation();
        } catch (error) {
            const status = getStatus(error);
            const rateLimited = status === 420 || status === 429;
            const transientServer = status >= 500 && status <= 599;
            const transientNetwork = isTransientNetworkError(error);

            if (!rateLimited && !transientServer && !transientNetwork) {
                throw error;
            }

            const advertisedReset = rateLimited ? getRetryAt(error) : null;
            const delayMs = advertisedReset
                ? Math.max(1000, advertisedReset.getTime() - Date.now() + 2000)
                : rateLimited
                  ? 15 * 60 * 1000
                  : Math.min(1000 * 2 ** (attempt - 1), MAX_TRANSIENT_DELAY_MS);

            if (Date.now() - startedAt + delayMs > maxWaitMs) {
                const when = advertisedReset
                    ? ` Retry after ${formatDate(advertisedReset)}. RATE_LIMIT_RESET_AT=${advertisedReset.toISOString()}.`
                    : "";
                throw new Error(
                    `${label} is paused after ${rateLimited ? `HTTP ${status} rate limit` : "provider/network limits"}; the safe wait window was exceeded.${when} Rerun the same seed command to resume from saved records.`,
                    { cause: error }
                );
            }

            if (attempt === maxAttempts) {
                const when = advertisedReset
                    ? ` Retry after ${formatDate(advertisedReset)}. RATE_LIMIT_RESET_AT=${advertisedReset.toISOString()}.`
                    : "";
                throw new Error(
                    `${label} did not recover after ${maxAttempts} attempts${rateLimited ? `; HTTP ${status} rate limit` : ""}.${when} Rerun the same seed command to resume from saved records.`,
                    { cause: error }
                );
            }

            const until = new Date(Date.now() + delayMs);
            console.warn(
                `[provider] ${label} paused after ${rateLimited ? `HTTP ${status} rate limit` : "a transient connection error"}; retrying at ${formatDate(until)}.`
            );
            await wait(delayMs);
        }
    }

    throw new Error(`${label} could not complete.`);
}
