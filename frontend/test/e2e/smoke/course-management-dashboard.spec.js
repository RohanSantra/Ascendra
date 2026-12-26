import {
  test,
  expect,
  envelope,
  mockWorkspace,
  organizationId
} from "../fixtures/auth.fixture.js";

const courseCounts = {
  draft: 129,
  published: 2,
  ongoing: 14,
  completed: 3
};

for (const role of ["admin", "trainer"]) {
  test(`${role} course dashboard uses tenant-scoped server totals`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockWorkspace(page, { role });
    const requests = [];
    await page.route("**/api/v1/courses?*", async (route) => {
      const requestUrl = new URL(route.request().url());
      const status = requestUrl.searchParams.get("status");
      requests.push({
        organizationId: route.request().headers()["x-organization-id"],
        status,
        limit: requestUrl.searchParams.get("limit")
      });
      const items = status
        ? [{ id: `${status}-course`, title: `${status} course`, status }]
        : Array.from({ length: 5 }, (_, index) => ({
            id: `recent-course-${index}`,
            title: `Recent course ${index + 1}`,
            status: "published"
          }));
      const total = status ? courseCounts[status] : 148;

      await route.fulfill({
        json: envelope(items, {
          pagination: {
            page: 1,
            limit: Number(requestUrl.searchParams.get("limit")),
            total,
            totalPages: Math.ceil(
              total / Number(requestUrl.searchParams.get("limit"))
            )
          }
        })
      });
    });

    await page.goto("/workspace/course-management");
    await expect(
      page.getByRole("heading", { name: "Course overview", exact: true })
    ).toBeVisible();

    const statusLabels = {
      draft: "Draft",
      published: "Published",
      ongoing: "In progress",
      completed: "Completed"
    };
    for (const [status, count] of Object.entries(courseCounts)) {
      const card = page.locator(".stat-card").filter({
        has: page.getByText(statusLabels[status], { exact: true })
      });
      await expect(card).toContainText(String(count));
    }

    await expect(
      page.getByRole("link", { name: "View all 148 courses" })
    ).toBeVisible();
    await expect(
      page.getByText("Recent course 5", { exact: true })
    ).toBeVisible();
    expect(
      requests.every((request) => request.organizationId === organizationId)
    ).toBe(true);
    const statusRequests = requests.filter((request) => request.status);
    expect(statusRequests.map((request) => request.status).sort()).toEqual(
      Object.keys(courseCounts).sort()
    );
    expect(statusRequests.every((request) => request.limit === "1")).toBe(true);
  });
}
