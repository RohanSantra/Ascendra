#!/usr/bin/env node

import nodemailer from "nodemailer";
import { env } from "../src/config/index.js";
import { createEmailTransport } from "../src/core/utils/email.service.js";
import { pathToFileURL } from "node:url";

export function parseArgs(argv) {
    const options = { sendTest: false, to: null, help: false };
    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index];
        if (argument === "--help" || argument === "-h") options.help = true;
        else if (argument === "--send-test") options.sendTest = true;
        else if (argument === "--to") {
            options.to = argv[++index];
            if (!options.to || options.to.startsWith("--")) {
                throw new Error("--to requires a recipient email address.");
            }
        } else {
            throw new Error(`Unknown email verification option: ${argument}`);
        }
    }
    if (options.to && !options.sendTest) {
        throw new Error("--to is only valid with --send-test.");
    }
    return options;
}

export async function verifyEmail(options) {
    if (options.help) {
        return {
            message:
                "Verifies configured email transport. Add --send-test to send a synthetic message; real SMTP requires an explicit --to address."
        };
    }

    if (options.sendTest && env.email.provider !== "ethereal" && !options.to) {
        throw new Error(
            "For real SMTP providers, specify the recipient explicitly with --to."
        );
    }

    const transport = createEmailTransport({ bounded: true });
    await transport.verify();

    if (!options.sendTest) {
        return { provider: env.email.provider, verified: true, sent: false };
    }

    const recipient = options.to || env.email.user;
    const result = await transport.sendMail({
        from: env.email.from || env.email.user,
        to: recipient,
        subject: "Ascendra email configuration test",
        text: "This synthetic message verifies the configured Ascendra email transport."
    });
    const previewUrl =
        env.email.provider === "ethereal"
            ? nodemailer.getTestMessageUrl(result)
            : null;

    return {
        provider: env.email.provider,
        verified: true,
        sent: true,
        previewUrl: previewUrl || undefined
    };
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    Promise.resolve()
        .then(() => verifyEmail(parseArgs(process.argv.slice(2))))
        .then((result) => {
            if (result.message) console.log(result.message);
            else {
                console.log(
                    `Email provider ${result.provider} verified; test sent: ${result.sent}.`
                );
                if (result.previewUrl) {
                    console.log(`Ethereal preview: ${result.previewUrl}`);
                }
            }
        })
        .catch((error) => {
            console.error(
                "Email verification failed:",
                error?.message ?? "Email service configuration is unavailable."
            );
            process.exitCode = 1;
        });
}
