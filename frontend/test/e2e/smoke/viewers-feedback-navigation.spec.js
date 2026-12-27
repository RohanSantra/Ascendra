/* global document, window */
import { readFile } from "node:fs/promises";
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId,
  userId
} from "../fixtures/auth.fixture.js";
import { createReaderPdf } from "../fixtures/pdf.fixture.js";

const courseId = "111111111111111111111111",
  fileId = "222222222222222222222222",
  reviewId = "333333333333333333333333";
const course = {
  id: courseId,
  title: "Practical engineering",
  status: "published",
  description: "Learn practical delivery skills.",
  startDate: "2026-11-25T09:00:00.000Z",
  objectives: [],
  learningOutcomes: [],
  sections: [],
  enrollmentAvailability: { state: "open", remainingSeats: 5 }
};

test("trainer Overview and learner catalogue navigation expose the supported workflows", async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await mockWorkspace(page, { role: "trainer" });
  await page.goto("/workspace/my-assignments");
  await page
    .getByRole("complementary", { name: "Workspace sidebar" })
    .getByRole("link", { name: "Home", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Trainer dashboard", exact: true })
  ).toBeVisible();
  await mockWorkspace(page, { role: "trainee" });
  let enrolled = false,
    sent;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/learning-home")
      return route.fulfill({
        json: envelope({
          summary: { total: 0, active: 0, completed: 0, certificates: 0 },
          items: [],
          certificates: [],
          discoverable: [],
          pagination: { page: 1, total: 0, totalPages: 0 }
        })
      });
    if (path === "/courses")
      return route.fulfill({
        json: envelope(
          [{ ...course, enrollmentStatus: enrolled ? "enrolled" : null }],
          { total: 1, totalPages: 1 }
        )
      });
    if (path === `/courses/${courseId}/preview`)
      return route.fulfill({ json: envelope(course) });
    if (path === `/courses/${courseId}/enrollments`) {
      enrolled = true;
      sent = {
        body: route.request().postDataJSON(),
        org: route.request().headers()["x-organization-id"]
      };
      return route.fulfill({
        json: envelope({
          id: fileId,
          course: courseId,
          trainee: userId,
          status: "enrolled"
        })
      });
    }
    return route.fallback();
  });
  await page.goto("/workspace");
  await expect(page).toHaveURL("/workspace/learning-console");
  await expect(
    page.getByRole("heading", { name: "Your learning, all in one place" })
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Discover courses", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Discover your next course" })
  ).toBeVisible();
  await page.getByRole("link", { name: /Preview/ }).click();
  await expect(page).toHaveURL(
    new RegExp(`/workspace/course-catalogue/${courseId}`)
  );
  await page
    .getByRole("button", { name: "Enroll in course", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Open course study" })
  ).toBeVisible();
  expect(sent).toEqual({ body: {}, org: organizationId });
});

for (const width of [390, 1440]) {
  test(`documents and video controls focus on content at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width > 640 ? "dark" : "light" });
    let access = 0,
      scope;
    const video = await readFile(
      new URL(
        "../../../../backend/scripts/assets/course-materials/videos/01_Binary_Search_Video.mp4",
        import.meta.url
      )
    );
    await page.route("https://media.example.test/video*", (route) => {
      const range = route
        .request()
        .headers()
        .range?.match(/bytes=(\d+)-(\d*)/);
      const start = range ? Number(range[1]) : 0;
      const end = range?.[2]
        ? Math.min(Number(range[2]), video.length - 1)
        : video.length - 1;
      return route.fulfill({
        status: range ? 206 : 200,
        contentType: "video/mp4",
        headers: {
          "Accept-Ranges": "bytes",
          ...(range
            ? { "Content-Range": `bytes ${start}-${end}/${video.length}` }
            : {})
        },
        body: video.subarray(start, end + 1)
      });
    });
    await page.route("https://media.example.test/doc.pdf", (route) =>
      route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4\n%%EOF" })
    );
    await page.route(
      `**/api/v1/courses/${courseId}/materials/${fileId}/access`,
      (route) => {
        scope = route.request().headers()["x-organization-id"];
        access++;
        return route.fulfill({
          json: envelope({
            material: {
              id: fileId,
              title: "Practical video",
              materialType: "video",
              mimeType: "video/mp4",
              size: video.length
            },
            access: {
              url: `https://media.example.test/video?v=${access}`,
              expiresAt: "2026-11-25T18:00:00.000Z"
            }
          })
        });
      }
    );
    await page.goto(`/workspace/documents/${fileId}?courseId=${courseId}`);
    await expect(page).toHaveURL(new RegExp(`/workspace/videos/${fileId}`));
    const player = page.locator("video");
    await expect
      .poll(() => player.evaluate((el) => el.readyState))
      .toBeGreaterThanOrEqual(1);
    const keyboardSurface = page.getByRole("group", {
      name: "Practical video video player",
      exact: true
    });
    await keyboardSurface
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    await keyboardSurface.getByRole("menuitem", { name: /Speed/ }).click();
    await keyboardSurface.getByRole("menuitemradio", { name: /^1\.5/ }).click();
    expect(await player.evaluate((el) => el.playbackRate)).toBe(1.5);
    await keyboardSurface.focus();
    await page.keyboard.press("Escape");
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => player.evaluate((el) => el.currentTime))
      .toBeGreaterThanOrEqual(9);
    await page.keyboard.press("ArrowLeft");
    await expect
      .poll(() => player.evaluate((el) => el.currentTime))
      .toBeLessThan(2);
    await keyboardSurface
      .getByRole("button", { name: "Loop video", exact: true })
      .click();
    expect(await player.evaluate((el) => el.loop)).toBe(true);
    if (width > 640) {
      await keyboardSurface
        .getByRole("button", { name: "Theatre mode", exact: true })
        .click();
      await expect(
        keyboardSurface.getByRole("button", {
          name: "Theatre mode",
          exact: true
        })
      ).toHaveAttribute("aria-pressed", "true");
      await keyboardSurface
        .getByRole("button", { name: "Enter fullscreen", exact: true })
        .click();
      await expect
        .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
        .toBe(true);
      expect((await player.boundingBox()).height).toBeGreaterThan(800);
      await page.evaluate(() => document.exitFullscreen());
    }
    await keyboardSurface.focus();
    await page.keyboard.press("m");
    expect(await player.evaluate((el) => el.muted)).toBe(true);
    await page.keyboard.press("Space");
    await expect.poll(() => player.evaluate((el) => el.paused)).toBe(false);
    await page.keyboard.press("Space");
    await expect.poll(() => player.evaluate((el) => el.paused)).toBe(true);
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => player.evaluate((el) => el.currentTime))
      .toBeGreaterThanOrEqual(9);
    await page
      .getByRole("button", { name: "Refresh access", exact: true })
      .click();
    await expect
      .poll(() => player.evaluate((el) => el.readyState))
      .toBeGreaterThanOrEqual(1);
    await expect
      .poll(() => player.evaluate((el) => el.currentTime))
      .toBeGreaterThanOrEqual(9);
    expect(await player.evaluate((el) => el.playbackRate)).toBe(1.5);
    expect(scope).toBe(organizationId);
    await page
      .getByRole("button", { name: "File details", exact: true })
      .click();
    await expect(
      page.getByRole("dialog").getByText("video/mp4", { exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close panel", exact: true })
      .click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`video-${width}.png`),
      fullPage: true,
      animations: "disabled"
    });
    const pdfBytes = await createReaderPdf([
      "Qualification certificate authorized preview"
    ]);
    await page.route(
      `**/api/v1/users/me/professional-profile/documents/${fileId}`,
      (route) =>
        route.fulfill({
          json: envelope({
            id: fileId,
            title: "Qualification certificate",
            mimeType: "application/pdf",
            url: "https://media.example.test/doc.pdf",
            size: 100
          })
        })
    );
    await page.route("https://media.example.test/doc.pdf", (route) =>
      route.fulfill({
        contentType: "application/pdf",
        headers: { "access-control-allow-origin": "*" },
        body: pdfBytes
      })
    );
    await page.goto(`/workspace/documents/${fileId}`);
    await expect(
      page.getByRole("heading", {
        name: "Qualification certificate",
        exact: true
      })
    ).toBeVisible();
    await expect(page.getByLabel("Page number")).toBeEnabled();
    await expect(
      page.getByText(/Uploaded documents are self-reported/)
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "File details", exact: true })
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`document-${width}.png`),
      fullPage: true,
      animations: "disabled"
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    ).toBeLessThanOrEqual(1);
  });

  test(`trainees can read and edit their submitted reviews at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width > 640 ? "dark" : "light" });
    await mockWorkspace(page, { role: "trainee" });
    let review = {
      id: reviewId,
      course: { id: courseId, title: course.title },
      trainee: { id: userId, firstName: "Sarah", lastName: "Vance" },
      trainer: { id: fileId, firstName: "Priya", lastName: "Sharma" },
      category: "course",
      rating: 4,
      comment: "Useful practical examples.",
      status: "submitted",
      createdAt: "2026-11-25T09:00:00.000Z",
      updatedAt: "2026-11-25T09:00:00.000Z"
    };
    let writes = 0,
      patch;
    await page.route("**/api/v1/feedback**", (route) => {
      if (route.request().method() === "PATCH") {
        writes++;
        patch = route.request().postDataJSON();
        expect(route.request().headers()["x-organization-id"]).toBe(
          organizationId
        );
        review = { ...review, ...patch, updatedAt: "2026-11-25T10:00:00.000Z" };
      }
      const detail = new URL(route.request().url()).pathname.endsWith(reviewId);
      return route.fulfill({
        json: envelope(
          detail
            ? { ...review, course: courseId, trainee: userId, trainer: fileId }
            : [review],
          { page: 1, total: 1, totalPages: 1 }
        )
      });
    });
    await page.route("**/api/v1/enrollments**", (route) =>
      route.fulfill({
        json: envelope(
          [
            {
              id: "completed-enrollment",
              course: { id: courseId, title: course.title },
              status: "completed",
              completedAt: "2026-11-25T08:00:00.000Z"
            }
          ],
          { page: 1, total: 1, totalPages: 1 }
        )
      })
    );
    await page.goto("/workspace/feedback");
    await page
      .getByRole("button", {
        name: "Actions for Practical engineering review",
        exact: true
      })
      .click();
    await page
      .getByRole("menuitem", { name: "View review", exact: true })
      .click();
    const panel = page.getByRole("dialog", {
      name: "Feedback details",
      exact: true
    });
    await expect(
      panel.getByText("Useful practical examples.", { exact: true })
    ).toBeVisible();
    await expect(
      panel.getByText(course.title, { exact: true }).first()
    ).toBeVisible();
    await panel
      .getByRole("button", { name: "Edit review", exact: true })
      .click();
    const editor = page.getByRole("dialog", {
      name: "Edit your review",
      exact: true
    });
    await expect(editor.getByLabel("Overall rating")).toHaveValue("4");
    await editor.getByLabel("Overall rating").selectOption("5");
    await editor
      .getByLabel(/Comment/)
      .fill("Excellent hands-on exercises and clear explanations.");
    await editor
      .getByRole("button", { name: "Save review", exact: true })
      .click();
    await expect(editor).toHaveCount(0);
    expect(writes).toBe(1);
    expect(patch).toEqual({
      rating: 5,
      comment: "Excellent hands-on exercises and clear explanations."
    });
    await expect(page.getByText(patch.comment, { exact: true })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`review-${width}.png`),
      animations: "disabled"
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    ).toBeLessThanOrEqual(1);
  });
}
