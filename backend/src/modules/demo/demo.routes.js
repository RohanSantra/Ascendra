/**
 * @file demo.routes.js
 * @module demo/demo.routes.js
 * @description Registers public demo discovery and rate-limited authentication routes.
 */

import { Router } from "express";
import { createRateLimiter } from "../../middleware/index.js";
import validateRequest from "../../middleware/validate.middleware.js";
import { requireTrustedOrigin } from "../auth/auth.middleware.js";
import {
    getDemoConfigurationController,
    getRecommendedDemoAccountsController,
    listDemoAccountsController,
    startDemoLoginController
} from "./demo.controller.js";
import { demoAccountsQuerySchema, demoLoginSchema } from "./demo.validation.js";

const router = Router();
const demoLoginLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 12,
    message: "Too many demo sign-in attempts. Please try again later."
});

router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

router.get("/config", getDemoConfigurationController);
router.get(
    "/accounts",
    validateRequest(demoAccountsQuerySchema, { query: true }),
    listDemoAccountsController
);
router.get("/recommended", getRecommendedDemoAccountsController);
router.post(
    "/login",
    demoLoginLimit,
    requireTrustedOrigin,
    validateRequest(demoLoginSchema, { body: true }),
    startDemoLoginController
);

export default router;
