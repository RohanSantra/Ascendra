import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import request from "supertest";
import {
    app,
    createTestAccount,
    Notification
} from "../../helpers/accountFixture.js";
import { startTestDatabase, stopTestDatabase } from "../../helpers/database.js";

const inbox = "/api/v1/account/notifications";
let viewer;
let ownNotification;
let foreignNotification;

before(async () => {
    await startTestDatabase();
    viewer = await createTestAccount("inbox-viewer@example.test");
    const other = await createTestAccount("inbox-other@example.test");
    const draft = { scope: "account", message: "A test inbox message" };
    [ownNotification, , foreignNotification] = await Notification.create([
        {
            ...draft,
            title: "Newest",
            recipient: viewer.user._id,
            createdAt: new Date("2026-01-02")
        },
        {
            ...draft,
            title: "Older",
            recipient: viewer.user._id,
            createdAt: new Date("2026-01-01")
        },
        { ...draft, title: "Other account", recipient: other.user._id }
    ]);
});

after(stopTestDatabase);

test("the account inbox requires a session and rejects an invalid page size", async () => {
    await request(app).get(inbox).expect(401);
    await request(app)
        .get(inbox)
        .auth(viewer.accessToken, { type: "bearer" })
        .query({ limit: 0 })
        .expect(422);
});

test("the inbox paginates newest first without counting another account's notifications", async () => {
    const response = await request(app)
        .get(inbox)
        .auth(viewer.accessToken, { type: "bearer" })
        .query({ limit: 1 })
        .expect(200);
    assert.deepEqual(
        response.body.data.map(({ title }) => title),
        ["Newest"]
    );
    assert.equal(response.body.meta.total, 2);
});

test("marking a notification read changes only the signed-in account's record", async () => {
    await request(app)
        .patch(`${inbox}/${foreignNotification.id}/read`)
        .auth(viewer.accessToken, { type: "bearer" })
        .expect(404);
    await request(app)
        .patch(`${inbox}/${ownNotification.id}/read`)
        .auth(viewer.accessToken, { type: "bearer" })
        .expect(200);
    const response = await request(app)
        .get(`${inbox}/unread-count`)
        .auth(viewer.accessToken, { type: "bearer" })
        .expect(200);
    assert.equal(response.body.data.unreadCount, 1);
    assert.equal(
        (await Notification.findById(foreignNotification.id)).status,
        "unread"
    );
});
