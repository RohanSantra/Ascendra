import { readFile } from "node:fs/promises";
import {
  test,
  expect,
  envelope,
  mockWorkspace
} from "../fixtures/auth.fixture.js";

test("the browser downloads an actual PDF with local Unicode fonts", async ({
  page
}, testInfo) => {
  await mockWorkspace(page, { role: "trainee" });
  await page.route("**/api/v1/certificates?*", (route) =>
    route.fulfill({
      json: envelope(
        [
          {
            id: "111111111111111111111111",
            number: "ASC-2026-UNICODE",
            status: "issued",
            verificationRef: "a".repeat(40),
            issuedAt: "2026-11-21T00:00:00Z",
            recipientName: "श्रेया राजेंद्र देशमुख / José Müller",
            courseTitle: "नेतृत्व विकास आणि प्रशिक्षण",
            organizationName: "राष्ट्रीय प्रशिक्षण संस्था"
          }
        ],
        { page: 1, limit: 12, total: 1, totalPages: 1 }
      )
    })
  );
  await page.goto("/learn/achievements");
  await page
    .getByRole("button", {
      name: "Actions for certificate ASC-2026-UNICODE"
    })
    .click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("ASC-2026-UNICODE.pdf");
  const path = await download.path(),
    bytes = await readFile(path);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(10000);
  await download.saveAs(testInfo.outputPath("certificate-browser.pdf"));
});
