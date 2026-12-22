import { cleanup, renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNavigationBadgeData } from "@/features/navigation/hooks/useNavigationBadgeData.js";
import {
  getOrganizationDashboard,
  getPlatformDashboard
} from "@/features/dashboards/api/dashboards.api.js";
import { getNavigationTotal } from "@/features/navigation/api/workspaceSearch.api.js";
vi.mock("@/features/dashboards/api/dashboards.api.js", () => ({
  getOrganizationDashboard: vi.fn(),
  getPlatformDashboard: vi.fn(),
  getOrganizationDashboardReport: vi.fn()
}));
vi.mock("@/features/navigation/api/workspaceSearch.api.js", () => ({
  getNavigationTotal: vi.fn()
}));
vi.mock("@/features/notifications/hooks/useNotifications.js", () => ({
  useUnreadNotificationCount: (_org, { enabled }) => ({
    data: 2,
    isSuccess: enabled,
    isError: false
  })
}));
const org = "aaaaaaaaaaaaaaaaaaaaaaaa";
const clients = [];
function mount(overrides = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  clients.push(client);
  const access = {
    authenticated: true,
    userId: "user",
    organizationId: org,
    role: "admin",
    isPlatformWorkspace: false,
    scope: "user:org:admin",
    memberships: [],
    ...overrides
  };
  const result = renderHook(() => useNavigationBadgeData(access), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
  });
  return { ...result, client };
}
beforeEach(() => {
  vi.resetAllMocks();
  getNavigationTotal.mockResolvedValue(4);
});
afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
});
describe("live navigation badges and access", () => {
  it("refreshes an administrator's shared overview after a successful mutation", async () => {
    let total = 6;
    getOrganizationDashboard.mockImplementation(async () => ({
      courses: { total },
      memberships: { byRoleAndStatus: { admin: { approved: 1, pending: 0 } } }
    }));
    const { result, client } = mount();
    await waitFor(() =>
      expect(result.current["/workspace/courses"]?.value).toBe(6)
    );
    total = 7;
    await act(async () => {
      await client
        .getMutationCache()
        .build(client, { mutationFn: async () => ({ saved: true }) })
        .execute({ organizationId: org });
    });
    await waitFor(() =>
      expect(result.current["/workspace/courses"]?.value).toBe(7)
    );
    expect(getOrganizationDashboard).toHaveBeenCalledTimes(2);
  });
  it("does not request organisation or platform aggregates for pending personal accounts", () => {
    const { result } = mount({
      organizationId: null,
      role: null,
      scope: "user:account",
      memberships: [
        { status: "pending", endedAt: null, organization: { status: "active" } }
      ]
    });
    expect(getOrganizationDashboard).not.toHaveBeenCalled();
    expect(getPlatformDashboard).not.toHaveBeenCalled();
    expect(getNavigationTotal).not.toHaveBeenCalled();
    expect(result.current["/workspace/journey"]).toMatchObject({
      value: 1,
      attention: true
    });
  });
  it("restricts trainer reads to their scoped courses and evidence", async () => {
    const { result } = mount({ role: "trainer", scope: "user:org:trainer" });
    await waitFor(() =>
      expect(result.current["/workspace/competency-evidence"]?.value).toBe(4)
    );
    expect(
      getNavigationTotal.mock.calls
        .map(([argument]) => argument.endpoint)
        .sort()
    ).toEqual(["/courses", "/evidence"]);
    expect(
      getNavigationTotal.mock.calls.every(
        ([argument]) => argument.organizationId === org
      )
    ).toBe(true);
    expect(getOrganizationDashboard).not.toHaveBeenCalled();
    expect(getPlatformDashboard).not.toHaveBeenCalled();
  });
  it("omits a failed count while keeping independently loaded counts", async () => {
    getNavigationTotal.mockImplementation(async ({ endpoint }) => {
      if (endpoint === "/courses") throw new Error("Unavailable");
      return 5;
    });
    const { result } = mount({ role: "trainer", scope: "user:org:trainer" });
    await waitFor(() =>
      expect(result.current["/workspace/competency-evidence"]?.value).toBe(5)
    );
    expect(result.current["/workspace/courses"]).toBeUndefined();
  });
});
