import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import {
  clearTestDatabase,
  startTestDatabase,
  stopTestDatabase
} from "../../helpers/database.js";
import Notification from "../../../src/modules/notifications/notification.model.js";
import {
  getUnreadNotificationCount
} from "../../../src/modules/notifications/notification.service.js";

before(async () => {
  await startTestDatabase();
});

beforeEach(async () => {
  await clearTestDatabase();
});

after(async () => {
  await stopTestDatabase();
});

test("unread count excludes expired records and includes future, null, and missing expiry", async () => {
  const orgId = new mongoose.Types.ObjectId();
  const recipientId = new mongoose.Types.ObjectId();
  const otherOrgId = new mongoose.Types.ObjectId();
  const otherRecipientId = new mongoose.Types.ObjectId();
  const now = Date.now();

  await Notification.collection.insertMany([
    {
      org: orgId,
      recipient: recipientId,
      status: "unread",
      expiresAt: new Date(now - 60_000)
    },
    {
      org: orgId,
      recipient: recipientId,
      status: "unread",
      expiresAt: new Date(now + 60_000)
    },
    {
      org: orgId,
      recipient: recipientId,
      status: "unread",
      expiresAt: null
    },
    {
      org: orgId,
      recipient: recipientId,
      status: "unread"
    },
    {
      org: orgId,
      recipient: recipientId,
      status: "read",
      expiresAt: new Date(now + 60_000)
    },
    {
      org: orgId,
      recipient: otherRecipientId,
      status: "unread",
      expiresAt: new Date(now + 60_000)
    },
    {
      org: otherOrgId,
      recipient: recipientId,
      status: "unread",
      expiresAt: new Date(now + 60_000)
    }
  ]);

  const unreadCount = await getUnreadNotificationCount({
    orgId: String(orgId),
    userId: String(recipientId)
  });

  assert.equal(unreadCount, 3);
});
