/* global document, window */
import { test, expect, envelope } from "../fixtures/auth.fixture.js";

const requirementId = "111111111111111111111111";
const runId = "222222222222222222222222";
const otherRunId = "333333333333333333333333";
const requirement = {
  _id: requirementId,
  title: "Advanced engineering trainer",
  description: "Practical training in software architecture and delivery.",
  status: "ready"
};
const run = {
  _id: runId,
  requirement: requirementId,
  createdAt: "2026-11-24T09:30:00.000Z",
  requirementSnapshot: requirement,
  outcome: "partial_only",
  algorithmVersion: "1.0",
  configSnapshot: {
    version: 2,
    weights: {
      competency: 0.35,
      skills: 0.25,
      experience: 0.2,
      qualification: 0.1,
      teaching: 0,
      certification: 0.1
    },
    thresholds: { strong: 0.8, partial: 0.5 },
    defaultResultLimit: 10
  },
  stats: { candidatesEvaluated: 12, scoringMs: 3, queryMs: 5, totalMs: 8 },
  results: [
    {
      trainer: {
        _id: "444444444444444444444444",
        firstName: "Priya",
        lastName: "Sharma"
      },
      trainerProfile: "555555555555555555555555",
      rank: 1,
      score: 0.544,
      tier: "partial",
      breakdown: {
        competency: 0.6,
        skills: 0.5,
        experience: 0.4,
        qualification: null,
        teaching: 0.25,
        certification: 0
      },
      gaps: [],
      explanation: ["Strong practical engineering experience."]
    },
    {
      trainer: {
        _id: "666666666666666666666666",
        firstName: "Arjun",
        lastName: "Mehta"
      },
      trainerProfile: "777777777777777777777777",
      rank: 2,
      score: 0.51,
      tier: "partial",
      provisional: true,
      breakdown: { competency: 0.4, skills: 0.6, experience: 0.5 },
      gaps: Array.from({ length: 4 }, (_, index) => ({
        category: "competency",
        label: `Architecture skill ${index + 1}`,
        have: index === 0 ? 0 : 1,
        need: 3,
        suggestion:
          "Complete additional supervised practical training to demonstrate this competency."
      })),
      explanation: ["Experience evidence requires review."]
    }
  ]
};

async function mockMatching(page, { empty = false, failDetail = false } = {}) {
  let failed = failDetail;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/training-requirements") {
      return route.fulfill({ json: envelope([requirement]) });
    }
    if (path === `/matching/requirements/${requirementId}/execute`) {
      return route.fulfill({ json: envelope({ matchRun: run }) });
    }
    if (path === "/matching/history") {
      return route.fulfill({
        json: envelope(
          {
            matchRuns: empty
              ? []
              : [
                  run,
                  {
                    ...run,
                    _id: otherRunId,
                    requirementSnapshot: { title: "Leadership trainer" }
                  }
                ]
          },
          { pagination: { total: empty ? 0 : 24, totalPages: empty ? 1 : 3 } }
        )
      });
    }
    if (path.startsWith("/matching/history/")) {
      if (failed) {
        failed = false;
        return route.fulfill({
          status: 404,
          json: { success: false, message: "Matching run unavailable." }
        });
      }
      return route.fulfill({
        json: envelope({
          matchRun: path.endsWith(otherRunId)
            ? {
                ...run,
                _id: otherRunId,
                requirementSnapshot: { title: "Leadership trainer" }
              }
            : run
        })
      });
    }
    return route.fallback();
  });
}

for (const width of [390, 1440]) {
  test(`matching results and saved-run view remain compact at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await mockMatching(page);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/workspace/matching");
    await page
      .getByLabel("Training requirement", { exact: true })
      .selectOption(requirementId);
    await page
      .getByRole("button", { name: "Execute matching", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Matching results", exact: true })
    ).toBeVisible();
    const cards = page.locator("article");
    await expect(cards).toHaveCount(2);
    await expect(
      cards.first().getByRole("link", { name: "Priya Sharma" })
    ).toBeVisible();
    await expect(
      cards.first().getByRole("button", { name: "Assign trainer" })
    ).toHaveCount(1);
    await expect(
      cards.first().getByText("54.4%", { exact: true })
    ).toBeVisible();
    const score = await cards
      .first()
      .getByText("54.4%", { exact: true })
      .boundingBox();
    const breakdown = await cards
      .first()
      .getByRole("heading", { name: "Scoring breakdown" })
      .boundingBox();
    expect(breakdown.y - (score.y + score.height)).toBeLessThan(55);
    if (width > 1000) {
      const first = await cards.first().boundingBox();
      const second = await cards.nth(1).boundingBox();
      expect(Math.abs(second.height - first.height)).toBeLessThan(100);
    }
    await cards
      .nth(1)
      .getByRole("button", { name: "View match details", exact: true })
      .click();
    const candidateDetails = page.getByRole("dialog", {
      name: "Candidate match details"
    });
    await expect(
      candidateDetails.getByText("Architecture skill 4", { exact: true })
    ).toBeVisible();
    await candidateDetails.getByRole("button", { name: "Close panel" }).click();
    await cards.first().getByRole("button", { name: "Assign trainer" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByRole("button", { name: "Close panel", exact: true })
      .click();
    await page.getByRole("button", { name: "List view", exact: true }).click();
    const candidateRow = page
      .getByRole("row")
      .filter({ hasText: "Priya Sharma" });
    await candidateRow
      .getByRole("button", {
        name: "Actions for trainer candidate 1",
        exact: true
      })
      .click();
    // The shared table action menu is portaled outside its source row.
    await page
      .getByRole("menuitem", { name: "Assign trainer", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Assign trainer" })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close panel", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".responsive-panel-overlay")).toHaveCount(0);
    await page.getByRole("button", { name: "Grid view", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`matching-${width}.png`),
      fullPage: true
    });
    await page
      .getByRole("button", { name: "View saved run", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`matching-history\\?run=${runId}`));
    const dialog = page.getByRole("dialog", { name: "Execution details" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("heading", {
        name: "Advanced engineering trainer",
        exact: true
      })
    ).toBeVisible();
    await expect(
      dialog.getByRole("link", { name: "Priya Sharma" })
    ).toBeVisible();
    await expect(dialog.getByText("54.4%", { exact: true })).toBeVisible();
    expect(
      await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)
    ).toBeLessThanOrEqual(1);
    await page.reload();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("54.4%", { exact: true })).toBeVisible();
    const rankings = dialog.getByRole("list", { name: "Candidate rankings" });
    const firstCandidate = rankings
      .getByRole("listitem")
      .filter({ hasText: "Priya Sharma" });
    await firstCandidate
      .getByRole("button", { name: "View score details", exact: true })
      .click();
    const scoreDetails = page.getByRole("dialog", {
      name: "Candidate score details"
    });
    await expect(scoreDetails).toBeVisible();
    await expect(
      scoreDetails.getByRole("link", { name: "Priya Sharma" })
    ).toBeVisible();
    await expect(
      scoreDetails.getByRole("progressbar", {
        name: "Competencies score",
        exact: true
      })
    ).toHaveAttribute("aria-valuenow", "60");
    await expect(
      scoreDetails.getByRole("progressbar", {
        name: "Certifications score",
        exact: true
      })
    ).toHaveAttribute("aria-valuenow", "0");
    await expect(
      scoreDetails.getByText("Not applicable", { exact: true })
    ).toBeVisible();
    await expect(
      scoreDetails.getByText("Recorded weight: 35.0%", { exact: true })
    ).toBeVisible();
    await expect(
      scoreDetails.getByText("Strong practical engineering experience.", {
        exact: true
      })
    ).toBeVisible();
    await expect(
      scoreDetails.getByText("No requirement gaps were recorded.", {
        exact: true
      })
    ).toBeVisible();
    expect(
      await scoreDetails.evaluate((el) => el.scrollWidth - el.clientWidth)
    ).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: testInfo.outputPath(`candidate-score-${width}.png`),
      animations: "disabled"
    });
    await scoreDetails.getByRole("button", { name: "Close panel" }).click();
    await expect(scoreDetails).toHaveCount(0);
    await expect(
      firstCandidate.getByRole("button", {
        name: "View score details",
        exact: true
      })
    ).toBeFocused();
    await rankings
      .getByRole("listitem")
      .filter({ hasText: "Arjun Mehta" })
      .getByRole("button", { name: "View score details", exact: true })
      .click();
    await expect(
      scoreDetails.getByRole("link", { name: "Arjun Mehta" })
    ).toBeVisible();
    await expect(
      scoreDetails.getByText("Architecture skill 4", { exact: true })
    ).toBeVisible();
    await expect(
      scoreDetails.getByText("Experience evidence requires review.", {
        exact: true
      })
    ).toBeVisible();
    await expect(scoreDetails.getByText("0", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(scoreDetails).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`history-panel-${width}.png`)
    });
    await dialog.getByRole("button", { name: "Close panel" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/workspace\/matching-history$/);
    await expect(
      page.getByText("2 of 24 matching runs", { exact: true })
    ).toBeVisible();
    const historyActions = page
      .getByRole("row")
      .filter({ hasText: "Leadership trainer" })
      .getByRole("button", {
        name: "Actions for Matching execution history row 2",
        exact: true
      });
    async function openHistoryDetails() {
      await historyActions.click();
      await page
        .getByRole("menuitem", { name: "View details", exact: true })
        .click();
    }
    await openHistoryDetails();
    await expect(
      dialog.getByRole("heading", { name: "Leadership trainer", exact: true })
    ).toBeVisible();
    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await openHistoryDetails();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(historyActions).toBeFocused();
    await page
      .getByRole("button", { name: "New matching run", exact: true })
      .click();
    await expect(page).toHaveURL(/\/workspace\/matching$/);
    await expect(
      page.getByRole("heading", { name: "Trainer matching", exact: true })
    ).toBeVisible();
    const recentHistoryItem = page.getByRole("button", {
      name: /Leadership trainer 12 candidates evaluated/
    });
    await recentHistoryItem.click();
    await expect(
      dialog.getByRole("heading", { name: "Leadership trainer", exact: true })
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Close panel" }).click();
    await page.getByRole("button", { name: /Theme preference:/ }).click();
    await page.getByRole("menuitemradio", { name: /^Dark/ }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await openHistoryDetails();
    await expect(dialog).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`history-dark-${width}.png`),
      animations: "disabled"
    });
    await expect(dialog).toHaveCSS("opacity", "1");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    ).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test("saved-run details work with an empty history page and retry failed requests", async ({
  page
}) => {
  await mockMatching(page, { empty: true, failDetail: true });
  await page.goto(`/workspace/matching-history?run=${runId}`);
  const dialog = page.getByRole("dialog", { name: "Execution details" });
  await expect(dialog.getByRole("alert")).toContainText(
    "Matching run unavailable."
  );
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog.getByText("54.4%", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Close panel" }).click();
  await expect(
    page.getByRole("heading", { name: "No matching executions yet" })
  ).toBeVisible();
  await page.goto("/workspace/matching-history?run=invalid");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "link is invalid"
  );
});
