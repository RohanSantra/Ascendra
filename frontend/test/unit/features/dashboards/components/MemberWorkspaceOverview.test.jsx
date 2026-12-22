import { render, screen, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { MemberWorkspaceOverview } from "@/features/dashboards/components/MemberWorkspaceOverview.jsx";

afterEach(cleanup);
describe("Member workspace overview", () => {
  it.each([
    ["trainer", "Open my trainer profile", "/workspace/trainer-profiles"],
    ["trainee", "Open learning progress", "/workspace/learning-progress"],
    [null, "Explore organisations", "/workspace/apply?path=individual"]
  ])("provides an actionable overview for %s", (role, label, path) => {
    render(
      <MemoryRouter>
        <MemberWorkspaceOverview role={role} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: label })).toHaveAttribute(
      "href",
      path
    );
    expect(
      screen.queryByText(
        "Select an organization where you have an approved administrator membership."
      )
    ).not.toBeInTheDocument();
  });

  it("shows trainer-scoped courses and pending evidence", () => {
    render(
      <MemoryRouter>
        <MemberWorkspaceOverview
          role="trainer"
          trainerCourses={{
            data: {
              items: [
                {
                  id: "course-1",
                  title: "Workplace Safety",
                  status: "published"
                }
              ],
              pagination: { total: 1 }
            }
          }}
          pendingTrainerEvidence={{
            data: { pagination: { total: 2 } }
          }}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", { name: "Trainer dashboard" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Workplace Safety" })
    ).toHaveAttribute("href", "/workspace/courses/course-1");
    expect(
      within(
        screen.getByText("Submissions awaiting verification").parentElement
      ).getByText("2")
    ).toBeInTheDocument();
  });

  it("shows the trainee's enrollments and explains self-enrollment through the catalogue", () => {
    render(
      <MemoryRouter>
        <MemberWorkspaceOverview
          role="trainee"
          traineeEnrollments={{
            data: {
              items: [
                {
                  id: "enrollment-1",
                  course: { title: "Workplace Safety" },
                  status: "in_progress"
                }
              ],
              pagination: { total: 1 }
            }
          }}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", { name: "My learning" })
    ).toBeInTheDocument();
    expect(screen.getByText("Workplace Safety")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Browse published courses and enrol when enrolment is open/
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Browse course catalogue" })
    ).toHaveAttribute("href", "/workspace/course-catalogue");
  });
});
