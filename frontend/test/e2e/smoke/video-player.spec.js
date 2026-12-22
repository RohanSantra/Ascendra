/* global document, window */
import { readFile } from "node:fs/promises";
import {
  test,
  expect,
  mockWorkspace,
  envelope,
  organizationId
} from "../fixtures/auth.fixture.js";
const courseId = "111111111111111111111111";
const materialId = "222222222222222222222222";
const videoUrl = "https://media.example.test/lesson.mp4";
async function mediaApi(page) {
  await mockWorkspace(page, { role: "trainee" });
  const bytes = await readFile(
    new URL(
      "../../../../backend/scripts/assets/course-materials/videos/01_Binary_Search_Video.mp4",
      import.meta.url
    )
  );
  const state = { grants: 0 };
  await page.route(`${videoUrl}*`, (route) => {
    const range = route
      .request()
      .headers()
      .range?.match(/bytes=(\d+)-(\d*)/);
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2]
      ? Math.min(Number(range[2]), bytes.length - 1)
      : bytes.length - 1;
    return route.fulfill({
      status: range ? 206 : 200,
      contentType: "video/mp4",
      headers: {
        "Accept-Ranges": "bytes",
        ...(range
          ? { "Content-Range": `bytes ${start}-${end}/${bytes.length}` }
          : {})
      },
      body: bytes.subarray(start, end + 1)
    });
  });
  await page.route(
    `**/api/v1/courses/${courseId}/materials/${materialId}/access`,
    (route) => {
      expect(route.request().headers()["x-organization-id"]).toBe(
        organizationId
      );
      state.grants++;
      return route.fulfill({
        json: envelope({
          material: {
            id: materialId,
            title: "Practical video",
            materialType: "video",
            file: { mimeType: "video/mp4", size: bytes.length }
          },
          access: {
            url: `${videoUrl}?grant=${state.grants}`,
            expiresAt: new Date(Date.now() + 300000).toISOString()
          }
        })
      });
    }
  );
  return state;
}
for (const width of [390, 1440])
  test(`video controls are integrated and keyboard accessible at ${width}px`, async ({
    page
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const grants = await mediaApi(page);
    await page.goto(`/workspace/videos/${materialId}?courseId=${courseId}`);
    const video = page.locator("video");
    const player = page.getByRole("group", {
      name: "Practical video video player",
      exact: true
    });
    await expect
      .poll(() => video.evaluate((el) => el.readyState))
      .toBeGreaterThanOrEqual(2);
    await expect(player).toBeVisible();
    await expect(video).not.toHaveAttribute("controls", "");
    await expect(
      player.getByRole("button", { name: "Loop video", exact: true })
    ).toBeVisible();
    await player
      .getByRole("button", { name: "Loop video", exact: true })
      .click();
    expect(await video.evaluate((el) => el.loop)).toBe(true);
    await player
      .getByRole("button", { name: "Loop video", exact: true })
      .click();
    expect(await video.evaluate((el) => el.loop)).toBe(false);
    await player.getByRole("button", { name: "Settings", exact: true }).click();
    await player.getByRole("menuitem", { name: /Speed/ }).click();
    await expect(
      player.getByRole("menuitemradio", { name: /^1\.5/ })
    ).toBeVisible();
    const bounds = await player.boundingBox();
    for (const menu of await player.getByRole("menu").all()) {
      if (!(await menu.isVisible())) continue;
      const box = await menu.boundingBox();
      expect(box.y).toBeGreaterThanOrEqual(bounds.y - 1);
      expect(box.y + box.height).toBeLessThanOrEqual(
        bounds.y + bounds.height + 1
      );
    }
    await page.screenshot({
      path: testInfo.outputPath(`video-settings-${width}.png`),
      fullPage: false,
      animations: "disabled"
    });
    await player.getByRole("menuitemradio", { name: /^1\.5/ }).click();
    await expect.poll(() => video.evaluate((el) => el.playbackRate)).toBe(1.5);
    await player.focus();
    await page.keyboard.press("Escape");
    await player
      .getByRole("button", { name: "Keyboard shortcuts", exact: true })
      .click();
    const help = player.getByRole("region", {
      name: "Video keyboard shortcuts",
      exact: true
    });
    await expect(help).toBeVisible();
    const helpBox = await help.boundingBox();
    expect(helpBox.y + helpBox.height).toBeLessThanOrEqual(
      (await player.boundingBox()).y + (await player.boundingBox()).height + 1
    );
    await page.keyboard.press("Escape");
    await expect(help).not.toBeVisible();
    await player.focus();
    await page.keyboard.press("m");
    expect(await video.evaluate((el) => el.muted)).toBe(true);
    await page.keyboard.press("k");
    await expect.poll(() => video.evaluate((el) => el.paused)).toBe(false);
    await page.keyboard.press("k");
    await expect.poll(() => video.evaluate((el) => el.paused)).toBe(true);
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => video.evaluate((el) => el.currentTime))
      .toBeGreaterThanOrEqual(9);
    await page.keyboard.press("ArrowLeft");
    await expect
      .poll(() => video.evaluate((el) => el.currentTime))
      .toBeLessThan(2);
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => video.evaluate((el) => el.currentTime))
      .toBeGreaterThanOrEqual(9);
    await page
      .getByRole("button", { name: "Refresh access", exact: true })
      .click();
    await expect
      .poll(() => video.evaluate((el) => el.readyState))
      .toBeGreaterThanOrEqual(2);
    await expect
      .poll(() => video.evaluate((el) => el.currentTime))
      .toBeGreaterThanOrEqual(9);
    await expect.poll(() => video.evaluate((el) => el.playbackRate)).toBe(1.5);
    expect(grants.grants).toBe(2);
    if (width > 640) {
      await player
        .getByRole("button", { name: "Theatre mode", exact: true })
        .click();
      await expect(
        player.getByRole("button", { name: "Theatre mode", exact: true })
      ).toHaveAttribute("aria-pressed", "true");
      await player
        .getByRole("button", { name: "Enter fullscreen", exact: true })
        .click();
      await expect
        .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
        .toBe(true);
      expect((await video.boundingBox()).height).toBeGreaterThan(800);
      await expect(
        player.getByRole("button", { name: "Loop video", exact: true })
      ).toBeVisible();
      await page.evaluate(() => document.exitFullscreen());
    }
    await player.hover();
    await expect(
      page.getByRole("combobox", { name: "Playback speed" })
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`video-player-${width}.png`),
      fullPage: true,
      animations: "disabled"
    });
  });

test("available captions are selectable and player hotkeys do not capture lesson notes", async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mediaApi(page);
  await page.route("**/__video-test__/captions.vtt", (route) =>
    route.fulfill({
      contentType: "text/vtt",
      body: "WEBVTT\n\n00:00:00.000 --> 00:00:15.000\nWelcome to your training video.\n"
    })
  );
  await page.goto("/test/e2e/fixtures/video-player.html");
  const video = page.locator("video");
  await expect
    .poll(() => video.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  await expect.poll(() => video.evaluate((el) => el.textTracks.length)).toBe(1);
  const player = page.getByRole("group", {
    name: "Captioned training video player",
    exact: true
  });
  await player.getByRole("button", { name: "Settings", exact: true }).click();
  await player.getByRole("menuitem", { name: /Captions/ }).click();
  await expect(
    player.getByRole("menuitemradio", { name: "English", exact: true })
  ).toBeVisible();
  await player
    .getByRole("menuitemradio", { name: "English", exact: true })
    .click();
  await expect
    .poll(() => video.evaluate((el) => el.textTracks[0].mode))
    .toBe("showing");
  const notes = page.getByRole("textbox", { name: "Lesson notes" });
  await notes.fill("Focus on practical skills");
  await notes.press("k");
  await notes.press("m");
  expect(await video.evaluate((el) => el.paused)).toBe(true);
  expect(await video.evaluate((el) => el.muted)).toBe(false);
  await page.screenshot({
    path: testInfo.outputPath("video-captions.png"),
    fullPage: false,
    animations: "disabled"
  });
});

test("the integrated course player restores server progress and waits for a checkpoint before changing lessons", async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await mediaApi(page);
  const otherId = "444444444444444444444444";
  let progress = {
    id: materialId,
    status: "in_progress",
    positionSeconds: 4,
    watchedSeconds: 4,
    playbackRevision: 2,
    playbackVerified: false
  };
  const writes = [];
  let held = false,
    holdNext = false,
    release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === `/courses/${courseId}`)
      return route.fulfill({
        json: envelope({
          id: courseId,
          title: "Practical course",
          status: "published",
          curriculumEnabled: true
        })
      });
    if (path === `/courses/${courseId}/curriculum`)
      return route.fulfill({
        json: envelope({
          version: 1,
          requiredAssessments: [],
          sections: [
            {
              id: "section",
              title: "Foundations",
              modules: [
                {
                  id: "module",
                  title: "Practice",
                  lessons: [
                    {
                      id: "first",
                      title: "Video lesson",
                      materials: [materialId],
                      required: true
                    },
                    {
                      id: "second",
                      title: "Reading lesson",
                      materials: [otherId],
                      required: true
                    }
                  ]
                }
              ]
            }
          ]
        })
      });
    if (path === `/courses/${courseId}/completion`)
      return route.fulfill({
        json: envelope({
          curriculumVersion: 1,
          completionPercentage: 0,
          totalLessons: 2,
          completedLessons: 0,
          lessons: [],
          pendingAssessments: [],
          eligible: false
        })
      });
    if (
      path === `/courses/${courseId}/materials/${materialId}` ||
      path === `/courses/${courseId}/materials/${otherId}`
    )
      return route.fulfill({
        json: envelope({
          id: path.endsWith(otherId) ? otherId : materialId,
          title: path.endsWith(otherId) ? "Reading guide" : "Practical video",
          status: "active",
          materialType: path.endsWith(otherId) ? "pdf" : "video",
          file: {
            mimeType: path.endsWith(otherId) ? "application/pdf" : "video/mp4",
            durationSeconds: 15
          }
        })
      });
    if (path === `/courses/${courseId}/materials/${otherId}/progress`)
      return route.fulfill({
        json: envelope({ id: otherId, status: "not_started" })
      });
    if (path === `/courses/${courseId}/materials/${materialId}/progress`) {
      if (route.request().method() === "PATCH") {
        const body = route.request().postDataJSON();
        writes.push(body);
        expect(body.status).toBe("in_progress");
        expect(body).not.toHaveProperty("watchedSeconds");
        expect(body.playbackRevision).toBe(progress.playbackRevision);
        if (holdNext) {
          held = true;
          await gate;
        }
        progress = {
          ...progress,
          positionSeconds: body.positionSeconds,
          playbackRevision: progress.playbackRevision + 1
        };
      }
      return route.fulfill({ json: envelope(progress) });
    }
    return route.fallback();
  });
  await page.goto(`/workspace/study/${courseId}`);
  await page
    .getByRole("button", { name: "Open resource", exact: true })
    .click();
  const video = page.locator("video");
  await expect
    .poll(() => video.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  await expect.poll(() => video.evaluate((el) => el.currentTime)).toBe(4);
  const player = page.getByRole("group", {
    name: "Practical video video player",
    exact: true
  });
  await player.focus();
  await page.keyboard.press("k");
  await expect.poll(() => writes.length).toBeGreaterThan(0);
  expect(writes[0].playbackRevision).toBe(2);
  await page.keyboard.press("5");
  await expect
    .poll(() => video.evaluate((el) => el.currentTime))
    .toBeGreaterThanOrEqual(7);
  await page
    .getByRole("button", { name: "Refresh resource access", exact: true })
    .click();
  await expect
    .poll(() => video.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  await expect
    .poll(() => video.evaluate((el) => el.currentTime))
    .toBeGreaterThanOrEqual(7);
  await expect.poll(() => video.evaluate((el) => el.paused)).toBe(false);
  await player.focus();

  await page.keyboard.press("k");
  await expect.poll(() => video.evaluate((el) => el.paused)).toBe(true);
  await expect(page.getByText(/Playback saved at/)).toBeVisible();
  holdNext = true;
  await page.getByRole("button", { name: "Next lesson", exact: true }).click();
  await expect.poll(() => held).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Video lesson", exact: true })
  ).toBeVisible();
  release();
  await expect(
    page.getByRole("heading", { name: "Reading lesson", exact: true })
  ).toBeVisible();
  await expect(video).toHaveCount(0);
  expect(writes.length).toBeGreaterThan(1);
});

test("touch viewers can seek with double taps inside the player", async ({
  browser
}) => {
  const context = await browser.newContext({
    baseURL: `http://127.0.0.1:${process.env.ASCENDRA_PLAYWRIGHT_PORT || 4174}`,
    viewport: { width: 390, height: 844 },
    hasTouch: true
  });
  const page = await context.newPage();
  try {
    await mediaApi(page);
    await page.goto(`/workspace/videos/${materialId}?courseId=${courseId}`);
    const video = page.locator("video");
    await expect
      .poll(() => video.evaluate((el) => el.readyState))
      .toBeGreaterThanOrEqual(2);
    const player = page.getByRole("group", {
      name: "Practical video video player",
      exact: true
    });
    await player
      .getByRole("button", { name: "Play", exact: true })
      .first()
      .tap();
    await expect.poll(() => video.evaluate((el) => el.paused)).toBe(false);
    const box = await player.boundingBox();
    await page.touchscreen.tap(
      box.x + box.width * 0.78,
      box.y + box.height * 0.5
    );
    await page.touchscreen.tap(
      box.x + box.width * 0.78,
      box.y + box.height * 0.5
    );
    await expect
      .poll(() => video.evaluate((el) => el.currentTime))
      .toBeGreaterThanOrEqual(9);
  } finally {
    await context.close();
  }
});

test("refreshing an active access grant resumes playback while a paused player stays paused", async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const state = await mediaApi(page);
  await page.goto(`/workspace/videos/${materialId}?courseId=${courseId}`);
  const video = page.locator("video");
  await expect
    .poll(() => video.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  const player = page.getByRole("group", {
    name: "Practical video video player",
    exact: true
  });
  await player.focus();
  await page.keyboard.press("k");
  await page.keyboard.press("3");
  await expect
    .poll(() => video.evaluate((el) => el.currentTime))
    .toBeGreaterThan(4);
  const position = await video.evaluate((el) => el.currentTime);
  await page
    .getByRole("button", { name: "Refresh access", exact: true })
    .click();
  await expect.poll(() => state.grants).toBe(2);
  await expect
    .poll(() => video.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  await expect.poll(() => video.evaluate((el) => el.paused)).toBe(false);
  await expect
    .poll(() => video.evaluate((el) => el.currentTime))
    .toBeGreaterThanOrEqual(position - 0.25);
  await player.focus();
  await page.keyboard.press("k");
  await expect.poll(() => video.evaluate((el) => el.paused)).toBe(true);
  await page
    .getByRole("button", { name: "Refresh access", exact: true })
    .click();
  await expect.poll(() => state.grants).toBe(3);
  await expect
    .poll(() => video.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  expect(await video.evaluate((el) => el.paused)).toBe(true);
});
