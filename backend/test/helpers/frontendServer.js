import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = fileURLToPath(new URL("../../../frontend/", import.meta.url));

/** Starts Vite directly so the UAT harness owns and closes its test server. */
export async function startFrontendServer({ port, apiUrl, timeoutMs = 30_000 }) {
    const entrypoint = resolve(frontendRoot, "node_modules/vite/bin/vite.js");
    const child = spawn(
        process.execPath,
        [entrypoint, "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
        {
            cwd: frontendRoot,
            env: { ...process.env, VITE_API_BASE_URL: apiUrl },
            stdio: "inherit",
            windowsHide: true
        }
    );

    let startupError;
    child.once("error", (error) => {
        startupError = error;
    });

    const origin = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
        if (startupError) throw startupError;
        if (child.exitCode !== null) {
            throw new Error(`Frontend test server exited with code ${child.exitCode}.`);
        }

        try {
            const response = await fetch(origin);
            if (response.ok) return createServerHandle(child);
        } catch {
            // Vite is still starting; retry until it is ready or times out.
        }

        await new Promise((resolvePromise) => setTimeout(resolvePromise, 200));
    }

    await stopProcess(child);
    throw new Error(`Frontend test server did not become ready at ${origin}.`);
}

function createServerHandle(child) {
    let stopped = false;

    return {
        async stop() {
            if (stopped) return;
            stopped = true;
            await stopProcess(child);
        }
    };
}

async function stopProcess(child) {
    if (child.exitCode !== null || child.signalCode !== null) return;

    await new Promise((resolvePromise) => {
        const timeout = setTimeout(() => {
            child.kill("SIGKILL");
            resolvePromise();
        }, 5_000);

        child.once("exit", () => {
            clearTimeout(timeout);
            resolvePromise();
        });

        child.kill("SIGTERM");
    });
}
