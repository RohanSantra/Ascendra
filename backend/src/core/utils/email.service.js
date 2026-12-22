import nodemailer from "nodemailer";

import { env } from "../../config/index.js";

/**
 * Email Service
 *
 * Centralised email delivery utility for the application.
 *
 * Responsibilities:
 * - Configure the SMTP transport.
 * - Send transactional emails.
 * - Send organisation invitation emails.
 * - Send password-reset emails.
 * - Validate email links before including them in messages.
 * - Escape user-controlled values before rendering HTML.
 *
 * SMTP credentials are read from the central environment
 * configuration and must never be hardcoded here.
 */

/**
 * Creates the Nodemailer SMTP transport.
 *
 * The transport is created lazily when an email is sent,
 * rather than during application startup.
 *
 * Optional connection timeouts are applied to bounded operations
 * to prevent transactional email delivery from waiting indefinitely.
 *
 * SMTP authentication is optional because some providers support
 * IP-based authentication.
 *
 * @param {Object} [options={}] - Transport configuration options.
 * @param {boolean} [options.bounded=false] - Whether to apply connection timeouts.
 * @returns {import("nodemailer").Transporter} Configured SMTP transporter.
 * @throws {Error} If the email service is not configured correctly.
 */
const createEmailTransport = ({ bounded = false } = {}) => {
    const emailConfig = env.email;

    if (!emailConfig?.host || !emailConfig?.port || !emailConfig?.from) {
        throw new Error("Email service is not configured correctly.");
    }

    const transportOptions = {
        host: emailConfig.host,
        port: emailConfig.port,
        secure: emailConfig.secure,
        ...(bounded && {
            connectionTimeout: 15000,
            greetingTimeout: 15000,
            socketTimeout: 20000
        })
    };

    if (emailConfig.user && emailConfig.password) {
        transportOptions.auth = {
            user: emailConfig.user,
            pass: emailConfig.password
        };
    }

    return nodemailer.createTransport(transportOptions);
};

/**
 * Escapes HTML special characters.
 *
 * Prevents user-controlled values from being interpreted
 * as HTML markup inside email templates.
 *
 * @param {string} value - Input value.
 * @returns {string} Escaped HTML string.
 */
const escapeHtml = (value) => {
    return String(value).replace(/[&<>"']/g, (character) => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
};

/**
 * Formats an invitation expiry date for email display.
 *
 * Uses the Indian date and time format to maintain consistent
 * expiry information across transactional emails.
 *
 * @param {Date|string} expiresAt - Invitation expiry date.
 * @returns {string} Formatted date and time.
 * @throws {Error} If the supplied expiry date is invalid.
 */
const formatExpiryDate = (expiresAt) => {
    const date = new Date(expiresAt);

    if (Number.isNaN(date.getTime())) {
        throw new Error("Invalid invitation expiry date.");
    }

    return new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata"
    }).format(date);
};

/**
 * Sends a transactional email containing an application link.
 *
 * The destination is restricted to approved application paths
 * to prevent arbitrary external URLs from being included in
 * transactional email messages.
 *
 * The configured frontend origin is used as the URL base.
 *
 * @param {Object} options - Transactional email information.
 * @param {string} options.to - Recipient email address.
 * @param {string} options.title - Email subject and heading.
 * @param {string} options.message - Transactional email message.
 * @param {string} options.path - Relative application destination path.
 * @param {string} options.messageId - Unique email message identifier.
 * @returns {Promise<Object>} Nodemailer delivery information.
 * @throws {Error} If the destination URL is invalid or delivery fails.
 */
export const sendTransactionalEmail = async ({
    to,
    title,
    message,
    path,
    messageId
}) => {
    const origin = process.env.FRONTEND_URL || process.env.CLIENT_URL;

    const base = new URL(origin);

    if (
        !["http:", "https:"].includes(base.protocol) ||
        !/^\/(?:workspace|learn)(?:\/|$)/.test(path) ||
        path.includes("\\") ||
        path.includes("//")
    ) {
        throw new Error("Transactional email URL is invalid.");
    }

    const url = new URL(path, base.origin).toString();

    const transport = createEmailTransport({ bounded: true });

    const result = await transport.sendMail({
        from: env.email.from,
        to,
        subject: title,
        messageId: `<${messageId}>`,
        text: `${title}\n\n${message}\n\n${url}`,
        html: `
            <!doctype html>
            <html lang="en">
                <body>
                    <h1>Ascendra</h1>
                    <h2>${escapeHtml(title)}</h2>
                    <p>${escapeHtml(message)}</p>
                    <p>
                        <a href="${escapeHtml(url)}">Open Ascendra</a>
                    </p>
                </body>
            </html>
        `
    });

    if (!result.accepted?.length) {
        throw new Error("Email was not accepted by the provider.");
    }

    return result;
};

/**
 * Sends an organisation invitation email.
 *
 * The invitation URL contains the raw invitation token.
 * The token must never be logged or persisted by this email service.
 *
 * Only supported organisation membership roles are accepted.
 * User-controlled template values are escaped before HTML rendering.
 *
 * @param {Object} options - Invitation email information.
 * @param {string} options.to - Recipient email address.
 * @param {string} options.organizationName - Organisation name.
 * @param {string} options.role - Invited membership role.
 * @param {string} options.invitationUrl - Invitation acceptance URL.
 * @param {Date|string} options.expiresAt - Invitation expiry.
 * @returns {Promise<Object>} Nodemailer delivery information.
 * @throws {Error} If the invitation information or URL is invalid.
 */
export const sendOrganizationInvitationEmail = async ({
    to,
    organizationName,
    role,
    invitationUrl,
    expiresAt
}) => {
    if (!to || !organizationName || !role || !invitationUrl || !expiresAt) {
        throw new Error(
            "Required organisation invitation email information is missing."
        );
    }

    const normalizedRole = String(role).toLowerCase();

    if (!["trainer", "trainee"].includes(normalizedRole)) {
        throw new Error("Invalid organisation invitation role.");
    }

    let parsedInvitationUrl;

    try {
        parsedInvitationUrl = new URL(invitationUrl);
    } catch {
        throw new Error("Invalid organisation invitation URL.");
    }

    if (!["http:", "https:"].includes(parsedInvitationUrl.protocol)) {
        throw new Error("Invitation URL must use HTTP or HTTPS.");
    }

    const safeOrganizationName = escapeHtml(organizationName);
    const safeRole = escapeHtml(normalizedRole);
    const safeInvitationUrl = escapeHtml(invitationUrl);

    const formattedExpiry = formatExpiryDate(expiresAt);

    const transport = createEmailTransport();

    const subject = `You're invited to join ${organizationName} on Ascendra`;

    const text = [
        `You have been invited to join ${organizationName} on Ascendra.`,
        "",
        `Invited role: ${normalizedRole}`,
        "",
        "Accept your invitation using the link below:",
        invitationUrl,
        "",
        `This invitation expires on ${formattedExpiry}.`,
        "",
        "If you were not expecting this invitation, you can ignore this email."
    ].join("\n");

    const html = `
        <!DOCTYPE html>
        <html lang="en">
            <head>
                <meta charset="UTF-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                <title>Organisation Invitation</title>
            </head>
            <body style="
                margin: 0;
                padding: 24px;
                background-color: #f4f6f8;
                font-family: Arial, Helvetica, sans-serif;
                color: #1f2937;
            ">
                <div style="
                    max-width: 560px;
                    margin: 0 auto;
                    padding: 32px;
                    background-color: #ffffff;
                    border-radius: 10px;
                ">
                    <h2 style="
                        margin-top: 0;
                        color: #111827;
                    ">
                        You're invited to Ascendra
                    </h2>

                    <p>
                        You have been invited to join
                        <strong>${safeOrganizationName}</strong>
                        on Ascendra.
                    </p>

                    <p>
                        Your invited role is:
                        <strong>${safeRole}</strong>
                    </p>

                    <p>
                        Accept your invitation using the button below.
                    </p>

                    <p style="margin: 28px 0;">
                        <a
                            href="${safeInvitationUrl}"
                            style="
                                display: inline-block;
                                padding: 12px 24px;
                                background-color: #2563eb;
                                color: #ffffff;
                                text-decoration: none;
                                border-radius: 6px;
                                font-weight: bold;
                            "
                        >
                            Accept Invitation
                        </a>
                    </p>

                    <p style="
                        font-size: 14px;
                        color: #4b5563;
                    ">
                        This invitation expires on
                        <strong>${escapeHtml(formattedExpiry)}</strong>.
                    </p>

                    <p style="
                        font-size: 13px;
                        color: #6b7280;
                    ">
                        If you were not expecting this invitation,
                        you can safely ignore this email.
                    </p>

                    <hr style="
                        margin: 28px 0;
                        border: none;
                        border-top: 1px solid #e5e7eb;
                    " />

                    <p style="
                        margin-bottom: 0;
                        font-size: 12px;
                        color: #9ca3af;
                    ">
                        This is an automated email from Ascendra.
                        Please do not reply to this message.
                    </p>
                </div>
            </body>
        </html>
    `;

    return transport.sendMail({
        from: env.email.from,
        to,
        subject,
        text,
        html
    });
};

/**
 * Sends a password-reset link to a registered user.
 *
 * The reset URL contains a sensitive, time-limited credential.
 * It must only be delivered to the intended recipient and must
 * never be logged by this email service.
 *
 * User-controlled template values are escaped before HTML rendering.
 *
 * @param {Object} options - Password-reset email information.
 * @param {string} options.to - Recipient email address.
 * @param {string} options.firstName - Recipient's first name.
 * @param {string} options.resetUrl - Password-reset URL.
 * @param {Date|string} options.expiresAt - Reset-link expiry.
 * @returns {Promise<Object>} Nodemailer delivery information.
 * @throws {Error} If the reset information or URL is invalid.
 */
export const sendPasswordResetEmail = async ({
    to,
    firstName,
    resetUrl,
    expiresAt,
    purpose = "reset"
}) => {
    if (!to || !firstName || !resetUrl || !expiresAt) {
        throw new Error(
            "Required password-reset email information is missing."
        );
    }

    let parsedResetUrl;

    try {
        parsedResetUrl = new URL(resetUrl);
    } catch {
        throw new Error("Invalid password-reset URL.");
    }

    if (!["http:", "https:"].includes(parsedResetUrl.protocol)) {
        throw new Error("Password-reset URL must use HTTP or HTTPS.");
    }

    const formattedExpiry = formatExpiryDate(expiresAt);
    const safeFirstName = escapeHtml(firstName);
    const safeResetUrl = escapeHtml(resetUrl);
    const heading = purpose === "setup" ? "Set your Ascendra password" : "Reset your Ascendra password";
    const explanation = purpose === "setup"
        ? "You requested a password for email sign-in while signed in to Ascendra."
        : "We received a request to reset your Ascendra password.";

    const transport = createEmailTransport({ bounded: true });

    const text = [
        `Hello ${firstName},`,
        "",
        explanation,
        "Use the link below to choose a new password:",
        resetUrl,
        "",
        `This link expires on ${formattedExpiry}.`,
        "",
        "If you did not request this change, you can ignore this email."
    ].join("\n");

    const html = `
        <!DOCTYPE html>
        <html lang="en">
            <head>
                <meta charset="UTF-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                <title>${heading}</title>
            </head>
            <body style="
                margin: 0;
                padding: 24px;
                background-color: #f4f6f8;
                font-family: Arial, Helvetica, sans-serif;
                color: #1f2937;
            ">
                <div style="
                    max-width: 560px;
                    margin: 0 auto;
                    padding: 32px;
                    background-color: #ffffff;
                    border-radius: 10px;
                ">
                    <h2 style="margin-top: 0; color: #111827;">
                        ${heading}
                    </h2>

                    <p>Hello ${safeFirstName},</p>

                    <p>
                        ${explanation}
                        Use the button below to choose a new password.
                    </p>

                    <p style="margin: 28px 0;">
                        <a href="${safeResetUrl}" style="
                            display: inline-block;
                            padding: 12px 24px;
                            background-color: #2563eb;
                            color: #ffffff;
                            text-decoration: none;
                            border-radius: 6px;
                            font-weight: bold;
                        ">
                            ${purpose === "setup" ? "Set Password" : "Reset Password"}
                        </a>
                    </p>

                    <p style="font-size: 14px; color: #4b5563;">
                        This link expires on
                        <strong>${escapeHtml(formattedExpiry)}</strong>.
                    </p>

                    <p style="font-size: 13px; color: #6b7280;">
                        If you did not request this change, you can
                        safely ignore this email.
                    </p>
                </div>
            </body>
        </html>
    `;

    return transport.sendMail({
        from: env.email.from,
        to,
        subject: heading,
        text,
        html
    });
};

/** Sends a short-lived, single-use email ownership code for new registrations. */
export const sendRegistrationCodeEmail = async ({ to, code, expiresAt }) => {
    if (!to || !/^\d{6}$/.test(String(code)) || !expiresAt) {
        throw new Error("Required registration verification information is missing.");
    }

    const formattedExpiry = formatExpiryDate(expiresAt);
    const transport = createEmailTransport({ bounded: true });
    const text = [
        "Use this code to verify your Ascendra email address:",
        "",
        String(code),
        "",
        `This code expires on ${formattedExpiry}.`,
        "If you did not start this registration, ignore this email."
    ].join("\n");

    const result = await transport.sendMail({
        from: env.email.from,
        to,
        subject: "Verify your email for Ascendra",
        text,
        html: `
            <!doctype html>
            <html lang="en">
                <head><meta charset="UTF-8" /></head>
                <body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
                    <main style="max-width:480px;margin:0 auto;padding:32px;background:#fff;border-radius:12px">
                        <h1 style="margin:0 0 16px;font-size:22px">Verify your email</h1>
                        <p>Enter this one-time code in Ascendra to finish creating your account:</p>
                        <p style="margin:24px 0;padding:16px;border-radius:10px;background:#f4f6f8;text-align:center;font-size:30px;font-weight:700;letter-spacing:8px">${escapeHtml(code)}</p>
                        <p style="font-size:14px;color:#4b5563">This code expires on <strong>${escapeHtml(formattedExpiry)}</strong> and can be used once.</p>
                        <p style="font-size:13px;color:#6b7280">If you did not start this registration, ignore this email.</p>
                    </main>
                </body>
            </html>
        `
    });

    if (!result.accepted?.length) {
        throw new Error("Registration verification email was not accepted by the provider.");
    }

    return result;
};
