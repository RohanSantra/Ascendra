import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";

import { env } from "./config/index.js";

import {
    errorHandler,
    notFoundHandler,
    requestId,
    createRateLimiter,
    createRequestTimeout
} from "./middleware/index.js";

import apiRoutes from "./routes/index.js";
import { captureRequestContext } from "./core/runtime/requestContext.js";

/**
 * Creates and configures the Express application.
 *
 * This module is responsible only for configuring
 * the HTTP application.
 *
 * It does not:
 * - Start the HTTP server.
 * - Connect to MongoDB.
 * - Handle process-level shutdown.
 *
 * @returns {import("express").Express} Configured Express application.
 */
const createApp = () => {
    const app = express();

    /**
     * Prevents Express from exposing the X-Powered-By response header.
     */
    app.disable("x-powered-by");

    /**
     * Trusts the first reverse proxy hop (e.g. Render) in production so
     * req.ip and rate limiting reflect the real client address.
     */
    if (env.nodeEnv === "production") {
        app.set("trust proxy", 1);
    }

    /**
     * Applies security-related HTTP headers.
     *
     * Content Security Policy is disabled because this application
     * currently serves an API rather than HTML pages.
     */
    app.use(
        helmet({
            contentSecurityPolicy: false
        })
    );

    /**
     * Assigns a request correlation ID before other application middleware.
     *
     * Initializes asynchronous request context so request attribution
     * remains available across downstream service and model operations.
     */
    app.use(requestId);
    app.use(captureRequestContext);

    /**
     * Allows credentialed requests only from the configured frontend origin.
     *
     * Explicitly restricts supported HTTP methods and request headers.
     */
    app.use(
        cors({
            origin(origin, callback) {
                if (!origin) {
                    callback(null, true);
                    return;
                }
                callback(null, env.client.allowedOrigins.includes(origin));
            },
            credentials: true,
            methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            allowedHeaders: [
                "Content-Type",
                "Authorization",
                "X-Request-ID",
                "X-Organization-Id",
                "X-File-Name"
            ]
        })
    );

    /**
     * Compresses HTTP responses to reduce response payload sizes.
     */
    app.use(compression());

    /**
     * Applies a global request rate limit.
     *
     * Limits each client to 300 requests within a 15-minute window.
     */
    const globalRateLimiter = createRateLimiter({
        windowMs: 15 * 60 * 1000,
        max: 300
    });

    app.use(globalRateLimiter);

    /**
     * Applies a global request timeout.
     *
     * Requests exceeding the configured duration are handled
     * by the request-timeout middleware.
     */
    const requestTimeout = createRequestTimeout(30_000);

    app.use(requestTimeout);

    /**
     * Parses JSON request bodies with a deliberately conservative limit.
     *
     * Large binary uploads are handled through the direct storage-upload
     * workflow rather than being transferred through the application API.
     */
    app.use(
        express.json({
            limit: "500kb"
        })
    );

    /**
     * Parses URL-encoded request bodies.
     *
     * extended: false uses the simpler parser because complex nested
     * objects are not required by the generic application foundation.
     */
    app.use(
        express.urlencoded({
            extended: false,
            limit: "500kb"
        })
    );

    /**
     * Parses HTTP cookies.
     *
     * The authentication module reads the HTTP-only refresh-token cookie
     * when rotating or revoking an authentication session.
     */
    app.use(cookieParser());

    /**
     * Registers API routes through the central route composition.
     *
     * All application API endpoints are mounted under the configured
     * API version prefix.
     */
    app.use(`/api/${env.app.apiVersion}`, apiRoutes);

    /**
     * Handles requests that do not match any registered route.
     */
    app.use(notFoundHandler);

    /**
     * Centralises application error handling.
     *
     * This middleware must remain after route registration and
     * the not-found handler to process downstream application errors.
     */
    app.use(errorHandler);

    return app;
};

/**
 * Configured Express application instance.
 *
 * The HTTP server lifecycle and database connection are managed
 * separately by the application entry point.
 */
const app = createApp();

export default app;
