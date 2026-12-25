import test, {
    before,
    after,
    beforeEach
} from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { OAuth2Client } from "google-auth-library";

process.env.NODE_ENV = "test";
process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret-for-auth-routes";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret-for-auth-routes";
process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
process.env.RECAPTCHA_SECRET_KEY = "";
process.env.SMTP_HOST = "smtp.example.com";
process.env.SMTP_PORT = "587";
process.env.SMTP_SECURE = "false";
process.env.SMTP_USER = "test-user";
process.env.SMTP_PASSWORD = "test-password";
process.env.EMAIL_FROM = "Ascendra <no-reply@example.com>";

const [
    { default: app },
    database,
    { default: Session },
    { default: User },
    { default: RegistrationChallenge }
] =
    await Promise.all([
        import("../../../src/app.js"),
        import("../../helpers/database.js"),
        import("../../../src/modules/sessions/session.model.js"),
        import("../../../src/modules/auth/user.model.js"),
        import("../../../src/modules/auth/registrationChallenge.model.js")
    ]);

let server;
let baseUrl;

before(async () => {
    await database.startTestDatabase();
    server = app.listen(0);

    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });

    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) {
        await new Promise((resolve, reject) => {
            server.close((error) => {
                if (error) {
                    reject(error);
                    return;
                }
                resolve();
            });
        });
    }

    await database.stopTestDatabase();
});

beforeEach(async () => {
    await database.clearTestDatabase();
});

function mockEmail(t) {
    const messages = [];
    t.mock.method(nodemailer, "createTransport", () => ({
        sendMail: async (message) => {
            messages.push(message);
            return { messageId: "auth-test-email", accepted: [message.to] };
        }
    }));
    return messages;
}

async function registerAndVerify(t, account) {
    const messages = mockEmail(t);
    const startResponse = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            firstName: account.firstName ?? "Integration",
            lastName: account.lastName ?? "Tester",
            email: account.email,
            ...(account.phone ? { phone: account.phone } : {})
        })
    });
    const startBody = await startResponse.json();
    const code = messages[0]?.text.match(/\b(\d{6})\b/)?.[1];

    assert.equal(startResponse.status, 202);
    assert.ok(startBody.data.challengeId);
    assert.equal(await User.countDocuments({ email: account.email }), 0);
    assert.equal(await RegistrationChallenge.countDocuments(), 1);
    assert.ok(code);

    const unverifiedLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: account.email,
            password: account.password
        })
    });
    assert.equal(unverifiedLogin.status, 401);
    assert.equal(await Session.countDocuments({ isActive: true }), 0);

    const verifyResponse = await fetch(
        `${baseUrl}/api/v1/auth/register/verify`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                challengeId: startBody.data.challengeId,
                email: account.email,
                code,
                firstName: account.firstName ?? "Integration",
                lastName: account.lastName ?? "Tester",
                password: account.password,
                ...(account.phone ? { phone: account.phone } : {})
            })
        }
    );
    const verifyBody = await verifyResponse.json();
    return {
        messages,
        startResponse,
        startBody,
        verifyResponse,
        verifyBody,
        cookie: verifyResponse.headers.get("set-cookie")
    };
}

test("verifies signup email, authenticates, reads the protected profile and logs out over HTTP", async (t) => {
    const registration = await registerAndVerify(t, {
        email: "integration.tester@example.com",
        password: "SecurePassphrase123"
    });

    assert.equal(registration.verifyResponse.status, 201);
    assert.equal(
        registration.verifyBody.data.user.email,
        "integration.tester@example.com"
    );
    assert.equal(
        registration.verifyBody.data.user.emailVerified,
        true
    );
    assert.equal(
        Object.hasOwn(registration.verifyBody.data.user, "passwordHash"),
        false
    );
    assert.ok(registration.verifyBody.data.accessToken);
    assert.match(registration.cookie, /^refreshToken=[^;]+;/);
    assert.match(registration.cookie, /HttpOnly/i);
    assert.match(registration.cookie, /SameSite=Lax/i);
    assert.match(registration.cookie, /Path=\/api\/v1\/auth/i);
    assert.equal(await Session.countDocuments({ isActive: true }), 1);

    const profileResponse = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: {
            Authorization: `Bearer ${registration.verifyBody.data.accessToken}`
        }
    });
    const profileBody = await profileResponse.json();

    assert.equal(profileResponse.status, 200);
    assert.equal(
        profileBody.data.user.email,
        "integration.tester@example.com"
    );

    const logoutResponse = await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: "POST",
        headers: {
            Cookie: registration.cookie.split(";")[0]
        }
    });
    const logoutBody = await logoutResponse.json();

    assert.equal(logoutResponse.status, 200);
    assert.equal(logoutBody.message, "Logout successful.");
    assert.equal(await Session.countDocuments({ isActive: true }), 0);
    assert.equal(await Session.countDocuments({ revokedReason: "logout" }), 1);

    const passwordLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "integration.tester@example.com",
            password: "SecurePassphrase123"
        })
    });
    assert.equal(passwordLogin.status, 200);
    assert.equal(registration.messages.length, 1);
});

test("signup codes expire, rotate on resend, enforce attempts, and are single-use", async (t) => {
    const messages = mockEmail(t);
    const details = {
        firstName: "Code",
        lastName: "Tester",
        email: "code.tester@example.com",
        password: "A-Long-Unique-Passphrase-2026"
    };
    const start = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            firstName: details.firstName,
            lastName: details.lastName,
            email: details.email
        })
    });
    const challenge = (await start.json()).data;
    const originalCode = messages[0].text.match(/\b(\d{6})\b/)?.[1];
    assert.equal(await User.countDocuments({ email: details.email }), 0);

    const submitCode = (code) =>
        fetch(`${baseUrl}/api/v1/auth/register/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...details, challengeId: challenge.challengeId, code })
        });
    const wrongCode = originalCode === "999999" ? "999998" : "999999";
    assert.equal((await submitCode(wrongCode)).status, 400);

    await RegistrationChallenge.updateOne(
        { challengeId: challenge.challengeId },
        { $set: { resendAllowedAt: new Date(Date.now() - 1000) } }
    );
    const resend = await fetch(`${baseUrl}/api/v1/auth/register/resend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: challenge.challengeId })
    });
    assert.equal(resend.status, 200);
    assert.equal((await resend.json()).data.sent, true);
    const rotatedCode = messages[1].text.match(/\b(\d{6})\b/)?.[1];
    assert.notEqual(rotatedCode, originalCode);
    assert.equal((await RegistrationChallenge.findOne({ challengeId: challenge.challengeId })).attempts, 1);
    assert.equal((await submitCode(originalCode)).status, 400);

    const verified = await submitCode(rotatedCode);
    assert.equal(verified.status, 201);
    assert.equal((await submitCode(rotatedCode)).status, 400);
    assert.equal(await User.countDocuments({ email: details.email }), 1);
    assert.equal(await RegistrationChallenge.countDocuments(), 0);
});

test("registration responses do not disclose whether an email already has an account", async (t) => {
    const messages = mockEmail(t);
    const existingEmail = "already.registered@example.com";
    await User.create({
        firstName: "Existing",
        lastName: "Account",
        email: existingEmail,
        passwordHash: "unused-test-password-hash"
    });

    const postRegistration = (email) =>
        fetch(`${baseUrl}/api/v1/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                firstName: "Registration",
                lastName: "Tester",
                email
            })
        });

    const newEmailResponse = await postRegistration("new.user@example.com");
    const existingEmailResponse = await postRegistration(existingEmail);
    const newEmailBody = await newEmailResponse.json();
    const existingEmailBody = await existingEmailResponse.json();

    assert.equal(newEmailResponse.status, 202);
    assert.equal(existingEmailResponse.status, 202);
    assert.equal(newEmailBody.message, existingEmailBody.message);
    assert.deepEqual(
        Object.keys(existingEmailBody.data).sort(),
        Object.keys(newEmailBody.data).sort()
    );
    assert.match(existingEmailBody.data.challengeId, /^[a-f0-9]{64}$/);
    assert.equal(messages.length, 1);

    await RegistrationChallenge.updateOne(
        { challengeId: existingEmailBody.data.challengeId },
        { $set: { resendAllowedAt: new Date(Date.now() - 1000) } }
    );
    const decoyResend = await fetch(`${baseUrl}/api/v1/auth/register/resend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            challengeId: existingEmailBody.data.challengeId
        })
    });
    assert.equal(decoyResend.status, 200);
    assert.equal((await decoyResend.json()).data.sent, true);
    assert.equal(messages.length, 1);

    const decoyVerification = await fetch(
        `${baseUrl}/api/v1/auth/register/verify`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                challengeId: existingEmailBody.data.challengeId,
                email: existingEmail,
                code: "000000",
                firstName: "Registration",
                lastName: "Tester",
                password: "A-Long-Unique-Passphrase-2026"
            })
        }
    );
    assert.equal(decoyVerification.status, 400);
    assert.equal(
        (await decoyVerification.json()).error.code,
        "INVALID_REGISTRATION_CODE"
    );
    assert.equal(await User.countDocuments({ email: existingEmail }), 1);
});

test("signup verification locks after five incorrect codes without creating an account", async (t) => {
    const messages = mockEmail(t);
    const email = "locked.code@example.com";
    const start = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            firstName: "Locked",
            lastName: "Code",
            email
        })
    });
    const challenge = (await start.json()).data;
    const validCode = messages[0].text.match(/\b(\d{6})\b/)?.[1];
    const wrongCode = validCode === "999999" ? "999998" : "999999";

    for (let attempt = 0; attempt < 5; attempt += 1) {
        const response = await fetch(
            `${baseUrl}/api/v1/auth/register/verify`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    challengeId: challenge.challengeId,
                    email,
                    code: wrongCode,
                    firstName: "Locked",
                    lastName: "Code",
                    password: "A-Long-Unique-Passphrase-2026"
                })
            }
        );
        assert.equal(response.status, 400);
    }

    const locked = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: "Locked", lastName: "Code", email })
    });
    assert.equal(locked.status, 429);
    assert.equal(await User.countDocuments({ email }), 0);
});

test("Google sign-in verifies claims, uses the stable subject, and refuses silent email linking", async (t) => {
    const messages = mockEmail(t);
    const googleClaims = {
        sub: "google-subject-001",
        email: "google.user@example.com",
        email_verified: true,
        given_name: "Google",
        family_name: "User"
    };
    t.mock.method(OAuth2Client.prototype, "verifyIdToken", async ({ audience }) => {
        assert.equal(audience, "test-google-client-id");
        return { getPayload: () => googleClaims };
    });

    let cookie = "";
    const post = (path, body, headers = {}) =>
        fetch(`${baseUrl}/api/v1/auth/${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...headers },
            body: JSON.stringify(body)
        });
    const exchange = (headers = {}) => post("google", { credential: "g".repeat(180) }, headers);
    const signIn = async () => {
        const challenge = await post("google/challenge", {}, cookie ? { Cookie: cookie } : {});
        assert.equal(challenge.status, 200);
        cookie = challenge.headers.get("set-cookie").split(";")[0];
        googleClaims.nonce = (await challenge.json()).data.nonce;
        assert.equal((await exchange()).status, 401);
        return exchange({ Cookie: cookie });
    };
    const pendingSignup = await signIn();
    assert.equal(pendingSignup.status, 202);
    assert.equal(await User.countDocuments(), 0);
    assert.equal(await Session.countDocuments(), 0);
    const verification = (await pendingSignup.json()).data.verification;
    assert.ok(verification.challengeId);
    assert.equal(verification.email, googleClaims.email);
    const registrationCode = messages[0].text.match(/\b(\d{6})\b/)?.[1];
    assert.ok(registrationCode);

    const first = await post(
        "register/verify",
        {
            challengeId: verification.challengeId,
            email: verification.email,
            code: registrationCode
        },
        { Cookie: cookie }
    );
    assert.equal(first.status, 201);
    assert.equal(first.headers.has("set-cookie"), true);
    const firstBody = await first.json();
    assert.equal(await User.countDocuments(), 1);
    assert.equal(await Session.countDocuments(), 1);
    const second = await signIn();
    const secondBody = await second.json();

    assert.equal(firstBody.data.user.hasPassword, false);
    assert.equal(firstBody.data.user.emailVerified, true);
    assert.equal(second.status, 200);
    assert.equal(secondBody.data.user.id, firstBody.data.user.id);
    assert.equal(await User.countDocuments({ email: googleClaims.email }), 1);
    assert.equal(
        (
            await post("login", {
                email: googleClaims.email,
                password: "A-Long-Password-That-Was-Not-Set"
            })
        ).status,
        401
    );
    const passwordChangeCode = await post(
        "change-password/code",
        {},
        { Authorization: `Bearer ${secondBody.data.accessToken}` }
    );
    assert.equal(passwordChangeCode.status, 400);

    assert.equal((await post("forgot-password", { email: googleClaims.email })).status, 200);
    assert.equal(messages.length, 1);
    assert.equal((await post("password/setup", {})).status, 401);
    const setup = await post("password/setup", {}, {
        Authorization: `Bearer ${secondBody.data.accessToken}`
    });
    assert.equal(setup.status, 200);
    assert.match(messages[1].subject, /Set your Ascendra password/);
    const token = messages[1].text.match(/token=([a-f0-9]{64})/)[1];
    const newPassword = "A-New-Ascendra-Passphrase";
    assert.equal((await post("reset-password", { token, newPassword })).status, 200);
    assert.equal(await Session.countDocuments({ isActive: true }), 0);
    assert.equal((await post("reset-password", { token, newPassword })).status, 400);
    assert.equal((await post("login", { email: googleClaims.email, password: newPassword })).status, 200);
    assert.equal((await signIn()).status, 200, "adding a password should preserve Google sign-in");

    const existingEmail = "existing.local@example.com";
    await User.create({
        firstName: "Existing",
        lastName: "Local",
        email: existingEmail,
        passwordHash: "not-used-by-this-test"
    });
    googleClaims.email = existingEmail;
    googleClaims.sub = "different-google-subject";
    const collision = await signIn();
    assert.equal(collision.status, 409);
    assert.equal(await User.countDocuments({ email: existingEmail }), 1);
    assert.equal(await User.findOne({ email: existingEmail }).select("+googleSubject").then((user) => user.googleSubject), undefined);

    googleClaims.email_verified = false;
    const unverified = await signIn();
    assert.equal(unverified.status, 401);
    assert.equal(await User.countDocuments(), 2);
});

test("validates authentication requests and rejects invalid credentials", async () => {
    const invalidRegistration = await fetch(
        `${baseUrl}/api/v1/auth/register`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                firstName: "X",
                lastName: "",
                email: "not-an-email",
                password: "short"
            })
        }
    );
    const invalidRegistrationBody = await invalidRegistration.json();

    assert.equal(invalidRegistration.status, 422);
    assert.equal(invalidRegistrationBody.error.code, "VALIDATION_ERROR");
    assert.ok(invalidRegistrationBody.error.details.length > 0);

    const invalidLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "nobody@example.com",
            password: "NoSuchPassword"
        })
    });
    const invalidLoginBody = await invalidLogin.json();

    assert.equal(invalidLogin.status, 401);
    assert.equal(invalidLoginBody.error.code, "INVALID_CREDENTIALS");
});

test("rejects a login request from an untrusted browser origin", async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Origin: "https://untrusted.example"
        },
        body: JSON.stringify({
            email: "someone@example.com",
            password: "Password123"
        })
    });
    const body = await response.json();

    assert.equal(response.status, 403);
    assert.equal(body.error.code, "UNTRUSTED_ORIGIN");
});

test("requests and consumes a password-reset token through the HTTP API", async (t) => {
    const registration = await registerAndVerify(t, {
        firstName: "Reset",
        lastName: "Tester",
        email: "reset.tester@example.com",
        password: "OriginalPassword123"
    });

    const forgotResponse = await fetch(
        `${baseUrl}/api/v1/auth/forgot-password`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: "RESET.TESTER@example.com"
            })
        }
    );
    const forgotBody = await forgotResponse.json();

    assert.equal(forgotResponse.status, 200);
    assert.match(forgotBody.message, /If an active account matches/);
    const capturedMail = registration.messages[1];
    assert.equal(capturedMail.to, "reset.tester@example.com");

    const resetToken = capturedMail.text.match(
        /https?:\/\/\S+\/reset-password\?token=([a-f0-9]{64})/
    )?.[1];
    assert.ok(resetToken);

    const resetResponse = await fetch(`${baseUrl}/api/v1/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            token: resetToken,
            newPassword: "ReplacementPassword123"
        })
    });
    const resetBody = await resetResponse.json();

    assert.equal(resetResponse.status, 200);
    assert.equal(
        resetBody.message,
        "Password reset successfully. Please log in again."
    );
    assert.equal(await Session.countDocuments({ isActive: true }), 0);

    const oldPasswordLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "reset.tester@example.com",
            password: "OriginalPassword123"
        })
    });
    const newPasswordLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "reset.tester@example.com",
            password: "ReplacementPassword123"
        })
    });

    assert.equal(oldPasswordLogin.status, 401);
    assert.equal(newPasswordLogin.status, 200);
});

test("revokes all sessions and changes the password through protected routes", async (t) => {
    const registration = await registerAndVerify(t, {
        firstName: "Session",
        lastName: "Tester",
        email: "session.tester@example.com",
        password: "OriginalPassword123"
    });
    await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: "POST",
        headers: { Cookie: registration.cookie.split(";")[0] }
    });

    const login = async () => {
        const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: "session.tester@example.com",
                password: "OriginalPassword123"
            })
        });
        return {
            response,
            body: await response.json()
        };
    };

    const firstSession = await login();
    const secondSession = await login();

    assert.equal(firstSession.response.status, 200);
    assert.equal(secondSession.response.status, 200);
    assert.equal(await Session.countDocuments({ isActive: true }), 2);

    const logoutAllResponse = await fetch(
        `${baseUrl}/api/v1/auth/logout-all`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${firstSession.body.data.accessToken}`
            }
        }
    );
    const logoutAllBody = await logoutAllResponse.json();

    assert.equal(logoutAllResponse.status, 200);
    assert.equal(logoutAllBody.data.revokedSessions, 2);
    assert.equal(await Session.countDocuments({ isActive: true }), 0);

    const currentSession = await login();
    const passwordChangeHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${currentSession.body.data.accessToken}`
    };
    const unverifiedChange = await fetch(
        `${baseUrl}/api/v1/auth/change-password`,
        {
            method: "PATCH",
            headers: passwordChangeHeaders,
            body: JSON.stringify({
                currentPassword: "OriginalPassword123",
                newPassword: "ChangedPassword123"
            })
        }
    );
    assert.equal(unverifiedChange.status, 403);

    const codeRequestResponse = await fetch(
        `${baseUrl}/api/v1/auth/change-password/code`,
        {
            method: "POST",
            headers: passwordChangeHeaders,
            body: "{}"
        }
    );
    assert.equal(codeRequestResponse.status, 200);

    const passwordChangeCode = registration.messages.at(-1)?.text
        .match(/\b(\d{6})\b/)?.[1];
    assert.ok(passwordChangeCode);

    const codeVerificationResponse = await fetch(
        `${baseUrl}/api/v1/auth/change-password/verify`,
        {
            method: "POST",
            headers: passwordChangeHeaders,
            body: JSON.stringify({ code: passwordChangeCode })
        }
    );
    assert.equal(codeVerificationResponse.status, 200);

    const changePasswordResponse = await fetch(
        `${baseUrl}/api/v1/auth/change-password`,
        {
            method: "PATCH",
            headers: passwordChangeHeaders,
            body: JSON.stringify({
                currentPassword: "OriginalPassword123",
                newPassword: "ChangedPassword123"
            })
        }
    );
    const changePasswordBody = await changePasswordResponse.json();

    assert.equal(changePasswordResponse.status, 200);
    assert.equal(
        changePasswordBody.message,
        "Password changed successfully. Please log in again."
    );
    assert.equal(await Session.countDocuments({ isActive: true }), 0);

    const oldPasswordLogin = await login();
    assert.equal(oldPasswordLogin.response.status, 401);

    const changedPasswordLogin = await fetch(
        `${baseUrl}/api/v1/auth/login`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: "session.tester@example.com",
                password: "ChangedPassword123"
            })
        }
    );
    assert.equal(changedPasswordLogin.status, 200);
});
