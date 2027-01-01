#!/usr/bin/env node

/**
 * @file seed-all-demo-data.js
 * @description Runs the complete additive demo seed with durable stage checkpoints.
 */

import {
    appendFile,
    mkdir,
    readFile,
    rename,
    unlink,
    writeFile
} from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
    env,
    connectDatabase,
    disconnectDatabase
} from "../src/config/index.js";
import { getBootstrapConfig } from "./bootstrap.js";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(SCRIPT_DIR, "..");
const PROGRESS_DIR = path.join(BACKEND_DIR, ".local-backups", "seed-progress");
const TARGET_DATABASE = "ascendra_dev";
const DATASET_DEFAULT = "ascendra-demo-v1";
const CHECKPOINT_VERSION = 1;
const ESTIMATE_RANGE = "2-6 hours";
const NETWORK_RETRY_DELAYS_MS = [5000, 15000, 30000, 60000, 120000];
const PROFILE_PLANS = {
    manual: {
        organizations: 1,
        trainees: 40,
        trainers: 3,
        requirements: 24,
        courses: 8
    },
    small: {
        organizations: 10,
        trainees: 500,
        trainers: 30,
        requirements: 120,
        courses: 80
    },
    standard: {
        organizations: 20,
        trainees: 1000,
        trainers: 120,
        requirements: 1200,
        courses: 640
    },
    large: {
        organizations: 20,
        trainees: 4000,
        trainers: 240,
        requirements: 1200,
        courses: 640
    }
};

const STAGES = [
    {
        id: "asset-reconcile",
        title: "Canonical demo asset manifest and Cloudinary reconciliation",
        script: "reconcile-demo-assets.js",
        args: ["--concurrency", "2"],
        estimateMinutes: 10
    },
    {
        id: "bootstrap",
        title: "Platform administrator",
        script: "bootstrap.js",
        args: [],
        estimateMinutes: 3
    },
    {
        id: "core",
        title: "Organizations, members, courses, and learning records",
        script: "seed-demo-data.js",
        args: [],
        estimateMinutes: 12
    },
    {
        id: "extended",
        title: "Assessments, notifications, support, and operations",
        script: "seed-extended-demo-data.js",
        args: ["--support-cases-per-org", "40"],
        estimateMinutes: 15
    },
    {
        id: "users",
        title: "Member profiles and professional documents",
        script: "seed-user-documents.js",
        args: ["--max-users", "0", "--upload"],
        estimateMinutes: 45
    },
    {
        id: "private-documents",
        title: "Trainer, organization, and evidence documents",
        script: "seed-demo-documents.js",
        args: ["--max-trainers", "0", "--max-applications", "0", "--upload"],
        estimateMinutes: 20
    },
    {
        id: "course-content",
        title: "Course materials, progress, and curriculum snapshots",
        script: "seed-course-content.js",
        args: [
            "--documents-per-course",
            "1",
            "--videos-per-course",
            "1",
            "--max-courses",
            "0",
            "--upload",
            "--resume"
        ],
        estimateMinutes: 105
    },
    {
        id: "demo-access",
        title: "Safe public demo account designations",
        script: "seed-demo-access.js",
        args: [],
        estimateMinutes: 1
    },
    {
        id: "audit",
        title: "Read-only database and relationship audit",
        script: "audit-demo-dataset.js",
        args: ["--json"],
        estimateMinutes: 10
    },
    {
        id: "manual-guide",
        title: "Generated local manual-testing guide",
        script: "generate-manual-test-guide.js",
        args: [],
        estimateMinutes: 1
    }
];

function parseArgs(argv) {
    const options = {
        apply: false,
        plan: false,
        fresh: false,
        confirmDb: null,
        dataset: DATASET_DEFAULT,
        profile: "standard",
        datasetExplicit: false,
        maxProviderWaitHours: 12
    };

    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--apply") options.apply = true;
        else if (token === "--plan") options.plan = true;
        else if (token === "--fresh") options.fresh = true;
        else if (token === "--resume") options.resume = true;
        else if (token === "--help" || token === "-h") options.help = true;
        else if (token.startsWith("--")) {
            const value = argv[index + 1];
            if (!value || value.startsWith("--")) {
                throw new Error(`Missing value for ${token}.`);
            }
            index += 1;
            if (token === "--confirm-db") options.confirmDb = value;
            else if (token === "--dataset") {
                options.dataset = value;
                options.datasetExplicit = true;
            } else if (token === "--profile") {
                options.profile = value;
            } else if (token === "--max-provider-wait-hours") {
                options.maxProviderWaitHours = Number(value);
            } else {
                throw new Error(`Unknown option: ${token}`);
            }
        } else {
            throw new Error(`Unexpected argument: ${token}`);
        }
    }

    if (!/^[a-z0-9][a-z0-9._-]{2,50}$/i.test(options.dataset)) {
        throw new Error("--dataset must be a 3-51 character seed namespace.");
    }
    if (!Object.hasOwn(PROFILE_PLANS, options.profile)) {
        throw new Error(
            "--profile must be one of: manual, small, standard, large."
        );
    }
    if (!options.datasetExplicit && options.profile !== "standard") {
        options.dataset = `ascendra-${options.profile}-v1`;
    }
    if (
        !Number.isFinite(options.maxProviderWaitHours) ||
        options.maxProviderWaitHours < 0 ||
        options.maxProviderWaitHours > 24
    ) {
        throw new Error("--max-provider-wait-hours must be between 0 and 24.");
    }
    if (options.apply && options.confirmDb !== TARGET_DATABASE) {
        throw new Error(`--apply requires --confirm-db ${TARGET_DATABASE}.`);
    }
    if (options.fresh && !options.apply) {
        throw new Error(
            "--fresh requires --apply; it resets only local seed checkpoints, not database data."
        );
    }

    return options;
}

function datasetSlug(dataset) {
    return dataset
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function getCheckpointPath(dataset) {
    return path.join(PROGRESS_DIR, `${datasetSlug(dataset)}-full-seed.json`);
}

function getCourseCheckpointPath(dataset) {
    return path.join(
        PROGRESS_DIR,
        `${datasetSlug(dataset)}-course-content.json`
    );
}

function getStageLogPath(dataset, stageId) {
    return path.join(PROGRESS_DIR, `${datasetSlug(dataset)}-${stageId}.log`);
}

function formatDuration(milliseconds) {
    if (milliseconds <= 0) return "complete";
    const minutes = Math.max(1, Math.ceil(milliseconds / 60000));
    if (minutes < 60) return `about ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return remainingMinutes
        ? `about ${hours} hr ${remainingMinutes} min`
        : `about ${hours} hr`;
}

function redact(value) {
    let text = String(value ?? "");
    for (const secret of [
        env.database.uri,
        env.cloudinary.apiKey,
        env.cloudinary.apiSecret
    ]) {
        if (secret) text = text.split(secret).join("[redacted]");
    }
    return text.replace(
        /((?:password|api[_-]?secret|access[_-]?token)\s*[:=]\s*)[^\s,;]+/gi,
        "$1[redacted]"
    );
}

async function saveCheckpoint(checkpointPath, checkpoint) {
    await mkdir(path.dirname(checkpointPath), { recursive: true });
    const temporaryPath = `${checkpointPath}.tmp`;
    await writeFile(
        temporaryPath,
        `${JSON.stringify(checkpoint, null, 2)}\n`,
        "utf8"
    );
    await rename(temporaryPath, checkpointPath);
}

async function removeExactCheckpoint(filePath) {
    const root = path.resolve(PROGRESS_DIR) + path.sep;
    const target = path.resolve(filePath);
    if (!target.startsWith(root)) {
        throw new Error(
            "Refusing to remove a checkpoint outside backend/.local-backups/seed-progress."
        );
    }
    try {
        await unlink(target);
    } catch (error) {
        if (error?.code !== "ENOENT") throw error;
    }
}

async function clearRunCheckpoints(dataset) {
    await removeExactCheckpoint(getCheckpointPath(dataset));
    await removeExactCheckpoint(getCourseCheckpointPath(dataset));
}

function createInitialCheckpoint(dataset) {
    return {
        version: CHECKPOINT_VERSION,
        dataset,
        database: TARGET_DATABASE,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        stages: Object.fromEntries(
            STAGES.map((stage) => [
                stage.id,
                {
                    status: "pending",
                    attempts: 0,
                    durationMs: null,
                    startedAt: null,
                    completedAt: null,
                    logPath: path.relative(
                        BACKEND_DIR,
                        getStageLogPath(dataset, stage.id)
                    ),
                    safeError: null
                }
            ])
        )
    };
}

async function loadCheckpoint(checkpointPath, dataset) {
    try {
        const checkpoint = JSON.parse(await readFile(checkpointPath, "utf8"));
        const validStatuses = new Set([
            "pending",
            "running",
            "failed",
            "waiting-for-provider",
            "completed"
        ]);
        const legacyStages = STAGES.filter(
            (stage) =>
                !["asset-reconcile", "manual-guide", "demo-access"].includes(
                    stage.id
                )
        );
        const missingAssetReconcile = !checkpoint.stages?.["asset-reconcile"];
        const missingManualGuide = !checkpoint.stages?.["manual-guide"];
        const missingDemoAccess = !checkpoint.stages?.["demo-access"];
        if (
            checkpoint.version !== CHECKPOINT_VERSION ||
            checkpoint.dataset !== dataset ||
            checkpoint.database !== TARGET_DATABASE ||
            !checkpoint.stages ||
            !legacyStages.every((stage) =>
                validStatuses.has(checkpoint.stages[stage.id]?.status)
            ) ||
            (!missingManualGuide &&
                !validStatuses.has(checkpoint.stages["manual-guide"].status)) ||
            (!missingDemoAccess &&
                !validStatuses.has(checkpoint.stages["demo-access"].status))
        ) {
            throw new Error(
                "Checkpoint does not match this seed namespace, stage layout, or script version. Use --fresh to create a new checkpoint."
            );
        }
        if (missingAssetReconcile) {
            checkpoint.stages["asset-reconcile"] =
                createInitialCheckpoint(dataset).stages["asset-reconcile"];
        }
        if (missingManualGuide) {
            checkpoint.stages["manual-guide"] =
                createInitialCheckpoint(dataset).stages["manual-guide"];
        }
        if (missingDemoAccess) {
            checkpoint.stages["demo-access"] =
                createInitialCheckpoint(dataset).stages["demo-access"];
        }
        return checkpoint;
    } catch (error) {
        if (error?.code === "ENOENT") return createInitialCheckpoint(dataset);
        throw error;
    }
}

function formatSafeError(error) {
    const outputLines = String(error?.output ?? "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    const primaryError = [...outputLines]
        .reverse()
        .find((line) =>
            /(?:Error:|failed:|rate limit|HTTP 4\d\d|quota|ETIMEDOUT|ECONNRESET|MongoServer)/i.test(
                line
            )
        );
    const recentLines = outputLines.slice(-5);
    const usefulLines = [
        ...new Set([primaryError, ...recentLines].filter(Boolean))
    ];
    const detail = usefulLines.length
        ? usefulLines.join(" | ")
        : error instanceof Error
          ? error.message
          : "Unknown stage failure.";
    return redact(detail).slice(0, 1000);
}

function processFailureIsTransient(output) {
    return /(ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|ECONNABORTED|MongoNetwork|MongoServerSelection|MongoServerError.*(?:thrott|temporar|timeout)|server selection timed out|connection pool timed out|socket hang up|request timeout|TooManyRequests|Resource temporarily unavailable|not primary|node is recovering|topology was destroyed|primary stepped down|provider\/network limits|(?:code|codeName)\s*[:=]?\s*(?:50|91|10107|11600|11602|13435|16500|189)\b|retryable write)/i.test(
        output
    );
}

function parseResetDate(output) {
    const machineReset = output.match(
        /RATE_LIMIT_RESET_AT=(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z)/i
    )?.[1];
    if (machineReset) {
        const date = new Date(machineReset);
        if (Number.isFinite(date.getTime())) return date;
    }

    const isoReset = output.match(
        /Retry after (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z)/i
    )?.[1];
    if (isoReset) {
        const date = new Date(isoReset);
        if (Number.isFinite(date.getTime())) return date;
    }

    const utcReset = output.match(
        /Try again on (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) UTC/i
    )?.[1];
    if (utcReset) {
        const date = new Date(`${utcReset.replace(" ", "T")}Z`);
        if (Number.isFinite(date.getTime())) return date;
    }
    return null;
}

function wait(milliseconds, onTick) {
    return new Promise((resolve) => {
        const startedAt = Date.now();
        const tick = () => {
            const remaining = milliseconds - (Date.now() - startedAt);
            if (remaining <= 0) return resolve();
            onTick?.(remaining);
            setTimeout(tick, Math.min(60000, remaining));
        };
        tick();
    });
}

async function runChild(stage, options) {
    const commonArgs = [
        "--dataset",
        options.dataset,
        "--apply",
        "--confirm-db",
        TARGET_DATABASE
    ];
    const args = [...stage.args];
    if (
        stage.id !== "bootstrap" &&
        stage.id !== "audit" &&
        stage.id !== "manual-guide" &&
        stage.id !== "asset-reconcile"
    ) {
        args.push(...commonArgs);
    }
    if (stage.id === "asset-reconcile") {
        args.push("--apply");
    }
    if (stage.id === "core") {
        args.push("--profile", options.profile);
    }
    if (stage.id === "audit") {
        args.push("--dataset", options.dataset);
    }
    if (stage.id === "manual-guide") {
        args.push("--dataset", options.dataset);
    }

    const logPath = getStageLogPath(options.dataset, stage.id);
    await mkdir(path.dirname(logPath), { recursive: true });

    return new Promise((resolve, reject) => {
        const child = spawn(
            process.execPath,
            [path.join(SCRIPT_DIR, stage.script), ...args],
            {
                cwd: BACKEND_DIR,
                env: {
                    ...process.env,
                    // Let this coordinator own the single cumulative wait budget
                    // and checkpoint updates for provider quotas.
                    ASCENDRA_SEED_MAX_PROVIDER_WAIT_HOURS: "0"
                },
                windowsHide: true,
                stdio: ["ignore", "pipe", "pipe"]
            }
        );

        let outputTail = "";
        let auditReport = null;
        let childError = null;
        let logWrites = Promise.resolve();
        let logWriteError = null;

        function writeLine(line, streamName) {
            const safeLine = redact(line);

            if (safeLine.startsWith("AUDIT_JSON=")) {
                try {
                    auditReport = JSON.parse(
                        safeLine.slice("AUDIT_JSON=".length)
                    );
                    const reportPath = path.join(
                        PROGRESS_DIR,
                        `${datasetSlug(options.dataset)}-audit.json`
                    );
                    logWrites = logWrites
                        .then(() =>
                            writeFile(
                                reportPath,
                                `${JSON.stringify(auditReport, null, 2)}\n`,
                                "utf8"
                            )
                        )
                        .catch((error) => {
                            logWriteError = error;
                        });
                    console.log(
                        `[audit] Detailed report saved to ${path.relative(BACKEND_DIR, reportPath)}`
                    );
                } catch {
                    console.warn(
                        "[audit] The detailed JSON line could not be parsed; see the stage log."
                    );
                }
                return;
            }

            outputTail = `${outputTail}\n${safeLine}`.slice(-50000);
            const logEntry = `[${new Date().toISOString()}] ${streamName} ${safeLine}\n`;
            logWrites = logWrites
                .then(() => appendFile(logPath, logEntry, "utf8"))
                .catch((error) => {
                    logWriteError = error;
                });
            if (safeLine) console.log(safeLine);
        }

        function readStream(stream, streamName) {
            let buffer = "";
            stream.on("data", (chunk) => {
                buffer += chunk.toString("utf8");
                const lines = buffer.split(/\r?\n/);
                buffer = lines.pop() ?? "";
                for (const line of lines) {
                    writeLine(line, streamName);
                }
            });
            stream.on("end", () => {
                if (!buffer) return;
                writeLine(buffer, streamName);
            });
        }

        readStream(child.stdout, "stdout");
        readStream(child.stderr, "stderr");
        child.once("error", (error) => {
            childError = error;
        });
        child.once("close", async (code, signal) => {
            await logWrites;
            if (logWriteError) return reject(logWriteError);
            if (childError)
                return reject(
                    Object.assign(childError, { output: outputTail, logPath })
                );

            const successfulAudit =
                stage.id === "audit" && auditReport !== null;
            if (code === 0 && (stage.id !== "audit" || successfulAudit)) {
                return resolve({ auditReport, logPath });
            }

            const completionMarkers = {
                "asset-reconcile":
                    /Reconciled demo assets: .* reused, .* uploaded/i,
                bootstrap:
                    /Ascendra platform bootstrap (?:is already complete|completed)\./i,
                core: /Completed successfully\./i,
                extended: /Extended demo seeding completed\./i,
                users: /All source files are clearly synthetic development fixtures\./i,
                "private-documents": /Private document seeding completed\./i,
                "course-content": /COURSE CONTENT SEEDING COMPLETED/,
                audit: null
            };
            const completedBeforeExit =
                stage.id === "audit"
                    ? successfulAudit
                    : (completionMarkers[stage.id]?.test(outputTail) ?? false);

            if (completedBeforeExit) {
                console.warn(
                    `[${stage.id}] A complete terminal summary was recorded before the child exited ${signal ? `after ${signal}` : `with code ${code}`}; preserving it as completed.`
                );
                return resolve({
                    auditReport,
                    logPath,
                    completedBeforeExit: true
                });
            }

            reject(
                Object.assign(
                    new Error(
                        `${stage.script} exited ${signal ? `after ${signal}` : `with code ${code}`}.`
                    ),
                    { output: outputTail, logPath, auditReport }
                )
            );
        });
    });
}

async function runStage(stage, options, checkpoint, checkpointPath) {
    const state = checkpoint.stages[stage.id];
    const maxNetworkRetries = NETWORK_RETRY_DELAYS_MS.length;
    let attempt = 0;
    let networkRetries = 0;
    let providerWaitStartedAt = null;

    while (true) {
        attempt += 1;
        state.logPath ||= path.relative(
            BACKEND_DIR,
            getStageLogPath(options.dataset, stage.id)
        );
        state.status = "running";
        state.attempts += 1;
        state.startedAt = new Date().toISOString();
        state.safeError = null;
        checkpoint.updatedAt = new Date().toISOString();
        await saveCheckpoint(checkpointPath, checkpoint);

        const startedAt = Date.now();
        console.log(`\n[${stage.id}] ${stage.title} (attempt ${attempt})`);

        try {
            const result = await runChild(stage, options);
            state.status = "completed";
            state.durationMs = Date.now() - startedAt;
            state.completedAt = new Date().toISOString();
            state.safeError = null;
            checkpoint.updatedAt = new Date().toISOString();
            await saveCheckpoint(checkpointPath, checkpoint);
            return result;
        } catch (error) {
            state.durationMs = Date.now() - startedAt;
            const output = String(error?.output ?? error?.message ?? "");
            const rateLimited =
                /HTTP (?:420|429)|rate limit exceeded|rate limit reached|too many requests/i.test(
                    output
                );
            const transient = processFailureIsTransient(output);

            if (rateLimited) {
                providerWaitStartedAt ??= Date.now();
                const resetAt = parseResetDate(output);
                const delayMs = resetAt
                    ? Math.max(1000, resetAt.getTime() - Date.now() + 2000)
                    : 15 * 60 * 1000;
                const maxWaitMs = options.maxProviderWaitHours * 60 * 60 * 1000;
                if (
                    delayMs > maxWaitMs ||
                    Date.now() - providerWaitStartedAt + delayMs > maxWaitMs
                ) {
                    state.status = "waiting-for-provider";
                    state.safeError = `Provider rate limit; resume after ${resetAt?.toISOString() ?? "the provider quota resets"}. Stage log: ${state.logPath}.`;
                    checkpoint.updatedAt = new Date().toISOString();
                    await saveCheckpoint(checkpointPath, checkpoint);
                    throw new Error(
                        `${state.safeError} Checkpoint saved; rerun npm run seed:demo:resume after that time.`,
                        { cause: error }
                    );
                }

                console.warn(
                    `[${stage.id}] Provider quota reached. Pausing ${formatDuration(delayMs)}${resetAt ? ` until ${resetAt.toISOString()}` : " before retrying"}; the stage checkpoint is preserved.`
                );
                await wait(delayMs, (remaining) => {
                    if (remaining > 60000) {
                        console.log(
                            `[${stage.id}] Provider retry in ${formatDuration(remaining)}.`
                        );
                    }
                });
                continue;
            }

            if (transient && networkRetries < maxNetworkRetries) {
                const delayMs = NETWORK_RETRY_DELAYS_MS[networkRetries];
                networkRetries += 1;
                state.safeError = formatSafeError(error);
                checkpoint.updatedAt = new Date().toISOString();
                await saveCheckpoint(checkpointPath, checkpoint);
                console.warn(
                    `[${stage.id}] Temporary database/network interruption. Retrying this idempotent stage in ${formatDuration(delayMs)}.`
                );
                await wait(delayMs);
                continue;
            }

            state.status = "failed";
            state.safeError = `${formatSafeError(error)} Stage log: ${state.logPath}.`;
            checkpoint.updatedAt = new Date().toISOString();
            await saveCheckpoint(checkpointPath, checkpoint);
            throw new Error(
                `${stage.title} stopped: ${state.safeError} Checkpoint saved; rerun npm run seed:demo:resume.`,
                { cause: error }
            );
        }
    }
}

function printPlan(checkpoint, checkpointPath, options) {
    const completed = new Set(
        STAGES.filter(
            (stage) => checkpoint?.stages?.[stage.id]?.status === "completed"
        ).map((stage) => stage.id)
    );
    const pending = STAGES.filter((stage) => !completed.has(stage.id));
    const estimatedMinutes = pending.reduce(
        (total, stage) => total + stage.estimateMinutes,
        0
    );

    console.log("\nASCENDRA COMPLETE DEMO SEED PLAN");
    console.log("--------------------------------");
    console.log(`Dataset: ${checkpoint?.dataset ?? DATASET_DEFAULT}`);
    console.log(`Profile: ${options.profile}`);
    console.log(`Database target: ${TARGET_DATABASE} (development only)`);
    const profilePlan = PROFILE_PLANS[options.profile];
    console.log(
        `Scope: ${profilePlan.organizations} organizations; ${profilePlan.trainees} trainees; ${profilePlan.trainers} trainers; ${profilePlan.requirements} requirements; ${profilePlan.courses} courses.`
    );
    console.log(
        "Course content: one source document and one video per non-cancelled course."
    );
    console.log("Stages:");
    for (const stage of STAGES) {
        const saved = checkpoint?.stages?.[stage.id];
        const status =
            saved?.status === "completed"
                ? "complete; will skip"
                : saved?.status === "waiting-for-provider"
                  ? "provider wait; resume here"
                  : saved?.status === "failed"
                    ? `failed (${saved.attempts} attempts); resume here`
                    : saved?.status === "running"
                      ? "interrupted; resume here"
                      : "pending";
        console.log(`  ${status.padEnd(20)} ${stage.title}`);
        if (saved?.safeError && saved.status !== "completed") {
            console.log(`    Last issue: ${saved.safeError}`);
        }
    }
    console.log(
        `Estimated remaining time: ${formatDuration(estimatedMinutes * 60000)}; first full run planning range ${ESTIMATE_RANGE}.`
    );
    console.log(
        "Provider quota waits are additional; rate limits are paused until their reset time."
    );
    console.log(`Checkpoint: ${path.relative(BACKEND_DIR, checkpointPath)}`);
    console.log("Mode: PLAN ONLY; no database or Cloudinary changes.");
}

async function preflightDatabase() {
    if (env.nodeEnv !== "development") {
        throw new Error("Refusing demo seeding unless NODE_ENV=development.");
    }
    if (
        !env.cloudinary.cloudName ||
        !env.cloudinary.apiKey ||
        !env.cloudinary.apiSecret
    ) {
        throw new Error(
            "Configure Cloudinary credentials in backend/.env before running the full asset seed."
        );
    }
    getBootstrapConfig();
    await connectDatabase();
    try {
        const databaseName = (await import("mongoose")).default.connection.name;
        if (databaseName !== TARGET_DATABASE) {
            throw new Error(
                `Configured database is '${databaseName}', expected '${TARGET_DATABASE}'.`
            );
        }
    } finally {
        await disconnectDatabase();
    }
}

export async function seedAllDemoData(argv = process.argv.slice(2)) {
    const options = parseArgs(argv);
    const checkpointPath = getCheckpointPath(options.dataset);

    if (options.help) {
        console.log(
            "\nFull additive demo seed\n" +
                "  npm run seed:demo:plan\n" +
                "  npm run seed:demo:all -- --apply --confirm-db ascendra_dev\n" +
                "  npm run seed:demo:resume -- --apply --confirm-db ascendra_dev\n\n" +
                "  --profile NAME               manual, small, standard, or large\n" +
                "  --max-provider-wait-hours N  Pause up to N hours for an advertised quota reset (0-24, default 12)\n" +
                "  --fresh                      Reset local progress markers only; use after clearing target data."
        );
        return;
    }

    await mkdir(PROGRESS_DIR, { recursive: true });
    if (options.fresh) await clearRunCheckpoints(options.dataset);
    let checkpoint = options.fresh
        ? createInitialCheckpoint(options.dataset)
        : await loadCheckpoint(checkpointPath, options.dataset);

    if (!options.apply || options.plan) {
        printPlan(checkpoint, checkpointPath, options);
        return checkpoint;
    }

    await preflightDatabase();
    await saveCheckpoint(checkpointPath, checkpoint);

    const remainingEstimateMs = STAGES.filter(
        (stage) => checkpoint.stages[stage.id].status !== "completed"
    ).reduce((total, stage) => total + stage.estimateMinutes * 60000, 0);

    console.log(
        `\nStarting full seed. Estimated remaining time: ${formatDuration(remainingEstimateMs)} (first full run planning range ${ESTIMATE_RANGE}).`
    );
    console.log(
        `Provider rate-limit wait window: up to ${options.maxProviderWaitHours} hours per pause.`
    );
    console.log(
        "The process is sequential and checkpointed; rerunning resumes at the first incomplete stage."
    );

    try {
        for (const stage of STAGES) {
            if (checkpoint.stages[stage.id].status === "completed") {
                console.log(`\n[${stage.id}] already complete; skipping.`);
                continue;
            }

            await runStage(stage, options, checkpoint, checkpointPath);
            const remainingMs = STAGES.filter(
                (candidate) =>
                    checkpoint.stages[candidate.id].status !== "completed"
            ).reduce(
                (total, candidate) => total + candidate.estimateMinutes * 60000,
                0
            );
            console.log(
                `Stage complete. Estimated remaining time: ${formatDuration(remainingMs)}.`
            );
        }

        checkpoint.completedAt = new Date().toISOString();
        checkpoint.updatedAt = checkpoint.completedAt;
        await saveCheckpoint(checkpointPath, checkpoint);
        console.log("\nFull demo seed and read-only audit completed.");
        console.log(
            `Progress checkpoint: ${path.relative(BACKEND_DIR, checkpointPath)}`
        );
        return checkpoint;
    } catch (error) {
        console.error(`\nFull seed paused safely: ${formatSafeError(error)}`);
        console.error(
            "Completed stages and per-course work are preserved. Resume with npm run seed:demo:resume -- --apply --confirm-db ascendra_dev."
        );
        process.exitCode = 1;
        return checkpoint;
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    seedAllDemoData().catch((error) => {
        console.error(
            `\nFull demo seed could not start: ${formatSafeError(error)}`
        );
        process.exitCode = 1;
    });
}
