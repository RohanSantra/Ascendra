/* global AbortSignal, URL, console, fetch, performance, process, setTimeout */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const users = Number(process.env.ASCENDRA_PERF_USERS || 12);
const iterations = Number(process.env.ASCENDRA_PERF_ITERATIONS || 10);
const responseTimeoutMs = 15_000;

if (!Number.isInteger(users) || users < 1 || users > 100) {
  throw new Error("ASCENDRA_PERF_USERS must be an integer between 1 and 100.");
}

if (!Number.isInteger(iterations) || iterations < 1 || iterations > 100) {
  throw new Error(
    "ASCENDRA_PERF_ITERATIONS must be an integer between 1 and 100."
  );
}

async function getFreePort() {
  const probe = createServer();
  await new Promise((resolveListen, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolveListen);
  });
  const { port } = probe.address();
  await new Promise((resolveClose, reject) =>
    probe.close((error) => (error ? reject(error) : resolveClose()))
  );
  return port;
}

async function waitUntilReady(baseUrl, child) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 30_000) {
    if (child.exitCode != null) {
      throw new Error(`Vite preview exited early with code ${child.exitCode}.`);
    }
    try {
      const response = await fetch(baseUrl, {
        signal: AbortSignal.timeout(1_000)
      });
      if (response.ok) return;
    } catch {
      // The local preview server is still starting.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 200));
  }
  throw new Error("Vite preview did not become ready within 30 seconds.");
}

async function readAssets(baseUrl) {
  const response = await fetch(baseUrl, {
    signal: AbortSignal.timeout(responseTimeoutMs)
  });
  if (!response.ok) {
    throw new Error(`Landing document returned HTTP ${response.status}.`);
  }
  const html = await response.text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
    .map((match) => match[1])
    .filter((asset, index, collection) => collection.indexOf(asset) === index);
  if (!assets.some((asset) => asset.endsWith(".js"))) {
    throw new Error("The production entry script was not found in index.html.");
  }
  return assets;
}

async function requestOk(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(responseTimeoutMs)
  });
  return {
    status: response.status,
    bytes: Number(response.headers.get("content-length") || 0)
  };
}

const customBaseUrl = process.env.ASCENDRA_PERF_URL;
let child;
let baseUrl = customBaseUrl;

try {
  if (baseUrl) {
    const hostname = new URL(baseUrl).hostname;
    if (!["127.0.0.1", "localhost", "::1"].includes(hostname)) {
      throw new Error("ASCENDRA_PERF_URL must point to a loopback host.");
    }
  } else {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(
      process.execPath,
      [
        "node_modules/vite/bin/vite.js",
        "preview",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort"
      ],
      { cwd: frontendRoot, stdio: "ignore", windowsHide: true }
    );
    await waitUntilReady(baseUrl, child);
  }

  const assets = await readAssets(baseUrl);
  const samples = [];
  const failures = [];
  let totalBytes = 0;
  const startedAt = performance.now();

  await Promise.all(
    Array.from({ length: users }, async (_, userIndex) => {
      for (let iteration = 0; iteration < iterations; iteration += 1) {
        const requestStartedAt = performance.now();
        const responses = await Promise.all([
          requestOk(baseUrl),
          ...assets.map((asset) => requestOk(new URL(asset, baseUrl)))
        ]);
        const durationMs = performance.now() - requestStartedAt;
        samples.push(durationMs);
        totalBytes += responses.reduce(
          (sum, response) => sum + response.bytes,
          0
        );
        for (const response of responses) {
          if (response.status !== 200) {
            failures.push({ userIndex, iteration, status: response.status });
          }
        }
      }
    })
  );

  samples.sort((left, right) => left - right);
  const p95 = samples[Math.ceil(samples.length * 0.95) - 1] ?? 0;
  const elapsedSeconds = (performance.now() - startedAt) / 1_000;
  const requestCount = users * iterations * (assets.length + 1);

  console.log(
    JSON.stringify(
      {
        result: failures.length === 0 && p95 <= 5_000 ? "passed" : "failed",
        users,
        iterationsPerUser: iterations,
        concurrentRequestsPerPage: assets.length + 1,
        requestCount,
        p95PageAssetLoadMs: Math.round(p95),
        throughputRequestsPerSecond: Math.round(requestCount / elapsedSeconds),
        transferredBytes: totalBytes,
        failedResponses: failures.length
      },
      null,
      2
    )
  );

  if (failures.length) {
    throw new Error(
      `${failures.length} local asset requests returned non-200 responses.`
    );
  }
  if (p95 > 5_000) {
    throw new Error(
      `p95 production asset load was ${Math.round(p95)} ms (budget: 5000 ms).`
    );
  }
} finally {
  if (child && child.exitCode == null) {
    child.kill();
    await new Promise((resolveClose) => {
      child.once("exit", resolveClose);
      setTimeout(resolveClose, 2_000).unref();
    });
  }
}
