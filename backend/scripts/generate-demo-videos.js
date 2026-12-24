#!/usr/bin/env node

/**
 * generate-demo-videos.js
 *
 * Generates short, synthetic MP4 training clips for the Ascendra demo
 * environment. These are visual fixtures, not real training instruction.
 *
 * Requires ffmpeg on PATH.
 *
 * Usage:
 *   node scripts/generate-demo-videos.js
 *   node scripts/generate-demo-videos.js --output-dir scripts/assets/course-materials/videos
 */

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUTPUT = path.join(
    SCRIPT_DIR,
    "assets",
    "course-materials",
    "videos"
);

const CLIPS = [
    [
        "digital-literacy-foundations.mp4",
        "Digital Literacy Foundations",
        "Navigate tools and information safely",
        "0x14213d"
    ],
    [
        "communication-collaboration.mp4",
        "Communication and Collaboration",
        "Practice clear workplace communication",
        "0x123b45"
    ],
    [
        "project-coordination.mp4",
        "Project Coordination",
        "Plan work and track delivery",
        "0x243b53"
    ],
    [
        "data-problem-solving.mp4",
        "Data and Problem Solving",
        "Interpret information and evaluate options",
        "0x35204f"
    ],
    [
        "workplace-facilitation.mp4",
        "Workplace Facilitation",
        "Guide discussion and practical learning",
        "0x24452f"
    ],
    [
        "assessment-reflection.mp4",
        "Assessment and Reflection",
        "Review progress and demonstrate learning",
        "0x493b24"
    ]
];

function parseArgs(argv) {
    const options = { outputDir: DEFAULT_OUTPUT };
    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];
        if (token === "--help" || token === "-h") {
            options.help = true;
            return options;
        }
        if (token === "--output-dir") {
            const value = argv[index + 1];
            if (!value || value.startsWith("--"))
                throw new Error("--output-dir requires a directory.");
            options.outputDir = path.resolve(value);
            index += 1;
            continue;
        }
        throw new Error(`Unknown option: ${token}`);
    }
    return options;
}

function escapeDrawtext(value) {
    return String(value)
        .replaceAll("\\", "\\\\")
        .replaceAll(":", "\\:")
        .replaceAll("'", "\\'")
        .replaceAll("%", "\\%");
}

function findFont() {
    const candidates =
        process.platform === "win32"
            ? ["C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/segoeui.ttf"]
            : process.platform === "darwin"
              ? ["/System/Library/Fonts/Supplemental/Arial.ttf"]
              : [
                    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                    "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf"
                ];

    return candidates.find((candidate) => {
        return existsSync(candidate);
    });
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        console.log(
            "Usage: node scripts/generate-demo-videos.js [--output-dir DIRECTORY]"
        );
        return;
    }

    try {
        execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    } catch {
        throw new Error(
            "ffmpeg was not found on PATH. Install ffmpeg and rerun this script."
        );
    }

    await mkdir(options.outputDir, { recursive: true });

    const font = findFont();
    for (let index = 0; index < CLIPS.length; index += 1) {
        const [filename, title, subtitle, background] = CLIPS[index];
        const output = path.join(options.outputDir, filename);
        const fontOption = font
            ? `:fontfile='${font.replaceAll("\\", "/").replaceAll(":", "\\:")}'`
            : "";
        const filters = [
            `drawtext=text='${escapeDrawtext("ASCENDRA • DEMO TRAINING")}'${fontOption}:fontcolor=white:fontsize=18:x=(w-text_w)/2:y=42`,
            `drawtext=text='${escapeDrawtext(title)}'${fontOption}:fontcolor=white:fontsize=34:x=(w-text_w)/2:y=(h-text_h)/2`,
            `drawtext=text='${escapeDrawtext(subtitle)}'${fontOption}:fontcolor=white:fontsize=18:x=(w-text_w)/2:y=h-70`
        ].join(",");

        console.log(`Generating ${filename}...`);
        execFileSync(
            "ffmpeg",
            [
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "lavfi",
                "-i",
                `color=c=${background}:s=640x360:r=20:d=15`,
                "-vf",
                `drawbox=x=mod(t*55\\,iw):y=0:w=70:h=ih:color=white@0.08:t=fill,${filters}`,
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "35",
                "-pix_fmt",
                "yuv420p",
                "-an",
                "-movflags",
                "+faststart",
                output
            ],
            { stdio: "inherit" }
        );
    }

    console.log(
        `\nGenerated ${CLIPS.length} synthetic demo videos in: ${options.outputDir}`
    );
    console.log(
        "These clips are visual test fixtures, not instructional course content."
    );
}

main().catch((error) => {
    console.error("Demo video generation failed:", error.message);
    process.exitCode = 1;
});
