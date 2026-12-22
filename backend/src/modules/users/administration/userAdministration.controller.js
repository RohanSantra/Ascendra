/**
 * @file userAdministration.controller.js
 * @description Handles HTTP requests for platform user administration.
 *
 * Responsibilities:
 * - Read validated request data.
 * - Invoke user administration application services.
 * - Format successful HTTP responses.
 *
 * Authorization, business rules, transactions, and persistence remain
 * in the middleware and service layers respectively.
 *
 * @module users/administration/userAdministration.controller.js
 */

import {
    listPlatformUsers,
    administerUser
} from "./userAdministration.service.js";

import ApiResponse from "../../../core/responses/ApiResponse.js";

/**
 * @name getPlatformUsers
 * @description Retrieves a paginated list of platform users.
 *
 * @route GET /
 * @access Platform administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<*>} Standardized API response.
 */
export const getPlatformUsers = async (req, res) => {
    const result = await listPlatformUsers(req.validated.query);

    return ApiResponse.ok(
        res,
        "Platform users retrieved.",
        result.items,
        result.pagination
    );
};

/**
 * @name updatePlatformUser
 * @description Updates a platform user's account access and privileges.
 *
 * @route PATCH /:id
 * @access Platform administrator
 *
 * @param {import("express").Request} req - Express request.
 * @param {import("express").Response} res - Express response.
 * @returns {Promise<*>} Standardized API response.
 */
export const updatePlatformUser = async (req, res) => {
    const updatedUser = await administerUser(
        req.user,
        req.validated.params.id,
        req.validated.body
    );

    return ApiResponse.ok(res, "User access updated.", updatedUser);
};
