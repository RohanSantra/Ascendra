/**
 * @file recaptcha.middleware.js
 * @module auth/recaptcha.middleware.js
 * @description Verifies single-use Google reCAPTCHA v2 tokens on public auth routes.
 */

import AppError from "../../core/errors/AppError.js";
import { ERROR_CODES, HTTP_STATUS } from "../../core/constants/index.js";
import { asyncHandler } from "../../core/utils/index.js";
import env from "../../config/env.js";

const SITEVERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";

/** Verifies one fresh reCAPTCHA v2 response with Google's server-side API. */
export const verifyRecaptchaV2 = async (token, remoteIp, options = {}) => {
    const secretKey =
        options.secretKey === undefined
            ? env.auth.recaptcha.secretKey
            : options.secretKey;
    const allowedHostnames =
        options.allowedHostnames ?? env.auth.recaptcha.allowedHostnames;
    const nodeEnvironment = options.nodeEnvironment ?? env.nodeEnv;
    const localMode = ["development", "test"].includes(nodeEnvironment);

    if (!secretKey) {
        if (localMode) return;
        throw new AppError(
            "Human verification is not configured.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.CAPTCHA_UNAVAILABLE
        );
    }

    if (
        !localMode &&
        allowedHostnames.length === 0
    ) {
        throw new AppError(
            "Human verification hostnames are not configured.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.CAPTCHA_UNAVAILABLE
        );
    }

    if (typeof token !== "string" || token.length < 1 || token.length > 4096) {
        throw new AppError(
            "Complete the human verification challenge and try again.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.CAPTCHA_FAILED
        );
    }

    let response;
    try {
        response = await fetch(SITEVERIFY_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: new URLSearchParams({
                secret: secretKey,
                response: token,
                ...(remoteIp ? { remoteip: remoteIp } : {})
            }),
            signal: AbortSignal.timeout(5000)
        });
    } catch {
        throw new AppError(
            "Human verification is temporarily unavailable. Please try again.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.CAPTCHA_UNAVAILABLE
        );
    }

    if (!response.ok) {
        throw new AppError(
            "Human verification is temporarily unavailable. Please try again.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.CAPTCHA_UNAVAILABLE
        );
    }

    let result;
    try {
        result = await response.json();
    } catch {
        throw new AppError(
            "Human verification is temporarily unavailable. Please try again.",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            ERROR_CODES.CAPTCHA_UNAVAILABLE
        );
    }

    const hostnameValid =
        allowedHostnames.length === 0 ||
        allowedHostnames.includes(String(result?.hostname ?? "").toLowerCase());

    if (result?.success !== true || !hostnameValid) {
        throw new AppError(
            "Human verification could not be confirmed. Please try again.",
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.CAPTCHA_FAILED
        );
    }
};

/** Requires and server-verifies the v2 response on protected public auth flows. */
export const requireRecaptchaV2 = asyncHandler(async (req, res, next) => {
    await verifyRecaptchaV2(req.body?.captchaToken, req.ip);
    next();
});
