import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CandidateMatchDetails,
  ScoreBreakdown
} from "@/features/matching/components/CandidateMatchDetails.jsx";

vi.mock("@/components/shared/MemberIdentity.jsx", () => ({
  MemberIdentity: ({ member }) => <span>{member?.firstName ?? "Trainer"}</span>
}));

afterEach(cleanup);

describe("Recorded candidate scoring", () => {
  it("distinguishes zero scores, inapplicable factors and missing weights", () => {
    render(
      <ScoreBreakdown
        breakdown={{ competency: 0, skills: 0.75, qualification: null }}
        weights={{ competency: 0, skills: 0.5 }}
      />
    );
    expect(
      screen.getByRole("progressbar", { name: "Competencies score" })
    ).toHaveAttribute("aria-valuenow", "0");
    expect(
      screen.getByRole("progressbar", { name: "Skills score" })
    ).toHaveAttribute("aria-valuenow", "75");
    expect(
      screen.queryByRole("progressbar", { name: "Qualifications score" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Not applicable")).toBeInTheDocument();
    expect(screen.getByText("Not recorded")).toBeInTheDocument();
  });

  it("explains historical scores without inventing missing legacy data", () => {
    render(
      <CandidateMatchDetails
        result={{ rank: 1, score: 0.544, tier: "partial" }}
        historical
      />
    );
    expect(screen.getByText("54.4%")).toBeInTheDocument();
    expect(
      screen.getByText("No scoring breakdown was recorded.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("No explanation was recorded for this candidate.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Recorded match thresholds")
    ).not.toBeInTheDocument();
  });

  it("preserves gap evidence of zero and the recorded eligibility flags", () => {
    render(
      <CandidateMatchDetails
        result={{
          rank: 2,
          score: 0.4,
          tier: "none",
          provisional: true,
          atCapacity: true,
          failedMustHave: ["experience:minimum"],
          explanation: ["More practical experience is required."],
          gaps: [
            {
              category: "experience",
              label: "Industry experience",
              have: 0,
              need: "3 years",
              mustHave: true,
              suggestion: "Complete supervised work."
            }
          ]
        }}
      />
    );
    expect(screen.getByText("0", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("3 years")).toBeInTheDocument();
    expect(screen.getByText("1 mandatory gap")).toBeInTheDocument();
    expect(screen.getByText("Provisional evidence")).toBeInTheDocument();
    expect(screen.getByText("At capacity")).toBeInTheDocument();
    expect(screen.getByText("Complete supervised work.")).toBeInTheDocument();
  });
});
