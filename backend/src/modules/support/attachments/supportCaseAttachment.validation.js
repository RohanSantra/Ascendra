/**
 * @file supportCaseAttachment.validation.js
 * @module support/attachments/supportCaseAttachment.validation.js
 * @description Validates raw-upload filename headers; file signatures are checked by the service.
 */
import { z } from "zod";

/** Safe attachment filename used in download response headers. */
export const attachmentNameSchema = z
    .string()
    .min(1)
    .max(150)
    .regex(/^[\w .()-]+$/);
