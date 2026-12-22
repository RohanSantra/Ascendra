import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PlatformDashboardPage } from "@/features/dashboards/pages/PlatformDashboardPage.jsx";
import { usePlatformDashboard } from "@/features/reports/hooks/useReports.js";

vi.mock("@/features/reports/hooks/useReports.js", () => ({
  usePlatformDashboard: vi.fn()
}));
vi.mock("@/stores/workspaceScope.store.js", () => ({
  useWorkspaceScope: () => ({ isPlatformAdmin: true })
}));
vi.mock("@/features/platform/PlatformAttention.jsx", () => ({
  PlatformAttention: () => null
}));
vi.mock("@/features/platform/OperationsSummary.jsx", () => ({
  OperationsSummary: () => null
}));
vi.mock("recharts", () => {
  const Container = ({ children }) => <div>{children}</div>;
  const Empty = () => null;
  return {
    ResponsiveContainer: Container,
    AreaChart: Container,
    BarChart: Container,
    PieChart: Container,
    Area: Empty,
    Bar: Empty,
    CartesianGrid: Empty,
    Cell: Empty,
    Pie: Empty,
    Tooltip: Empty,
    XAxis: Empty,
    YAxis: Empty
  };
});

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderDashboard(lifecycle) {
  usePlatformDashboard.mockReturnValue({
    data: { organizations: { lifecycle } },
    isPending: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn()
  });
  return render(<PlatformDashboardPage />);
}

describe("platform dashboard lifecycle panel", () => {
  it("renders the snapshot as JSX with real totals and distribution", () => {
    renderDashboard({ active: 5, pending: 3 });
    expect(screen.getByText("Organisation status")).toBeInTheDocument();
    expect(screen.getByText("Lifecycle snapshot")).toBeInTheDocument();
    expect(screen.getByText("Total organisations")).toBeInTheDocument();
    expect(screen.getByText("2 statuses")).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: "Organisation lifecycle distribution across 2 statuses"
      })
    ).toBeInTheDocument();
    expect(screen.getByText("62.5%")).toBeInTheDocument();
    expect(screen.getByText("37.5%")).toBeInTheDocument();
  });

  it.each([undefined, {}, { active: 0, pending: 0 }])(
    "renders the empty snapshot safely for %j",
    (values) => {
      renderDashboard(values);
      expect(
        screen.getByText(
          "Lifecycle totals will appear when organisation records are available."
        )
      ).toBeInTheDocument();
    }
  );
});
