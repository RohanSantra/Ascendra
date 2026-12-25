import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";

process.env.CLIENT_URL ||= "http://localhost:3000";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/ascendra_test";
process.env.JWT_ACCESS_SECRET ||= "test-access-secret";
process.env.JWT_REFRESH_SECRET ||= "test-refresh-secret";
process.env.SMTP_HOST = "smtp.example.com";
process.env.SMTP_PORT = "587";
process.env.SMTP_SECURE = "false";
process.env.EMAIL_FROM = "Ascendra <no-reply@example.com>";

const { default: NotificationDelivery } =
    await import("../../../../src/modules/notifications/delivery/notificationDelivery.model.js");
const { default: Notification } =
    await import("../../../../src/modules/notifications/notification.model.js");
const { NotificationPreference } =
    await import("../../../../src/modules/notifications/account/notificationPreference.model.js");
const { default: User } =
    await import("../../../../src/modules/auth/user.model.js");
const { processNotificationOutbox } =
    await import("../../../../src/modules/notifications/delivery/notificationDelivery.service.js");

const query = (value) => ({
    select() {
        return this;
    },
    lean() {
        return Promise.resolve(value);
    }
});

test("outbox email is addressed to the active recipient and matches in-app copy", async (t) => {
    const delivery = {
        _id: "delivery-1",
        eventKey: "membership:1:approved",
        recipient: "user-1",
        org: null,
        category: "learning",
        title: "Membership approved",
        message: "Your organization membership is now approved.",
        path: "/workspace/memberships",
        sendEmail: true,
        critical: false,
        emailStatus: "pending",
        finished: false,
        attempts: 0,
        inAppDeliveredAt: null
    };
    const user = {
        _id: "user-1",
        email: "alex@example.test",
        firstName: "Alex",
        status: "active"
    };
    let claimCount = 0;
    let inAppRecord;
    let sentEmail;
    let selectedUserFields;

    t.mock.method(NotificationDelivery, "findOneAndUpdate", () => ({
        lean: async () => (claimCount++ === 0 ? delivery : null)
    }));
    t.mock.method(NotificationDelivery, "updateOne", async () => ({}));
    t.mock.method(NotificationPreference, "findOne", () => query(null));
    t.mock.method(User, "findById", () => ({
        select(fields) {
            selectedUserFields = fields;
            return this;
        },
        lean: async () => user
    }));
    t.mock.method(Notification, "updateOne", async (_filter, update) => {
        inAppRecord = update.$setOnInsert;
        return {};
    });
    t.mock.method(nodemailer, "createTransport", () => ({
        sendMail: async (mail) => {
            sentEmail = mail;
            return { accepted: [mail.to] };
        }
    }));

    assert.deepEqual(await processNotificationOutbox({ limit: 1 }), {
        processed: 1
    });
    assert.match(selectedUserFields, /firstName/);
    assert.equal(sentEmail.to, user.email);
    assert.equal(sentEmail.subject, inAppRecord.title);
    assert.match(sentEmail.text, /Hello Alex,/);
    assert.equal(inAppRecord.message, delivery.message);
    assert.deepEqual(inAppRecord.metadata, { path: delivery.path });
});
