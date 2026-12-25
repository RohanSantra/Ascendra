import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApplicantReviewPage } from "@/features/memberships/pages/ApplicantReviewPage.jsx";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import {
  useApproveOrganizationMembership,
  usePendingMembershipReview,
  useRejectOrganizationMembership,
  useRequestMembershipCorrection
} from "@/features/memberships/hooks/useMyMemberships.js";

vi.mock(
  "@/features/memberships/hooks/useCurrentOrganizationMembership.js",
  () => ({
    useCurrentOrganizationMembership: vi.fn()
  })
);

vi.mock("@/features/memberships/hooks/useMyMemberships.js", () => ({
  useApproveOrganizationMembership: vi.fn(),
  usePendingMembershipReview: vi.fn(),
  useRejectOrganizationMembership: vi.fn(),
  useRequestMembershipCorrection: vi.fn()
}));

const baseReview = {
  membership: {
    id: "aaaaaaaaaaaaaaaaaaaaaaaa",
    role: "trainee",
    status: "pending",
    submittedAt: "2026-10-03T08:00:00.000Z"
  },
  applicant: {
    id: "bbbbbbbbbbbbbbbbbbbbbbbb",
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.test",
    phone: null,
    profileImage: null
  },
  professionalProfile: {
    headline: "Aspiring analyst",
    bio: "Applicant summary",
    qualifications: [{ title: "BSc", institution: "University", year: 2022 }],
    experience: [],
    skills: ["Research"],
    interests: ["Data science"]
  },
  trainerProfile: null,
  documents: [],
  history: []
};

function renderPage() {
  return render(
    <MemoryRouter
      initialEntries={[
        `/workspace/membership-requests/${baseReview.membership.id}`
      ]}
    >
      <Routes>
        <Route
          path="/workspace/membership-requests/:membershipId"
          element={<ApplicantReviewPage />}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("ApplicantReviewPage", () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    useCurrentOrganizationMembership.mockReturnValue({
      membership: { role: "admin" },
      organizationId: "cccccccccccccccccccccccc",
      isPending: false,
      isError: false,
      refetch: vi.fn()
    });
    usePendingMembershipReview.mockReturnValue({
      data: baseReview,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: vi.fn()
    });
    useApproveOrganizationMembership.mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn()
    });
    useRejectOrganizationMembership.mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn()
    });
    useRequestMembershipCorrection.mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn()
    });
  });

  it("shows trainee education, profile interests, shared documents, and feedback history", () => {
    renderPage();

    expect(screen.getByText("Pending review")).toBeInTheDocument();
    expect(screen.getByText("trainee")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Education" })
    ).toBeInTheDocument();
    expect(screen.getByText("Data science")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Application answers and notes" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Review history and feedback" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Competencies" })
    ).not.toBeInTheDocument();
  });

  it("shows trainer-specific competencies and qualifications", () => {
    usePendingMembershipReview.mockReturnValue({
      data: {
        ...baseReview,
        membership: { ...baseReview.membership, role: "trainer" },
        trainerProfile: {
          professionalDetails: {
            headline: "Trainer for early-career analysts",
            bio: "Trainer summary",
            specialization: "Mathematics",
            currentDesignation: "Lead trainer"
          },
          experience: { industryYears: 8, teachingYears: 5 },
          competencies: [{ name: "Facilitation", level: "advanced" }],
          skills: [{ name: "Mentoring", verified: true }]
        }
      },
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: vi.fn()
    });

    renderPage();

    expect(
      screen.getByRole("heading", { name: "Trainer qualifications" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Competencies", level: 2 })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Trainer for early-career analysts")
    ).toBeInTheDocument();
    expect(screen.getByText("Facilitation")).toBeInTheDocument();
    expect(screen.getByText("5 years")).toBeInTheDocument();
  });

  it("does not load applicant data or show review actions to non-admins", () => {
    useCurrentOrganizationMembership.mockReturnValue({
      membership: { role: "trainee" },
      organizationId: "cccccccccccccccccccccccc",
      isPending: false,
      isError: false,
      refetch: vi.fn()
    });

    renderPage();

    expect(
      screen.getByText(
        "Select an organization where you are an approved administrator to review applicants."
      )
    ).toBeInTheDocument();
    expect(usePendingMembershipReview).toHaveBeenCalledWith({
      organizationId: "cccccccccccccccccccccccc",
      membershipId: baseReview.membership.id,
      enabled: false
    });
    expect(
      screen.queryByRole("button", { name: "Approve membership" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Request corrections" })
    ).not.toBeInTheDocument();
  });

  it("lets organization admins send correction feedback without a decision transition", async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    useRequestMembershipCorrection.mockReturnValue({
      isPending: false,
      mutateAsync
    });

    renderPage();
    fireEvent.click(
      screen.getByRole("button", { name: /request corrections/i })
    );
    fireEvent.change(screen.getByLabelText("Corrections needed"), {
      target: { value: "Please add your education institution." }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Send correction request" })
    );

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        organizationId: "cccccccccccccccccccccccc",
        membershipId: baseReview.membership.id,
        feedback: "Please add your education institution."
      })
    );
  });

  it("submits approval scoped to the selected organization and pending request", async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    useApproveOrganizationMembership.mockReturnValue({
      isPending: false,
      mutateAsync
    });

    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Approve membership" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        organizationId: "cccccccccccccccccccccccc",
        membershipId: baseReview.membership.id
      })
    );
  });

  it("submits rejection with a reason and the selected organization scope", async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    useRejectOrganizationMembership.mockReturnValue({
      isPending: false,
      mutateAsync
    });

    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.change(screen.getByLabelText("Reason for rejection"), {
      target: { value: "The application does not meet the requirements." }
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm rejection" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        organizationId: "cccccccccccccccccccccccc",
        membershipId: baseReview.membership.id,
        reason: "The application does not meet the requirements."
      })
    );
  });
});
