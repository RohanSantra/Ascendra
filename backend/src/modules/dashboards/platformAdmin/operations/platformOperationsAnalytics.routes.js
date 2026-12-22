/**
 * @file platformOperationsAnalytics.routes.js
 * @module dashboards/platformAdmin/operations/platformOperationsAnalytics.routes.js
 * @description Protects aggregate operations analytics with platform administrator authorization.
 */
import { Router } from "express";
import { authenticate } from "../../../auth/auth.middleware.js";
import { authorizePlatformAdmin } from "../../../auth/authorization.middleware.js";
import asyncHandler from "../../../../core/utils/asyncHandler.js";
import { getPlatformOperationsAnalytics } from "./platformOperationsAnalytics.controller.js";
const router = Router();
/** @route GET /platform-admin/operations/analytics @access Platform administrator */
router.get(
    "/platform-admin/operations/analytics",
    authenticate,
    authorizePlatformAdmin,
    asyncHandler(getPlatformOperationsAnalytics)
);
export default router;
