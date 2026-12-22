import "dotenv/config";
import nodemailer from "nodemailer";
import { v2 as cloudinary } from "cloudinary";
import { writeFile } from "node:fs/promises";

// Read-only diagnostics: no messages, uploads, deletes, or database writes.
const report = {
    checkedAt: new Date().toISOString(),
    mode: "read-only authentication and delivery probes",
    smtp: {},
    media: {},
    uploads: Object.fromEntries(
        [
            "profile_photo",
            "professional_documents",
            "organization_documents",
            "course_documents",
            "evidence_files",
            "support_attachments",
            "course_video"
        ].map((family) => [
            family,
            {
                status: "not_run",
                reason: "Live upload, confirmation, cancellation, replacement and cleanup require a configured staging account and controlled test assets."
            }
        ])
    ),
    emailDelivery: {
        status: "not_run",
        reason: "No approved controlled recipient; authentication checks do not prove message receipt or outbox delivery."
    }
};
const present = (name) => Boolean(process.env[name]?.trim());
const safeCode = (error) =>
    String(error?.code ?? error?.http_code ?? "PROVIDER_ERROR")
        .replace(/[^A-Z0-9_-]/gi, "")
        .slice(0, 50);
if (present("SMTP_HOST") && present("EMAIL_FROM")) {
    const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === "true",
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 20000,
        ...(present("SMTP_USER") && {
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASSWORD
            }
        })
    });
    try {
        await transport.verify();
        report.smtp = {
            status: "verified",
            checks: "Connection, TLS negotiation and configured authentication",
            messageSent: false
        };
    } catch (error) {
        report.smtp = {
            status: "failed",
            code: safeCode(error),
            messageSent: false
        };
    } finally {
        transport.close();
    }
} else report.smtp = { status: "not_configured", messageSent: false };

if (
    [
        "CLOUDINARY_CLOUD_NAME",
        "CLOUDINARY_API_KEY",
        "CLOUDINARY_API_SECRET"
    ].every(present)
) {
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
        secure: true,
        timeout: 20000
    });
    try {
        await cloudinary.api.ping();
        report.media.authentication = "verified";
        // Limit discovery to one existing authenticated video; never expose asset IDs or signed URLs in output.
        const result = process.env.VALIDATION_VIDEO_PUBLIC_ID
            ? {
                  resources: [
                      await cloudinary.api.resource(
                          process.env.VALIDATION_VIDEO_PUBLIC_ID,
                          { resource_type: "video", type: "authenticated" }
                      )
                  ]
              }
            : await cloudinary.api.resources({
                  resource_type: "video",
                  type: "authenticated",
                  max_results: 1
              });
        const asset = result.resources?.[0];
        if (!asset) report.media.playback = "no_authenticated_video_available";
        else {
            const id = asset.public_id;
            const probe = async (url) => {
                const response = await fetch(url, {
                    headers: { Range: "bytes=0-1023" },
                    signal: AbortSignal.timeout(20000)
                });
                await response.body?.cancel();
                return {
                    status: response.status,
                    range: response.headers.get("content-range")
                };
            };
            const signed = (expires) =>
                cloudinary.utils.private_download_url(id, asset.format, {
                    resource_type: "video",
                    type: "authenticated",
                    expires_at: expires
                });
            const valid = await probe(
                signed(Math.floor(Date.now() / 1000) + 60)
            );
            const expired = await probe(
                signed(Math.floor(Date.now() / 1000) - 3600)
            );
            const unsigned = await probe(
                cloudinary.url(id, {
                    resource_type: "video",
                    type: "authenticated",
                    format: asset.format,
                    secure: true
                })
            );
            report.media.playback = {
                rangeStatus: valid.status,
                byteRangeSupported:
                    valid.status === 206 && Boolean(valid.range),
                expiredAccessDenied: [401, 403, 404].includes(expired.status),
                unsignedAccessDenied: [401, 403, 404].includes(unsigned.status)
            };
        }
        report.media.status = "checked";
    } catch (error) {
        report.media.status = "failed";
        report.media.code = safeCode(error);
    }
} else report.media.status = "not_configured";
const output = JSON.stringify(report, null, 2);
console.log(output);
const destination = process.argv[2];
if (destination) await writeFile(destination, `${output}\n`, "utf8");
if (
    report.smtp.status !== "verified" ||
    report.media.status !== "checked" ||
    !report.media.playback?.byteRangeSupported ||
    !report.media.playback?.expiredAccessDenied ||
    !report.media.playback?.unsignedAccessDenied
)
    process.exitCode = 1;
