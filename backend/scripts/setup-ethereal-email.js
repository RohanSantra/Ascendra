#!/usr/bin/env node

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import nodemailer from "nodemailer";

const backendDirectory = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    ".."
);
const envPath = path.join(backendDirectory, ".env");

export function updateEnvironmentFile(contents, values) {
    const newline = contents.includes("\r\n") ? "\r\n" : "\n";
    const lines = contents ? contents.split(/\r?\n/) : [];
    const updates = new Map(Object.entries(values));

    for (let index = 0; index < lines.length; index += 1) {
        const match = lines[index].match(/^([A-Z][A-Z0-9_]*)\s*=/);
        if (match && updates.has(match[1])) {
            lines[index] = `${match[1]}=${updates.get(match[1])}`;
            updates.delete(match[1]);
        }
    }

    for (const [key, value] of updates) lines.push(`${key}=${value}`);
    while (lines.at(-1) === "") lines.pop();
    return `${lines.join(newline)}${newline}`;
}

export async function setupEtherealEmail() {
    let existing;
    try {
        existing = await readFile(envPath, "utf8");
    } catch (error) {
        if (error?.code !== "ENOENT") throw error;
        existing = "";
    }

    const account = await nodemailer.createTestAccount();
    const settings = {
        EMAIL_PROVIDER: "ethereal",
        SMTP_HOST: "smtp.ethereal.email",
        SMTP_PORT: "587",
        SMTP_SECURE: "false",
        ETHEREAL_USER: account.user,
        ETHEREAL_PASSWORD: JSON.stringify(account.pass),
        EMAIL_FROM: JSON.stringify(`Ascendra <${account.user}>`)
    };
    await writeFile(envPath, updateEnvironmentFile(existing, settings), "utf8");

    return { path: envPath, provider: "ethereal" };
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    setupEtherealEmail()
        .then(({ path: destination }) => {
            console.log(
                `Ethereal email configuration saved to ${destination}. Credentials were not displayed.`
            );
        })
        .catch((error) => {
            console.error("Ethereal setup failed:", error?.message ?? error);
            process.exitCode = 1;
        });
}
