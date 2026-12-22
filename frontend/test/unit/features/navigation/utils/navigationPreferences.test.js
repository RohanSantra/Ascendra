import { beforeEach, describe, expect, it } from "vitest";
import {
  readNavigationPreferences,
  saveNavigationPreferences
} from "@/features/navigation/utils/navigationPreferences.js";
beforeEach(() => localStorage.clear());
describe("private navigation shortcut preferences", () => {
  const allowed = ["/workspace/courses", "/workspace/calendar"];
  it("isolates account/organisation scopes and stores only shortcut collections", () => {
    saveNavigationPreferences("account-one:org-a", {
      recent: allowed,
      pinned: [allowed[0]],
      search: "private name",
      records: ["secret"]
    });
    expect(readNavigationPreferences("account-one:org-a", allowed)).toEqual({
      recent: allowed,
      pinned: [allowed[0]]
    });
    expect(readNavigationPreferences("account-one:org-b", allowed)).toEqual({
      recent: [],
      pinned: []
    });
    expect(readNavigationPreferences("account-two:org-a", allowed)).toEqual({
      recent: [],
      pinned: []
    });
    expect(Object.values(localStorage).join(" ")).not.toContain("private name");
  });
  it("removes disallowed, duplicate and stale page paths on read", () => {
    saveNavigationPreferences("scope", {
      recent: [
        allowed[0],
        allowed[0],
        "https://other.test",
        "/workspace/members/aaaaaaaaaaaaaaaaaaaaaaaa"
      ],
      pinned: ["/workspace/platform-users", allowed[1]]
    });
    expect(readNavigationPreferences("scope", allowed)).toEqual({
      recent: [allowed[0]],
      pinned: [allowed[1]]
    });
  });
  it("recovers from invalid browser storage without blocking navigation", () => {
    localStorage.setItem("ascendra:navigation:v1:scope", "broken json");
    expect(readNavigationPreferences("scope", allowed)).toEqual({
      recent: [],
      pinned: []
    });
  });
});
