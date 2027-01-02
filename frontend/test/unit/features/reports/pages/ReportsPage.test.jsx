import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { ReportsPage } from "@/features/reports/pages/ReportsPage.jsx";
const mocks = vi.hoisted(() => ({
  membership: {},
  report: {},
  query: vi.fn(),
  refetch: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn()
}));
vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError }
}));
vi.mock(
  "@/features/memberships/hooks/useCurrentOrganizationMembership.js",
  () => ({ useCurrentOrganizationMembership: () => mocks.membership })
);
vi.mock("@/features/reports/hooks/useReports.js", () => ({
  useOrganizationReport: (options) => {
    mocks.query(options);
    return { ...mocks.report, refetch: mocks.refetch };
  }
}));
vi.mock("@/features/reports/components/ReportData.jsx", () => ({
  ReportData: ({ reportKey }) => <p>Saved report: {reportKey}</p>
}));
beforeEach(() => {
  mocks.membership = {
    organizationId: "org-a",
    role: "admin",
    isPending: false,
    isError: false
  };
  mocks.report = {
    data: {
      generatedAt: "2026-11-24T08:00:00Z",
      period: { months: 12 },
      overview: { totalCourses: 2 }
    },
    isPending: false,
    isError: false,
    isFetching: false
  };
  mocks.query.mockClear();
  mocks.refetch.mockClear();
  mocks.toastSuccess.mockClear();
  mocks.toastError.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const setup = (search = "") =>
  render(
    <MemoryRouter initialEntries={[`/workspace/reports${search}`]}>
      <ReportsPage />
    </MemoryRouter>
  );
describe("report workspace", () => {
  it("loads a direct report/period link and requests only that selected report", () => {
    setup("?report=coursePerformance&periodMonths=6");
    expect(
      screen.getByRole("heading", { name: "Course performance" })
    ).toBeInTheDocument();
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportKey: "coursePerformance",
        periodMonths: 6,
        refetchInterval: 60000,
        enabled: true
      })
    );
  });
  it("changes report and period through accessible controls", async () => {
    setup();
    await userEvent.selectOptions(
      screen.getByLabelText("Select report"),
      "feedback"
    );
    await userEvent.selectOptions(
      screen.getByLabelText("Reporting period"),
      "3"
    );
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.objectContaining({ reportKey: "feedback", periodMonths: 3 })
    );
  });
  it("allows pausing interval refresh and manually refreshing", async () => {
    setup();
    await userEvent.click(
      screen.getByRole("switch", { name: "Auto refresh reports" })
    );
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.objectContaining({ refetchInterval: false })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Refresh report" })
    );
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
  it("confirms CSV exports after starting the download", () => {
    const createObjectUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:report");
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    vi.spyOn(globalThis, "setTimeout").mockReturnValue(0);
    setup("?report=coursePerformance");
    fireEvent.click(screen.getByRole("button", { name: "Summary CSV" }));
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(anchorClick).toHaveBeenCalledOnce();
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Summary CSV downloaded.");
  });
  it("searches the report library without changing the fetched report", async () => {
    setup();
    await userEvent.type(
      screen.getByLabelText("Search reports"),
      "trainer performance"
    );
    const nav = screen.getByRole("navigation", {
      name: "Organization reports"
    });
    expect(
      within(nav).getByRole("button", { name: "Trainer performance" })
    ).toBeInTheDocument();
    expect(
      within(nav).queryByRole("button", { name: "Activity" })
    ).not.toBeInTheDocument();
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.objectContaining({ reportKey: "activity" })
    );
  });
  it("retains the previous snapshot on a background refresh failure", () => {
    mocks.report = {
      ...mocks.report,
      isError: true,
      error: new Error("Network interrupted")
    };
    setup();
    expect(screen.getByText(/last loaded information/i)).toBeVisible();
    expect(screen.getByText("Saved report: activity")).toBeInTheDocument();
  });
  it("prevents report requests without administrator access", () => {
    mocks.membership = { role: "trainee", organizationId: "org-a" };
    setup();
    expect(
      screen.getByText("Organization administrator access required")
    ).toBeInTheDocument();
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.objectContaining({ enabled: false })
    );
  });
  it("normalizes unsupported filters and disables PDF export until data arrives", () => {
    mocks.report = { isPending: true };
    setup("?report=unknown&periodMonths=999");
    expect(mocks.query).toHaveBeenLastCalledWith(
      expect.objectContaining({ reportKey: "activity", periodMonths: 12 })
    );
    expect(screen.getByRole("button", { name: "Export PDF" })).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: /CSV/ })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
