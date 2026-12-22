import { describe, it, expect } from "vitest";
import { notificationDestination } from "@/features/notifications/notificationDestination.js";
describe("notification destinations", () => {
  it.each([
    "/learn/discover",
    "/learn/courses/123",
    "/workspace/calendar",
    "/workspace/support?scope=platform"
  ])("accepts an internal destination %s", (path) => {
    expect(notificationDestination({ metadata: { path } })).toBe(path);
  });
  it.each([
    "https://example.com",
    "//example.com",
    "/workspace\\example.com",
    "/learn//example.com",
    "/learning",
    "javascript:alert(1)"
  ])("rejects an unsafe destination %s", (path) => {
    expect(notificationDestination({ metadata: { path } })).toBeNull();
  });
});
