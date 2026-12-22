import { randomBytes } from "node:crypto";

process.env.NODE_ENV = "test";
process.env.CLIENT_URL = "http://127.0.0.1:4173";
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/ascendra_test_only";
process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");
process.env.BCRYPT_SALT_ROUNDS = "4";

export const { default: app } = await import("../../src/app.js");
export const { default: Notification } =
    await import("../../src/modules/notifications/notification.model.js");
const { default: User } = await import("../../src/modules/auth/user.model.js");
const { hashPassword } = await import("../../src/modules/auth/auth.utils.js");
const { login } = await import("../../src/modules/auth/auth.service.js");

export async function createTestAccount(email) {
    const password = "TestAccountPassword123";
    const user = await User.create({
        firstName: "Test",
        lastName: "Account",
        email,
        passwordHash: await hashPassword(password)
    });
    const { accessToken } = await login({ email, password });
    return { user, accessToken };
}
