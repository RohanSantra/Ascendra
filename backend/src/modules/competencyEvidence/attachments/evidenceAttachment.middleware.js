/**
 * @file evidenceAttachment.middleware.js
 * @module competencyEvidence/attachments/evidenceAttachment.middleware.js
 * @description Limits uploads, checks editability and parses a single in-memory evidence file.
 */
import multer from "multer";
import rateLimit from "express-rate-limit";
import AppError from "../../../core/errors/AppError.js";
import asyncHandler from "../../../core/utils/asyncHandler.js";
import { MAX_EVIDENCE_FILE_SIZE } from "./evidenceAttachment.storage.js";
import { requireEditableEvidence } from "./evidenceAttachment.service.js";

/*
 * Configure Multer for server-mediated uploads.
 *
 * Files are temporarily held in memory because the storage service
 * performs the actual upload.
 *
 * Request restrictions:
 * - One file.
 * - Maximum configured evidence file size.
 * - No additional text fields.
 * - One multipart request part.
 */
const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_EVIDENCE_FILE_SIZE,
        files: 1,
        fields: 0,
        parts: 1
    }
}).single("file");

/**
 * Limit upload initiation and server-mediated upload attempts per user.
 *
 * Direct-upload confirmation is not included in this limiter, preserving
 * the original route behavior.
 */
export const uploadLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 30,
    keyGenerator: (req) => req.user.userId,
    standardHeaders: "draft-8",
    legacyHeaders: false
});

/**
 * Execute Multer and translate upload errors into application errors.
 *
 * @param {Object} req - Express request object.
 * @param {Object} res - Express response object.
 * @param {Function} next - Express next middleware function.
 * @returns {void}
 */
export const receiveFile = (req, res, next) => {
    upload(req, res, (error) => {
        if (error) {
            return next(
                new AppError(
                    "Upload one PDF, PNG or JPEG file up to 10 MB.",
                    error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
                    "INVALID_EVIDENCE_FILE"
                )
            );
        }

        next();
    });
};

/**
 * Authorizes evidence edits before Multer buffers multipart bytes.
 * @param {import("express").Request} req Validated evidence identifier and identity.
 * @param {import("express").Response} res Express response.
 * @param {Function} next Continues to the upload parser.
 * @returns {Promise<void>} Continues only when evidence is editable.
 */
export const ensureEditableEvidence = asyncHandler(async (req, res, next) => {
    await requireEditableEvidence(
        {
            orgId: req.user.orgId,
            userId: req.user.userId,
            role: req.user.role
        },
        req.validated.params.id
    );
    next();
});
