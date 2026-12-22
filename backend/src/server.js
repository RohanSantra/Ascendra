import app from "./app.js";

import { processNotificationOutbox } from "./modules/notifications/delivery/notificationDelivery.service.js";

import { queueCalendarReminders } from "./modules/calendar/calendarEvent.service.js";

import { queueDeadlineReminders } from "./modules/calendar/reminders/deadlineReminder.service.js";

import { processNotificationFanout } from "./modules/notifications/fanout/notificationFanout.service.js";

import { env, connectDatabase, disconnectDatabase } from "./config/index.js";

import {
    markShuttingDown,
    isApplicationShuttingDown
} from "./core/runtime/index.js";

import { logger } from "./core/utils/logger.js";

/**
 * HTTP server instance.
 *
 * Kept outside the startup function so the graceful shutdown
 * handler can access and close the active server.
 *
 * @type {import("node:http").Server | null}
 */
let server = null;

/**
 * Background notification worker interval.
 *
 * Retained at module scope so it can be stopped during
 * graceful application shutdown.
 *
 * @type {NodeJS.Timeout | null}
 */
let notificationTimer = null;

/**
 * Maximum amount of time allowed for graceful shutdown.
 *
 * If the server or database cannot shut down within this
 * duration, the process is terminated.
 *
 * @type {number}
 */
const SHUTDOWN_TIMEOUT = 10_000;

/**
 * Starts the application.
 *
 * Establishes the database connection before starting the HTTP server
 * and schedules background notification processing.
 *
 * The notification worker processes calendar reminders, deadline
 * reminders, notification fanout, and queued email deliveries.
 *
 * @returns {Promise<void>}
 */
const startServer = async () => {
    try {
        await connectDatabase();

        /**
         * Prevents overlapping notification worker executions.
         *
         * The flag remains active until the current worker cycle
         * completes, ensuring that a slow cycle is not started again
         * by the next interval tick.
         *
         * @type {boolean}
         */
        let delivering = false;

        /**
         * Schedules periodic notification processing.
         *
         * Each operation is awaited sequentially so that the worker
         * completes one processing stage before starting the next.
         */
        notificationTimer = setInterval(async () => {
            if (delivering) {
                return;
            }

            delivering = true;

            try {
                await queueCalendarReminders();
                await queueDeadlineReminders();
                await processNotificationFanout();
                await processNotificationOutbox();
            } catch (error) {
                logger.error("Notification worker failed", {
                    errorName: error.name,
                    errorMessage: error.message,
                    stack: error.stack
                });
            } finally {
                delivering = false;
            }
        }, 15_000);

        /**
         * Allows the process to exit naturally when this interval
         * is the only remaining active event-loop resource.
         */
        notificationTimer.unref();

        /**
         * Starts the HTTP server after the database connection
         * and background worker have been initialized.
         */
        server = app.listen(env.app.port, () => {
            logger.info("HTTP server started", {
                appName: env.app.name,
                port: env.app.port,
                environment: env.app.nodeEnv
            });
        });

        /**
         * Handles HTTP server errors that occur after the server
         * instance has been created.
         *
         * Initiates graceful shutdown because the application
         * cannot safely continue serving requests.
         */
        server.on("error", (error) => {
            logger.error("HTTP server error", {
                errorName: error.name,
                errorMessage: error.message,
                stack: error.stack
            });

            void gracefulShutdown("HTTP_SERVER_ERROR", 1);
        });
    } catch (error) {
        logger.error("Application startup failed", {
            errorName: error.name,
            errorMessage: error.message,
            stack: error.stack
        });

        process.exit(1);
    }
};

/**
 * Gracefully shuts down the application.
 *
 * Prevents new shutdown sequences from running concurrently,
 * stops background notification scheduling, closes the HTTP server,
 * and disconnects the database.
 *
 * A timeout ensures that the process cannot remain indefinitely
 * in an incomplete shutdown state.
 *
 * @param {string} signal - Shutdown signal or failure source.
 * @param {number} [exitCode=0] - Process exit code.
 * @returns {Promise<void>}
 */
const gracefulShutdown = async (signal, exitCode = 0) => {
    if (isApplicationShuttingDown()) {
        return;
    }

    markShuttingDown();

    if (notificationTimer) {
        clearInterval(notificationTimer);
    }

    logger.info("Graceful shutdown initiated", {
        signal,
        exitCode
    });

    /**
     * Forces process termination if graceful shutdown exceeds
     * the configured maximum duration.
     */
    const shutdownTimer = setTimeout(() => {
        logger.error("Graceful shutdown timed out", {
            timeoutMs: SHUTDOWN_TIMEOUT
        });

        process.exit(1);
    }, SHUTDOWN_TIMEOUT);

    try {
        /**
         * Stops accepting new HTTP connections and waits for
         * existing connections to close.
         */
        if (server?.listening) {
            await new Promise((resolve, reject) => {
                server.close((error) => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve();
                });
            });

            logger.info("HTTP server closed successfully");
        }

        /**
         * Disconnects the database after HTTP request processing
         * has completed.
         */
        await disconnectDatabase();

        clearTimeout(shutdownTimer);

        logger.info("Application shutdown completed", {
            signal,
            exitCode
        });

        process.exit(exitCode);
    } catch (error) {
        clearTimeout(shutdownTimer);

        logger.error("Graceful shutdown failed", {
            signal,
            errorName: error.name,
            errorMessage: error.message,
            stack: error.stack
        });

        process.exit(1);
    }
};

/**
 * Handles operating-system interrupt signals.
 *
 * SIGINT is commonly generated when the process receives
 * an interactive termination request.
 */
process.on("SIGINT", () => {
    void gracefulShutdown("SIGINT");
});

/**
 * Handles operating-system termination signals.
 *
 * SIGTERM is commonly used by process managers and deployment
 * platforms when stopping an application instance.
 */
process.on("SIGTERM", () => {
    void gracefulShutdown("SIGTERM");
});

/**
 * Handles unhandled promise rejections.
 *
 * Logs the rejection details and initiates shutdown because
 * the application may be in an inconsistent state.
 */
process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled promise rejection", {
        reason: reason instanceof Error ? reason.message : String(reason),
        stack: reason instanceof Error ? reason.stack : undefined
    });

    void gracefulShutdown("UNHANDLED_REJECTION", 1);
});

/**
 * Handles uncaught exceptions.
 *
 * Logs the exception and initiates process shutdown rather
 * than continuing execution in an unknown application state.
 */
process.on("uncaughtException", (error) => {
    logger.error("Uncaught exception", {
        errorName: error.name,
        errorMessage: error.message,
        stack: error.stack
    });

    void gracefulShutdown("UNCAUGHT_EXCEPTION", 1);
});

/**
 * Starts the application entry point.
 *
 * The HTTP server lifecycle and database connection are managed
 * through startServer() and gracefulShutdown().
 */
void startServer();
