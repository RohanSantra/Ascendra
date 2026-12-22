import { describe, expect, it } from "vitest";
import { getAuthContext } from "@/features/auth/utils/authContext.js";
import { getSafeAuthDestination } from "@/features/auth/utils/authRedirect.js";
describe("authentication context", () => {
  it("preserves a supported onboarding path separately from protected destinations", () => {
    expect(getAuthContext({ search: "?path=organization" })).toMatchObject({
      from: null,
      path: "organization",
      pathSearch: "?path=organization",
      state: { from: null }
    });
  });
  it("preserves a safe protected destination and drops journey intent", () => {
    const result = getAuthContext({
      search: "",
      state: {
        intent: "individual",
        from: "/workspace/study/course?lesson=one#notes"
      }
    });
    expect(result.from).toEqual({
      pathname: "/workspace/study/course",
      search: "?lesson=one",
      hash: "#notes"
    });
    expect(result.state).not.toHaveProperty("intent");
  });
  it.each([
    "https://evil.test/workspace",
    "//evil.test/workspace",
    "/\\evil.test/workspace",
    "/workspace/../sign-in",
    "/workspace\n/evil",
    "/sign-in",
    "/workspaceish"
  ])("rejects unsafe or unsupported destination %s", (destination) => {
    expect(getSafeAuthDestination(destination)).toBeNull();
    expect(
      getAuthContext({
        search: "?path=individual",
        state: { from: destination }
      }).from
    ).toBeNull();
  });
});
