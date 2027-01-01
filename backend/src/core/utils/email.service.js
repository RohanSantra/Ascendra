import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import { env } from "../../config/index.js";

const SYNTHETIC_EMAIL_DOMAINS = [".invalid"];

function isSyntheticDemoRecipient(to) {
    const recipient = Array.isArray(to) ? to.join(",") : String(to ?? "");
    const addresses = recipient
        .split(",")
        .map((address) => address.trim())
        .filter(Boolean);
    return (
        addresses.length > 0 &&
        addresses.every((address) => {
            const domain = address.split("@").at(-1)?.toLowerCase() ?? "";
            return (
                SYNTHETIC_EMAIL_DOMAINS.some((suffix) =>
                    domain.endsWith(suffix)
                ) ||
                (domain.endsWith(".test") &&
                    /(ascendra|demo|seed)/i.test(domain))
            );
        })
    );
}

async function sendMailSafely({ to, bounded = false, message }) {
    if (isSyntheticDemoRecipient(to)) {
        return {
            accepted: [to],
            rejected: [],
            pending: [],
            response:
                "Simulated delivery for a synthetic Ascendra demo recipient.",
            messageId: `simulated-${Date.now()}@ascendra.demo`,
            simulated: true
        };
    }

    const transport = createEmailTransport({ bounded });
    return transport.sendMail(message);
}

/**
 * Email Service
 *
 * Centralised email delivery utility for Ascendra.
 *
 * All outbound messages share a cohesive Ascendra-themed HTML layout derived
 * from the frontend design tokens (warm stone canvas, warm ivory card, dark
 * masthead, terracotta primary accent, deep teal secondary accent, and clear
 * semantic category badges). Every user-controlled value is HTML-escaped and
 * every application link is validated before rendering.
 *
 * SMTP credentials are read from central environment configuration and must
 * never be hardcoded or logged here.
 */

const THEME = {
    canvas: "#f6f2eb",
    card: "#fffdf9",
    masthead: "#171412",
    mastheadMuted: "#c8bfb4",
    surface: "#f1ede6",
    border: "#dad4cb",
    text: "#2c2621",
    muted: "#645b52",
    subtle: "#8b8176",
    primary: "#b85a1c",
    primaryDark: "#974815",
    secondary: "#2e6e72"
};

/**
 * Resolves the Ascendra email brand mark relative to this module.
 *
 * Using import.meta.url keeps the asset path independent of the
 * operating system and the directory from which Node.js is started.
 */
const EMAIL_LOGO_PATH = fileURLToPath(
    new URL("../../assets/email/ascendra-email-logo.png", import.meta.url)
);

/**
 * Content ID shared by the HTML email template and its inline image.
 *
 * The HTML references this identifier using the "cid:" protocol,
 * allowing Nodemailer to associate the image with the email body.
 */
const EMAIL_LOGO_CID = "ascendra-logo@ascendra";

/**
 * Creates the inline brand image attachment for an outgoing email.
 *
 * A fresh attachment configuration is returned for each message so
 * all transactional email types can reuse the same brand asset.
 *
 * @returns {import("nodemailer/lib/mailer").Attachment[]}
 */
const createEmailAttachments = () => [
    {
        filename: "ascendra-email-logo.png",
        path: EMAIL_LOGO_PATH,
        cid: EMAIL_LOGO_CID,
        contentType: "image/png",
        contentDisposition: "inline"
    }
];

const CATEGORY_META = {
    learning: {
        label: "Learning Update",
        bg: "#eef4fc",
        border: "#bfd4f2",
        color: "#2864b5"
    },
    announcements: {
        label: "Announcement",
        bg: "#fbf2ea",
        border: "#ebd0b5",
        color: "#b05b1c"
    },
    support: {
        label: "Support Case",
        bg: "#edf7f6",
        border: "#b9dad7",
        color: "#2e6e72"
    },
    security: {
        label: "Security Notice",
        bg: "#fdf0ef",
        border: "#f3c4c2",
        color: "#b42318"
    },
    invitation: {
        label: "Organisation Invitation",
        bg: "#edf7f0",
        border: "#b9dfbf",
        color: "#2e7d47"
    },
    verification: {
        label: "Email Verification",
        bg: "#fbf2ea",
        border: "#ebd0b5",
        color: "#b05b1c"
    },
    account: {
        label: "Account Security",
        bg: "#fbf2ea",
        border: "#ebd0b5",
        color: "#b05b1c"
    }
};

/**
 * Creates the Nodemailer SMTP transport lazily when an email is sent.
 *
 * @param {Object} [options={}] - Transport configuration options.
 * @param {boolean} [options.bounded=false] - Whether to apply connection timeouts.
 * @returns {import("nodemailer").Transporter} Configured SMTP transporter.
 * @throws {Error} If the email service is not configured correctly.
 */
export const createEmailTransport = ({ bounded = false } = {}) => {
    const emailConfig = env.email;
    const host =
        emailConfig.provider === "gmail"
            ? "smtp.gmail.com"
            : emailConfig.provider === "ethereal"
              ? "smtp.ethereal.email"
              : emailConfig.host;
    const from = emailConfig.from || emailConfig.user;

    if (!host || !emailConfig?.port || !from) {
        throw new Error("Email service is not configured correctly.");
    }
    if (
        emailConfig.provider !== "smtp" &&
        (!emailConfig.user || !emailConfig.password)
    ) {
        throw new Error(
            `Email credentials are required for the ${emailConfig.provider} provider.`
        );
    }

    const transportOptions = {
        host,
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
 * Escapes HTML special characters to prevent markup injection in email bodies.
 *
 * @param {*} value - Input value.
 * @returns {string} Escaped HTML string.
 */
const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (character) => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });

/**
 * Formats a date/time consistently in Indian Standard Time for emails.
 *
 * @param {Date|string} expiresAt - Date value to format.
 * @returns {string} Formatted date and time string.
 * @throws {Error} If the supplied date is invalid.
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
 * Splits a multi-line notification message into readable paragraphs and
 * structured key/value detail rows (`Label: Value`).
 *
 * @param {string} message - Plain-text notification message.
 * @returns {{ paragraphs: string[], details: Array<{ label: string, value: string }> }}
 */
const parseStructuredMessage = (message) => {
    const paragraphs = [];
    const details = [];
    const lines = String(message ?? "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    for (const line of lines) {
        const match = line.match(/^([A-Za-z][A-Za-z0-9 /&()-]{1,32}):\s+(.+)$/);
        if (match && !/^https?$/i.test(match[1])) {
            details.push({ label: match[1].trim(), value: match[2].trim() });
        } else {
            paragraphs.push(line);
        }
    }

    return { paragraphs, details };
};

/**
 * Renders the shared Ascendra-themed HTML email shell.
 *
 * Uses table-based layout and inline styles for reliable rendering across
 * Gmail, Outlook, Apple Mail, and mobile email clients.
 *
 * @param {Object} options - Template parameters.
 * @param {string} options.title - Email heading and document title.
 * @param {string} [options.category="learning"] - Visual badge category.
 * @param {boolean} [options.critical=false] - Highlights urgent/security notices.
 * @param {string} [options.greeting] - Optional personalized greeting line.
 * @param {string[]} [options.paragraphs=[]] - Main explanatory paragraphs.
 * @param {Array<{ label: string, value: string }>} [options.details=[]] - Key/value summary rows.
 * @param {string} [options.highlightHtml] - Optional pre-escaped highlight block (e.g. OTP code).
 * @param {{ label: string, url: string }} [options.cta] - Optional primary action button.
 * @param {string} [options.note] - Optional secondary guidance or security note.
 * @param {string} [options.footerNote] - Optional footer explanation.
 * @returns {string} Complete themed HTML email document.
 */
const renderAscendraEmail = ({
    title,
    category = "learning",
    critical = false,
    greeting,
    paragraphs = [],
    details = [],
    highlightHtml = "",
    cta,
    note,
    footerNote = "You are receiving this message from Ascendra because of activity linked to your account or organisation."
}) => {
    const resolvedCategory = CATEGORY_META[category] ? category : "learning";
    const badge = CATEGORY_META[resolvedCategory];
    const safeTitle = escapeHtml(title);
    const safeBadgeLabel = escapeHtml(
        critical && resolvedCategory !== "security"
            ? `${badge.label} · Important`
            : badge.label
    );

    const paragraphsHtml = paragraphs
        .map(
            (text) => `
                <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${THEME.text};">
                    ${escapeHtml(text)}
                </p>
            `
        )
        .join("");

    const detailsHtml = details.length
        ? `
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:20px 0 22px;border-collapse:separate;border-spacing:0;background-color:${THEME.surface};border:1px solid ${THEME.border};border-radius:12px;overflow:hidden;">
                <tbody>
                    ${details
                        .map(
                            (row, index) => `
                                <tr>
                                    <td style="padding:11px 16px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;color:${THEME.muted};width:36%;vertical-align:top;${index > 0 ? `border-top:1px solid ${THEME.border};` : ""}">
                                        ${escapeHtml(row.label)}
                                    </td>
                                    <td style="padding:11px 16px;font-size:14px;font-weight:500;line-height:1.5;color:${THEME.text};vertical-align:top;${index > 0 ? `border-top:1px solid ${THEME.border};` : ""}">
                                        ${escapeHtml(row.value)}
                                    </td>
                                </tr>
                            `
                        )
                        .join("")}
                </tbody>
            </table>
        `
        : "";

    const ctaHtml = cta
        ? `
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 18px;">
                <tr>
                    <td style="border-radius:10px;background-color:${THEME.primary};">
                        <a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;line-height:1;color:#ffffff;text-decoration:none;border-radius:10px;letter-spacing:0.01em;">
                            ${escapeHtml(cta.label)}
                        </a>
                    </td>
                </tr>
            </table>
            <p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:${THEME.muted};word-break:break-all;">
                If the button does not work, copy and open this link:<br />
                <a href="${escapeHtml(cta.url)}" style="color:${THEME.secondary};text-decoration:underline;">${escapeHtml(cta.url)}</a>
            </p>
        `
        : "";

    const noteHtml = note
        ? `
            <div style="margin:20px 0 0;padding:13px 16px;background-color:${THEME.canvas};border-left:3px solid ${critical ? "#b42318" : THEME.secondary};border-radius:0 8px 8px 0;">
                <p style="margin:0;font-size:13px;line-height:1.6;color:${THEME.muted};">
                    ${escapeHtml(note)}
                </p>
            </div>
        `
        : "";

    const year = new Date().getFullYear();

    return `<!doctype html>
<html lang="en">
    <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${safeTitle}</title>
    </head>
    <body style="margin:0;padding:0;background-color:${THEME.canvas};font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${THEME.text};-webkit-font-smoothing:antialiased;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:${THEME.canvas};padding:28px 14px;">
            <tr>
                <td align="center">
                    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background-color:${THEME.card};border:1px solid ${THEME.border};border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(44,38,33,0.06);">
                        <!-- Terracotta brand accent bar -->
                        <tr>
                            <td style="height:4px;background:linear-gradient(90deg, ${THEME.primary} 0%, ${THEME.secondary} 100%);font-size:0;line-height:0;">&nbsp;</td>
                        </tr>
                        <!-- Dark Ascendra masthead -->
                        <tr>
                            <td style="background-color:${THEME.masthead};padding:20px 28px;">
                                <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                                    <tr>
                                        <td style="vertical-align:middle;">
                                            <table role="presentation" cellpadding="0" cellspacing="0">
                                                <tr>
                                                    <td
                                                        width="36"
                                                        height="36"
                                                        style="width:36px;height:36px;vertical-align:middle;"
                                                    >
                                                        <img
                                                            src="cid:${EMAIL_LOGO_CID}"
                                                            alt="Ascendra"
                                                            width="36"
                                                            height="36"
                                                            border="0"
                                                            style="
                                                                display:block;
                                                                width:36px;
                                                                height:36px;
                                                                border:0;
                                                                outline:none;
                                                                text-decoration:none;
                                                                -ms-interpolation-mode:bicubic;
                                                            "
                                                        />
                                                    </td>
                                                    <td style="padding-left:11px;vertical-align:middle;">
                                                        <span style="display:block;font-size:18px;font-weight:700;letter-spacing:-0.03em;color:#ffffff;line-height:1.1;">Ascendra<span style="color:#e99a5e;">.</span></span>
                                                        <span style="display:block;font-size:11px;color:${THEME.mastheadMuted};line-height:1.3;margin-top:2px;">Competency-based learning &amp; training</span>
                                                    </td>
                                                </tr>
                                            </table>
                                        </td>
                                        <td align="right" style="vertical-align:middle;">
                                            <span style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:${badge.bg};border:1px solid ${badge.border};color:${badge.color};font-size:11px;font-weight:600;letter-spacing:0.02em;white-space:nowrap;">
                                                ${safeBadgeLabel}
                                            </span>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                        <!-- Main content -->
                        <tr>
                            <td style="padding:30px 28px 26px;">
                                <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;line-height:1.3;letter-spacing:-0.02em;color:${THEME.text};">
                                    ${safeTitle}
                                </h1>
                                ${
                                    greeting
                                        ? `<p style="margin:0 0 14px;font-size:15px;font-weight:500;line-height:1.5;color:${THEME.text};">${escapeHtml(greeting)}</p>`
                                        : ""
                                }
                                ${paragraphsHtml}
                                ${highlightHtml}
                                ${detailsHtml}
                                ${ctaHtml}
                                ${noteHtml}
                            </td>
                        </tr>
                        <!-- Footer -->
                        <tr>
                            <td style="background-color:${THEME.surface};border-top:1px solid ${THEME.border};padding:18px 28px;">
                                <p style="margin:0 0 6px;font-size:12px;line-height:1.55;color:${THEME.muted};">
                                    ${escapeHtml(footerNote)}
                                </p>
                                <p style="margin:0;font-size:11px;line-height:1.5;color:${THEME.subtle};">
                                    &copy; ${year} Ascendra &middot; Automated notification &middot; Please do not reply directly to this message.
                                </p>
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    </body>
</html>`;
};

/**
 * Formats a clean plain-text email matching the themed HTML structure.
 *
 * @param {Object} options - Plain-text parameters.
 * @returns {string}
 */
const renderPlainTextEmail = ({
    title,
    greeting,
    paragraphs = [],
    details = [],
    note,
    url
}) => {
    const sections = [`ASCENDRA — ${title}`];

    if (greeting) sections.push(greeting);
    if (paragraphs.length) sections.push(paragraphs.join("\n\n"));
    if (details.length) {
        sections.push(
            details.map((row) => `${row.label}: ${row.value}`).join("\n")
        );
    }
    if (url) sections.push(url);
    if (note) sections.push(note);

    return sections.join("\n\n");
};

/**
 * Sends a transactional notification email containing an approved internal link.
 *
 * Structured `Label: Value` lines in `message` are automatically rendered as
 * a clean themed summary card alongside the explanatory paragraphs.
 *
 * @param {Object} options - Transactional email information.
 * @param {string} options.to - Recipient email address.
 * @param {string} options.title - Email subject and heading.
 * @param {string} options.message - Notification message (plain text or multi-line).
 * @param {string} options.path - Relative application destination path.
 * @param {string} options.messageId - Unique email message identifier.
 * @param {string} [options.category="learning"] - Notification category badge.
 * @param {boolean} [options.critical=false] - Highlights urgent/security notices.
 * @param {string} [options.recipientName] - Optional recipient first name.
 * @param {Array<{ label: string, value: string }>} [options.details=[]] - Extra summary rows.
 * @param {string} [options.ctaLabel="Open in Ascendra"] - Primary button label.
 * @returns {Promise<Object>} Nodemailer delivery information.
 * @throws {Error} If the destination URL is invalid or delivery fails.
 */
export const sendTransactionalEmail = async ({
    to,
    title,
    message,
    path,
    messageId,
    category = "learning",
    critical = false,
    recipientName,
    details = [],
    ctaLabel = "Open in Ascendra"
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
    const parsed = parseStructuredMessage(message);
    const mergedDetails = [...parsed.details, ...details];
    const greeting = recipientName ? `Hello ${recipientName},` : undefined;
    const preferenceNote = critical
        ? "This important notification is delivered regardless of your notification preferences. You can manage non-critical email and in-app updates from Account settings in Ascendra."
        : "Manage your email and in-app notification preferences anytime from Account settings in Ascendra.";

    const result = await sendMailSafely({
        to,
        bounded: true,
        message: {
            from: env.email.from,
            to,
            subject: title,
            messageId: `<${messageId}>`,
            text: renderPlainTextEmail({
                title,
                greeting,
                paragraphs: parsed.paragraphs,
                details: mergedDetails,
                url,
                note: preferenceNote
            }),
            html: renderAscendraEmail({
                title,
                category,
                critical,
                greeting,
                paragraphs: parsed.paragraphs,
                details: mergedDetails,
                cta: { label: ctaLabel, url },
                note: preferenceNote
            }),
            attachments: createEmailAttachments()
        }
    });

    if (!result.accepted?.length) {
        throw new Error("Email was not accepted by the provider.");
    }

    return result;
};

/**
 * Sends an organisation invitation email.
 *
 * The invitation URL contains the raw invitation token and must never be
 * logged or persisted by this service.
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

    const formattedExpiry = formatExpiryDate(expiresAt);
    const roleLabel = normalizedRole;

    const subject = `You're invited to join ${organizationName} on Ascendra`;
    const details = [
        { label: "Organisation", value: organizationName },
        { label: "Invited role", value: roleLabel },
        { label: "Recipient", value: to },
        { label: "Expires On", value: formattedExpiry }
    ];

    const paragraphs = [
        `You have been invited to join ${organizationName} on Ascendra as a ${normalizedRole}.`,
        "Accept this invitation to activate your organisation membership and access your assigned workspace, learning tools, and resources."
    ];

    const note =
        "If you were not expecting this invitation, you can safely ignore this email—no membership changes will be made without your confirmation.";

    return sendMailSafely({
        to,
        message: {
            from: env.email.from,
            to,
            subject,
            text: renderPlainTextEmail({
                title: subject,
                paragraphs,
                details,
                url: invitationUrl,
                note
            }),
            html: renderAscendraEmail({
                title: `Join ${organizationName} on Ascendra`,
                category: "invitation",
                paragraphs,
                details,
                cta: { label: "Accept Invitation", url: invitationUrl },
                note
            }),
            attachments: createEmailAttachments()
        }
    });
};

/**
 * Sends a password-reset or initial password-setup link to a registered user.
 *
 * The reset URL contains a sensitive, time-limited credential and must never
 * be logged by this service.
 *
 * @param {Object} options - Password-reset email information.
 * @param {string} options.to - Recipient email address.
 * @param {string} options.firstName - Recipient's first name.
 * @param {string} options.resetUrl - Password-reset URL.
 * @param {Date|string} options.expiresAt - Reset-link expiry.
 * @param {"reset"|"setup"} [options.purpose="reset"] - Link purpose.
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
    const isSetup = purpose === "setup";
    const heading = isSetup
        ? "Set your Ascendra password"
        : "Reset your Ascendra password";
    const explanation = isSetup
        ? "You requested to add an email sign-in password to your Ascendra account while signed in."
        : "We received a request to reset your Ascendra password.";

    const details = [
        { label: "Account Email", value: to },
        {
            label: "Request Type",
            value: isSetup ? "Password setup" : "Password reset"
        },
        { label: "Link Expires", value: formattedExpiry }
    ];

    const note =
        "For your security, this link can only be used once and expires automatically. Completing this change revokes existing device sessions. If you did not request this, you can safely ignore this email.";

    return sendMailSafely({
        to,
        bounded: true,
        message: {
            from: env.email.from,
            to,
            subject: heading,
            text: renderPlainTextEmail({
                title: heading,
                greeting: `Hello ${firstName},`,
                paragraphs: [
                    explanation,
                    "Use the link below to choose a strong new password (at least 15 characters recommended)."
                ],
                details,
                url: resetUrl,
                note
            }),
            html: renderAscendraEmail({
                title: heading,
                category: "account",
                greeting: `Hello ${firstName},`,
                paragraphs: [
                    explanation,
                    "Use the button below to choose a strong new password (at least 15 characters recommended)."
                ],
                details,
                cta: {
                    label: isSetup ? "Set Password" : "Reset Password",
                    url: resetUrl
                },
                note
            }),
            attachments: createEmailAttachments()
        }
    });
};

/** Sends a short-lived, single-use email ownership code for new registrations. */
export const sendRegistrationCodeEmail = async ({
    to,
    code,
    expiresAt,
    purpose = "registration"
}) => {
    if (!to || !/^\d{6}$/.test(String(code)) || !expiresAt) {
        throw new Error(
            "Required registration verification information is missing."
        );
    }

    const formattedExpiry = formatExpiryDate(expiresAt);
    const details = [
        { label: "Email Address", value: to },
        { label: "Valid Until", value: formattedExpiry },
        { label: "Usage", value: "Single-use verification code" }
    ];
    const changingPassword = purpose === "password-change";
    const note = changingPassword
        ? "Never share this code with anyone. If you did not try to change your Ascendra password, you can safely ignore this email."
        : "Never share this code with anyone. If you did not start registering on Ascendra, you can safely ignore this email.";

    const text = renderPlainTextEmail({
        title: changingPassword
            ? "Verify your email to change your Ascendra password"
            : "Verify your email for Ascendra",
        paragraphs: [
            changingPassword
                ? "Enter this one-time 6-digit code in Ascendra to confirm your email before choosing a new password:"
                : "Enter the one-time 6-digit verification code below in Ascendra to finish creating your account:",
            String(code)
        ],
        details,
        note
    });

    const highlightHtml = `
        <div style="margin:22px 0;padding:22px 16px;background-color:${THEME.surface};border:1.5px dashed ${THEME.primary};border-radius:12px;text-align:center;">
            <p style="margin:0 0 8px;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${THEME.muted};">
                Your verification code
            </p>
            <p style="margin:0;font-family:'JetBrains Mono',Consolas,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:${THEME.text};padding-left:10px;">
                ${escapeHtml(code)}
            </p>
        </div>
    `;

    const result = await sendMailSafely({
        to,
        bounded: true,
        message: {
            from: env.email.from,
            to,
            subject: changingPassword
                ? "Verify your email to change your Ascendra password"
                : "Verify your email for Ascendra",
            text,
            html: renderAscendraEmail({
                title: changingPassword
                    ? "Confirm your password change"
                    : "Verify your email address",
                category: "verification",
                paragraphs: [
                    changingPassword
                        ? "Enter the one-time 6-digit code below to confirm this email address before you choose a new password."
                        : "Welcome to Ascendra. Enter the one-time 6-digit verification code below to confirm your email address and finish creating your account."
                ],
                highlightHtml,
                details,
                note
            }),
            attachments: createEmailAttachments()
        }
    });

    if (!result.accepted?.length) {
        throw new Error(
            "Registration verification email was not accepted by the provider."
        );
    }

    return result;
};
