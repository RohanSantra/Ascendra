import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { AuditLogDetailPage } from "@/features/auditLogs/pages/AuditLogDetailPage.jsx";
import {
  getOrganizationAuditLog,
  getPlatformAuditLog
} from "@/features/auditLogs/api/auditLogs.api.js";

const mocks = vi.hoisted(() => ({
  membership: { organizationId: "bbbbbbbbbbbbbbbbbbbbbbbb" }
}));
vi.mock(
  "@/features/memberships/hooks/useCurrentOrganizationMembership.js",
  () => ({
    useCurrentOrganizationMembership: () => mocks.membership
  })
);
vi.mock("@/features/auditLogs/api/auditLogs.api.js", () => ({
  getOrganizationAuditLog: vi.fn(),
  getPlatformAuditLog: vi.fn()
}));
const id = "dddddddddddddddddddddddd";
const event = {
  id,
  scope: "organization",
  action: "course.updated",
  description: "Updated the course",
  category: "courses",
  status: "success",
  severity: "info",
  occurredAt: "2026-11-24T08:00:00Z",
  actor: { name: "Ada Trainer", role: "trainer", type: "user" },
  resource: { type: "course" },
  context: {
    actorHref: "/workspace/members/member",
    resourceName: "Named course"
  },
  changes: [{ field: "enrollment_count", before: 0, after: false }],
  metadata: { courseTitle: "Named course" },
  requestId: "request-123"
};
beforeEach(() => {
  mocks.membership = { organizationId: "bbbbbbbbbbbbbbbbbbbbbbbb" };
  getOrganizationAuditLog.mockReset().mockResolvedValue(event);
  getPlatformAuditLog.mockReset().mockResolvedValue(event);
});
afterEach(cleanup);
function setup({ platform = false, eventId = id } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/events/${eventId}`]}>
        <Routes>
          <Route
            path="/events/:auditLogId"
            element={<AuditLogDetailPage platform={platform} />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
describe("audit event detail", () => {
  it("shows readable context without duplicate actor labels and preserves zero/false changes", async () => {
    setup();
    expect(await screen.findByText("Ada Trainer")).toBeInTheDocument();
    expect(screen.getAllByText("Ada Trainer")).toHaveLength(1);
    expect(screen.getAllByText("Named course")).toHaveLength(2);
    expect(screen.getByText("0", { selector: "pre" })).toBeInTheDocument();
    expect(screen.getByText("false", { selector: "pre" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View member history" })
    ).toHaveAttribute("href", "/workspace/members/member");
    expect(screen.getByText("Course Title")).toBeInTheDocument();
  });
  it("keeps identifiers in an accessible secondary panel", async () => {
    setup();
    await screen.findByText("Ada Trainer");
    expect(screen.queryByText("request-123")).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "View technical details" })
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("request-123")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("handles legacy change entries and empty metadata without crashing", async () => {
    getOrganizationAuditLog.mockResolvedValue({
      ...event,
      actor: null,
      metadata: {},
      changes: [
        null,
        "legacy change",
        { field: "title", before: null, after: "" }
      ]
    });
    setup();
    expect(
      await screen.findByText("Actor name unavailable")
    ).toBeInTheDocument();
    expect(
      screen.getByText("No additional event metadata was recorded.")
    ).toBeInTheDocument();
    expect(screen.getByText("legacy change")).toBeInTheDocument();
    expect(screen.getByText("Empty value")).toBeInTheDocument();
  });
  it("uses the platform endpoint without organization context", async () => {
    mocks.membership = { organizationId: null };
    setup({ platform: true });
    await screen.findByText("Ada Trainer");
    expect(getPlatformAuditLog).toHaveBeenCalledWith(id);
    expect(getOrganizationAuditLog).not.toHaveBeenCalled();
  });
  it("rejects invalid links without sending a request", () => {
    setup({ eventId: "invalid" });
    expect(screen.getByText("Invalid audit event link")).toBeInTheDocument();
    expect(getOrganizationAuditLog).not.toHaveBeenCalled();
  });
  it("waits for organization context instead of showing a selection warning", () => {
    mocks.membership = { organizationId: null, isPending: true };
    setup();
    expect(
      screen.getByText("Checking organization access...")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Organization context unavailable")
    ).not.toBeInTheDocument();
    expect(getOrganizationAuditLog).not.toHaveBeenCalled();
  });
  it("provides a retry when loading an event fails", async () => {
    getOrganizationAuditLog.mockRejectedValueOnce(
      new Error("Event could not be loaded")
    );
    setup();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The information didn’t load. Please try again."
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ada Trainer")).toBeInTheDocument();
  });
});
