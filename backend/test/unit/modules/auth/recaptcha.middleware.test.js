import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret-for-recaptcha";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret-for-recaptcha";
process.env.RECAPTCHA_SECRET_KEY = "";

const { verifyRecaptchaV2 } = await import(
    "../../../../src/modules/auth/recaptcha.middleware.js"
);

const productionConfig = {
    secretKey: "server-only-secret",
    allowedHostnames: ["login.example.test"],
    nodeEnvironment: "production"
};

test("fails closed in production if the reCAPTCHA server secret is missing", async () => {
    await assert.rejects(
        verifyRecaptchaV2("single-use-token", undefined, {
            secretKey: "",
            allowedHostnames: ["login.example.test"],
            nodeEnvironment: "production"
        }),
        (error) => error.statusCode === 503 && error.code === "CAPTCHA_UNAVAILABLE"
    );
});

test("verifies one-time CAPTCHA tokens with Google's server endpoint and checks hostname", async (t) => {
    let request;
    t.mock.method(globalThis, "fetch", async (url, options) => {
        request = { url, options };
        return {
            ok: true,
            json: async () => ({ success: true, hostname: "login.example.test" })
        };
    });

    await verifyRecaptchaV2("single-use-token", "192.0.2.10", productionConfig);
    assert.equal(request.url, "https://www.google.com/recaptcha/api/siteverify");
    assert.equal(request.options.method, "POST");
    const body = new URLSearchParams(request.options.body);
    assert.equal(body.get("secret"), "server-only-secret");
    assert.equal(body.get("response"), "single-use-token");
    assert.equal(body.get("remoteip"), "192.0.2.10");
    assert.equal(request.options.signal.aborted, false);
});

test("rejects missing, invalid, replayed or wrong-host CAPTCHA responses", async (t) => {
    await assert.rejects(
        verifyRecaptchaV2("", undefined, productionConfig),
        (error) => error.statusCode === 403 && error.code === "CAPTCHA_FAILED"
    );

    t.mock.method(globalThis, "fetch", async () => ({
        ok: true,
        json: async () => ({ success: false, hostname: "login.example.test" })
    }));
    await assert.rejects(
        verifyRecaptchaV2("already-used-token", undefined, productionConfig),
        (error) => error.statusCode === 403 && error.code === "CAPTCHA_FAILED"
    );
});

test("rejects CAPTCHA solutions from an unconfigured hostname and provider outages", async (t) => {
    let providerDown = false;
    t.mock.method(globalThis, "fetch", async () => {
        if (providerDown) throw new Error("provider unavailable");
        return {
            ok: true,
            json: async () => ({
                success: true,
                hostname: "attacker.example.test"
            })
        };
    });
    await assert.rejects(
        verifyRecaptchaV2("valid-token", undefined, productionConfig),
        (error) => error.statusCode === 403 && error.code === "CAPTCHA_FAILED"
    );

    providerDown = true;
    await assert.rejects(
        verifyRecaptchaV2("valid-token", undefined, productionConfig),
        (error) => error.statusCode === 503 && error.code === "CAPTCHA_UNAVAILABLE"
    );
});
