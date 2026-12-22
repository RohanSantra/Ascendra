// @vitest-environment node
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  createCertificatePdf,
  fitCertificateText
} from "@/features/certifications/certificatePdf.js";

const fontBytes = [
  "NotoSans-Regular.ttf",
  "NotoSansDevanagari-Regular.ttf"
].map((file) =>
  readFileSync(
    new URL(`../../../../public/fonts/certificates/${file}`, import.meta.url)
  )
);
const certificate = {
  organizationName:
    "राष्ट्रीय प्रशिक्षण संस्था / International Centre for Advanced Professional Development and Learning",
  recipientName: "श्रेया राजेंद्र देशमुख / José François Müller",
  courseTitle:
    "नेतृत्व विकास आणि प्रशिक्षण — Advanced Professional Learning, Organizational Leadership and Technical Skills",
  number: "ASC-2026-PRINT-REVIEW",
  verificationRef: "a".repeat(40),
  issuedAt: "2026-11-21T00:00:00Z",
  status: "issued"
};
describe("printable certificate PDF", () => {
  it("embeds Unicode fonts and generates a landscape artifact with long mixed-script fields", async () => {
    const bytes = await createCertificatePdf(certificate, {
      fontBytes,
      verificationOrigin: "https://ascendra.example"
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPages()).toHaveLength(1);
    expect(pdf.getPages()[0].getSize()).toEqual({ width: 792, height: 612 });
    const target = new URL(
      "../../../../../docs/final-completion/artifacts/",
      import.meta.url
    );
    mkdirSync(target, { recursive: true });
    writeFileSync(new URL("certificate-unicode.pdf", target), bytes);
  });
  it("wraps long words into measured lines and rejects overflowing content", async () => {
    const document = await PDFDocument.create();
    document.registerFontkit(fontkit);
    const font = await document.embedFont(fontBytes[0]),
      fonts = { latin: font, devanagari: font };
    const block = fitCertificateText("A".repeat(100), fonts, {
      width: 200,
      height: 120,
      maxSize: 18
    });
    expect(block.lines.length).toBeGreaterThan(1);
    expect(
      block.lines.every(
        (line) => font.widthOfTextAtSize(line, block.size) <= 200
      )
    ).toBe(true);
    expect(() =>
      fitCertificateText("A".repeat(5000), fonts, {
        width: 100,
        height: 20,
        maxSize: 18
      })
    ).toThrow(/printable area/);
  });
  it("reports unsupported scripts instead of silently losing characters", async () => {
    await expect(
      createCertificatePdf(
        { ...certificate, recipientName: "中文" },
        { fontBytes, verificationOrigin: "https://ascendra.example" }
      )
    ).rejects.toThrow(/script/);
  });
});
