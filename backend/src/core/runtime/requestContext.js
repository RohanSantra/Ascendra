import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Retains request attribution across asynchronous service and model operations.
 * Authorization continues to rely on the existing authentication and membership middleware.
 */
export const requestContext = new AsyncLocalStorage();

/**
 * Initializes the request context for the current asynchronous execution chain.
 *
 * @param {import("express").Request} req - Express request object.
 * @param {import("express").Response} _res - Express response object.
 * @param {import("express").NextFunction} next - Express middleware continuation.
 * @returns {void}
 */
export const captureRequestContext = (req, _res, next) =>
    requestContext.run(
        {
            actor: null,
            requestId: req.requestId ?? null
        },
        next
    );
