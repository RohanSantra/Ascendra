import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret-for-auth-utils";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret-for-auth-utils";

const {
    generateAccessToken,
    generateRefreshToken,
    verifyAccessToken,
    verifyRefreshToken,
    hashRefreshToken,
    hashPassword,
    comparePassword,
    getRefreshCookieOptions,
    getRefreshTokenMaxAge,
    getRefreshCookieName
} = await import("../../../../src/modules/auth/auth.utils.js");
const { env } = await import("../../../../src/config/index.js");

test("generates and verifies an access token with its user and session claims", () => {
    const token = generateAccessToken({
        userId: "user-1",
        sessionId: "session-1"
    });
    const payload = verifyAccessToken(token);

    assert.equal(payload.sub, "user-1");
    assert.equal(payload.sessionId, "session-1");
    assert.equal(payload.iss, env.app.name);
    assert.equal(payload.aud, "ascendra-client");
});

test("generates unique refresh tokens and verifies their session claims", () => {
    const tokenOptions = {
        userId: "user-1",
        sessionId: "session-1"
    };
    const firstToken = generateRefreshToken(tokenOptions);
    const secondToken = generateRefreshToken(tokenOptions);

    assert.notEqual(firstToken, secondToken);
    assert.equal(verifyRefreshToken(firstToken).sub, "user-1");
    assert.equal(verifyRefreshToken(firstToken).sessionId, "session-1");
    assert.ok(verifyRefreshToken(firstToken).jti);
});

test("rejects access and refresh tokens signed with an invalid signature", () => {
    assert.throws(() => verifyAccessToken("invalid.token.value"));
    assert.throws(() => verifyRefreshToken("invalid.token.value"));
});

test("accepts only HS256-signed access and refresh tokens", () => {
    const claims = { sessionId: "session-1" };
    const tokenOptions = {
        algorithm: "HS384",
        subject: "user-1",
        issuer: env.app.name,
        audience: "ascendra-client",
        expiresIn: "1m"
    };
    const accessToken = jwt.sign(
        claims,
        env.auth.accessToken.secret,
        tokenOptions
    );
    const refreshToken = jwt.sign(
        claims,
        env.auth.refreshToken.secret,
        tokenOptions
    );

    assert.throws(() => verifyAccessToken(accessToken));
    assert.throws(() => verifyRefreshToken(refreshToken));
});

test("hashes refresh tokens deterministically with SHA-256", () => {
    const firstHash = hashRefreshToken("refresh-token");

    assert.equal(firstHash, hashRefreshToken("refresh-token"));
    assert.notEqual(firstHash, hashRefreshToken("another-token"));
    assert.match(firstHash, /^[a-f0-9]{64}$/);
});

test("hashes passwords and compares matching and non-matching values", async () => {
    const passwordHash = await hashPassword("Correct-Horse-Battery");

    assert.notEqual(passwordHash, "Correct-Horse-Battery");
    assert.equal(
        await comparePassword("Correct-Horse-Battery", passwordHash),
        true
    );
    assert.equal(await comparePassword("wrong-password", passwordHash), false);
});

test("rejects new password hashes that would be truncated by bcrypt", async () => {
    await assert.rejects(
        hashPassword("a".repeat(73)),
        /72-byte input limit/
    );
});

test("returns secure refresh cookie settings from environment configuration", () => {
    const options = getRefreshCookieOptions();

    assert.equal(options.httpOnly, true);
    assert.equal(
        options.secure,
        env.nodeEnv === "production" || env.auth.refreshToken.sameSite === "none"
    );
    assert.equal(options.sameSite, env.auth.refreshToken.sameSite);
    assert.equal(options.path, "/api/v1/auth");
    assert.equal(options.maxAge, env.auth.refreshToken.cookieMaxAge);
    assert.equal(getRefreshCookieName(), env.auth.refreshToken.cookieName);

    const token = generateRefreshToken({
        userId: "user-1",
        sessionId: "session-1"
    });

    assert.ok(getRefreshTokenMaxAge(token) > 0);
    assert.ok(getRefreshTokenMaxAge(token) <= env.auth.refreshToken.cookieMaxAge);
    assert.ok(getRefreshCookieOptions(token).maxAge <= env.auth.refreshToken.cookieMaxAge);
});
