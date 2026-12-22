import { once } from "node:events";
import { log } from "node:console";
import process from "node:process";
import autocannon from "autocannon";
import {
    app,
    createTestAccount,
    Notification
} from "../helpers/accountFixture.js";
import { startTestDatabase, stopTestDatabase } from "../helpers/database.js";

const budgetMs = 500;
const stages = [
    { connections: 3, amount: 30 },
    { connections: 15, amount: 60 }
];
const targets = [
    { path: "/health/live" },
    { path: "/auth/me", authenticated: true },
    { path: "/account/notifications?page=2&limit=20", authenticated: true }
];

let server;
try {
    await startTestDatabase();
    const { user, accessToken } = await createTestAccount(
        "load-user@example.test"
    );
    const other = await createTestAccount("load-other@example.test");
    await Notification.insertMany(
        Array.from({ length: 240 }, (_, index) => ({
            scope: "account",
            recipient: index < 120 ? user._id : other.user._id,
            title: `Load sample ${index + 1}`,
            message: "Synthetic notification for local performance testing."
        }))
    );
    await Notification.init();

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
    const rows = [];
    for (const stage of stages) {
        for (const target of targets) {
            const result = await autocannon({
                ...stage,
                url: baseUrl + target.path,
                timeout: 5,
                headers: target.authenticated
                    ? { authorization: `Bearer ${accessToken}` }
                    : undefined
            });
            rows.push({
                path: target.path,
                concurrency: stage.connections,
                requests: result.requests.total,
                p50Ms: result.latency.p50,
                p99Ms: result.latency.p99,
                failures: result.non2xx + result.errors + result.timeouts,
                passed:
                    result.statusCodeStats["200"]?.count === stage.amount &&
                    result.latency.p99 <= budgetMs
            });
        }
    }

    // The preceding stages use 270 requests. The app should throttle the
    // remainder after its configured 300-request window is exhausted.
    const throttling = await autocannon({
        url: `${baseUrl}/health/live`,
        connections: 4,
        amount: 60,
        timeout: 5
    });
    const accepted = throttling.statusCodeStats["200"]?.count ?? 0;
    const rateLimited = throttling.statusCodeStats["429"]?.count ?? 0;
    const passed =
        accepted === 30 &&
        rateLimited === 30 &&
        throttling.errors === 0 &&
        throttling.timeouts === 0;
    log(
        JSON.stringify(
            { budgetMs, rows, throttle: { accepted, rateLimited, passed } },
            null,
            2
        )
    );
    if (!passed || rows.some((row) => !row.passed)) process.exitCode = 1;
} finally {
    try {
        if (server)
            await new Promise((resolve, reject) =>
                server.close((error) => (error ? reject(error) : resolve()))
            );
    } finally {
        await stopTestDatabase();
    }
}
