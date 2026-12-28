/**
 * @file demo.controller.js
 * @module demo/demo.controller.js
 * @description Handles the public demo discovery and one-click login endpoints.
 */

import ApiResponse from "../../core/responses/ApiResponse.js";
import { asyncHandler } from "../../core/utils/index.js";
import {
    getRefreshCookieName,
    getRefreshCookieOptions
} from "../auth/auth.utils.js";
import {
    getPublicDemoConfiguration,
    getRecommendedDemoAccounts,
    listDemoAccounts,
    startDemoLogin
} from "./demo.service.js";

const setRefreshCookie = (res, token) =>
    res.cookie(getRefreshCookieName(), token, getRefreshCookieOptions(token));

/** Returns sanitized public demo settings. */
export const getDemoConfigurationController = asyncHandler(async (_req, res) =>
    ApiResponse.ok(
        res,
        "Demo access configuration retrieved.",
        await getPublicDemoConfiguration()
    )
);

/** Returns the requested page of sanitized demo account details. */
export const listDemoAccountsController = asyncHandler(async (req, res) => {
    const accounts = await listDemoAccounts(req.validated.query);
    return ApiResponse.ok(res, "Demo accounts retrieved.", accounts);
});

/** Returns one weighted recommendation for every enabled demo role. */
export const getRecommendedDemoAccountsController = asyncHandler(
    async (_req, res) =>
        ApiResponse.ok(
            res,
            "Recommended demo accounts retrieved.",
            await getRecommendedDemoAccounts()
        )
);

/** Starts a refresh-cookie session for a validated demo account. */
export const startDemoLoginController = asyncHandler(async (req, res) => {
    const session = await startDemoLogin(
        req.validated.body.accountId,
        req.cookies?.[getRefreshCookieName()],
        { userAgent: req.get("user-agent"), ipAddress: req.ip }
    );
    setRefreshCookie(res, session.refreshToken);
    return ApiResponse.ok(res, "Demo workspace opened.", {
        user: session.user,
        accessToken: session.accessToken
    });
});
