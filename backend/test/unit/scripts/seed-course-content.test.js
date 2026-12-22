import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||=
    "mongodb://127.0.0.1:1/course_seed_argument_test_only";
process.env.JWT_ACCESS_SECRET ||= randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET ||= randomBytes(32).toString("hex");
const { parseArgs } = await import("../../../scripts/seed-course-content.js");
const run = promisify(execFile);
const backend = fileURLToPath(new URL("../../../", import.meta.url));

test("course seed counts accept named space-separated and equals options", () => {
    const spaced = parseArgs([
        "--pdfs-per-course",
        "3",
        "--videos-per-course",
        "3",
        "--max-courses",
        "0"
    ]);
    const inline = parseArgs([
        "--pdfs-per-course=3",
        "--videos-per-course=3",
        "--max-courses=0"
    ]);
    assert.deepEqual(inline, spaced);
    assert.equal(spaced.pdfsPerCourse, 3);
    assert.equal(spaced.videosPerCourse, 3);
    assert.equal(spaced.maxCourses, 0);
    assert.equal(spaced.apply, false);
    assert.equal(spaced.upload, false);
});

test("mixed argument forms retain the dataset, path and explicit database confirmation", () => {
    const options = parseArgs([
        "--dataset=argument-test",
        "--video-dir",
        "videos with spaces",
        "--pdfs-per-course=5",
        "--videos-per-course",
        "0",
        "--max-courses=2",
        "--apply",
        "--upload",
        "--confirm-db=development_fixture"
    ]);
    assert.equal(options.dataset, "argument-test");
    assert.equal(options.videoDir, path.resolve("videos with spaces"));
    assert.equal(options.pdfsPerCourse, 5);
    assert.equal(options.videosPerCourse, 0);
    assert.equal(options.maxCourses, 2);
    assert.equal(options.confirmDb, "development_fixture");
    assert.equal(options.apply, true);
    assert.equal(options.upload, true);
});

test("bare counts explain the required named options", () => {
    assert.throws(
        () => parseArgs(["3"]),
        (error) => {
            assert.match(error.message, /Unexpected argument: 3/);
            assert.match(error.message, /Use named options/);
            assert.match(error.message, /--max-courses=25/);
            return true;
        }
    );
});

for (const args of [
    ["--pdfs-per-course"],
    ["--pdfs-per-course="],
    ["--videos-per-course="],
    ["--video-dir="],
    ["--max-courses", "--help"]
]) {
    test(`rejects missing values: ${args.join(" ")}`, () => {
        assert.throws(() => parseArgs(args), /Missing value/);
    });
}

test("rejects invalid counts, unknown options and values on write flags", () => {
    for (const value of ["-1", "11", "3.5", "NaN"]) {
        assert.throws(
            () => parseArgs([`--pdfs-per-course=${value}`]),
            /must be between 0 and 10/
        );
        assert.throws(
            () => parseArgs([`--videos-per-course=${value}`]),
            /must be between 0 and 10/
        );
    }
    assert.throws(() => parseArgs(["--max-courses=10001"]), /between 0 and 10000/);
    assert.throws(
        () => parseArgs(["--pdfs-per-course=0", "--videos-per-course=0"]),
        /At least one/
    );
    assert.throws(() => parseArgs(["--pdfs=3"]), /Unknown option/);
    assert.throws(() => parseArgs(["--apply=3"]), /does not accept a value/);
    assert.throws(
        () => parseArgs(["--upload=false"]),
        /does not accept a value/
    );
});

test("retains dry-run defaults and requires explicit write authorization flags", () => {
    assert.equal(parseArgs([]).apply, false);
    assert.equal(parseArgs([]).upload, false);
    assert.throws(() => parseArgs(["--upload"]), /--upload requires --apply/);
    assert.throws(
        () => parseArgs(["--apply"]),
        /--apply requires --confirm-db/
    );
    assert.equal(parseArgs(["--help"]).help, true);
    assert.equal(parseArgs(["-h"]).help, true);
});

test("CLI help accepts forwarded count options without connecting to MongoDB", async () => {
    const result = await run(
        process.execPath,
        [
            "scripts/seed-course-content.js",
            "--help",
            "--pdfs-per-course=3",
            "--videos-per-course=3",
            "--max-courses=0"
        ],
        {
            cwd: backend,
            env: {
                ...process.env,
                MONGODB_URI: "mongodb://127.0.0.1:1/course_seed_no_connection"
            },
            timeout: 10_000
        }
    );
    assert.match(result.stdout, /Ascendra course content seeder/);
    assert.equal(result.stdout.includes("MongoDB connecting"), false);
});

test("npm command launcher preserves the documented options and help prevents writes", async () => {
    const command = process.platform === "win32" ? "cmd.exe" : "npm";
    const args =
        process.platform === "win32"
            ? [
                  "/d",
                  "/s",
                  "/c",
                  "npm.cmd run seed:demo:content -- --pdfs-per-course 3 --videos-per-course 3 --max-courses 0 --apply --upload --confirm-db seed_argument_test --help"
              ]
            : [
                  "run",
                  "seed:demo:content",
                  "--",
                  "--pdfs-per-course",
                  "3",
                  "--videos-per-course",
                  "3",
                  "--max-courses",
                  "0",
                  "--apply",
                  "--upload",
                  "--confirm-db",
                  "seed_argument_test",
                  "--help"
              ];
    const result = await run(command, args, {
        cwd: backend,
        env: {
            ...process.env,
            MONGODB_URI: "mongodb://127.0.0.1:1/course_seed_no_connection"
        },
        timeout: 10_000
    });
    assert.match(result.stdout, /Ascendra course content seeder/);
    assert.equal(result.stdout.includes("Unexpected argument"), false);
    assert.equal(result.stdout.includes("MongoDB connecting"), false);
});
