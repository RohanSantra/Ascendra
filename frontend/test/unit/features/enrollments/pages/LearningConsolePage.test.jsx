import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { LearningConsolePage } from "@/features/enrollments/pages/LearningConsolePage.jsx";
import { useAuthStore } from "@/stores/auth.store.js";

const mocks = vi.hoisted(() => ({ organizationId: "org-a", fetch: vi.fn() }));
vi.mock(
  "@/features/memberships/hooks/useCurrentOrganizationMembership.js",
  () => ({
    useCurrentOrganizationMembership: () => ({
      organizationId: mocks.organizationId
    })
  })
);
vi.mock("@/features/enrollments/api/learningHome.api.js", () => ({
  getLearningHome: (...args) => mocks.fetch(...args)
}));
vi.mock("@/features/calendar/UpcomingActivities.jsx", () => ({
  UpcomingActivities: () => <p>Upcoming activities</p>
}));
const home = (title = "Organization A training") => ({
  summary: { total: 1, active: 1, completed: 0, certificates: 0 },
  items: [
    {
      id: "enrollment",
      course: { id: "course-a", title },
      status: "in_progress",
      lastStudiedAt: "2026-11-01",
      progressAvailable: true,
      completionPercentage: 50,
      completedLessons: 1,
      totalLessons: 2,
      resumePath:
        "/workspace/study/course-a?lesson=lesson-two&resource=resource-two"
    }
  ],
  certificates: [],
  discoverable: [],
  pagination: { page: 1, total: 1, totalPages: 1 }
});
beforeEach(() => {
  mocks.organizationId = "org-a";
  mocks.fetch.mockReset();
  useAuthStore.setState({ user: { id: "learner-a" }, status: "authenticated" });
});
afterEach(cleanup);
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  const element = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LearningConsolePage />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { ...render(element()), element, client };
}
describe("LearningConsolePage", () => {
  it("shows server progress and resume links from one bounded home request", async () => {
    mocks.fetch.mockResolvedValue(home());
    setup();
    await screen.findByRole("heading", {
      name: "Your learning, all in one place"
    });
    const resume = (
      await screen.findAllByRole("link", { name: "Resume learning" })
    )[0];
    expect(resume).toHaveAttribute(
      "href",
      "/workspace/study/course-a?lesson=lesson-two&resource=resource-two"
    );
    for (const bar of screen.getAllByRole("progressbar"))
      expect(bar).toHaveAttribute("aria-valuenow", "50");
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.fetch.mock.calls[0][0]).toEqual(
      expect.objectContaining({ organizationId: "org-a", view: "all", page: 1 })
    );
  });
  it("handles an empty learning history", async () => {
    mocks.fetch.mockResolvedValue({
      ...home(),
      items: [],
      summary: { total: 0, active: 0, completed: 0, certificates: 0 }
    });
    setup();
    await screen.findByText("No courses in this view");
    expect(
      screen.queryByRole("link", { name: "Resume learning" })
    ).not.toBeInTheDocument();
  });
  it("never reuses the old organization's home while the next request loads", async () => {
    mocks.fetch.mockImplementation(({ organizationId }) =>
      organizationId === "org-a"
        ? Promise.resolve(home())
        : new Promise(() => {})
    );
    const result = setup();
    (await screen.findAllByRole("link", { name: "Resume learning" }))[0];
    mocks.organizationId = "org-b";
    result.rerender(result.element());
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    expect(
      screen.queryByText("Organization A training")
    ).not.toBeInTheDocument();
    expect(
      result.client
        .getQueryCache()
        .getAll()
        .some((query) => query.queryKey.includes("org-b"))
    ).toBe(true);
  });
});
