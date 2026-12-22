import "regenerator-runtime/runtime.js";
import {
  PDFDocument,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  translate,
  scale
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

const clean = (value) =>
  String(value ?? "")
    .normalize("NFC")
    .replace(/\u00e2\u20ac[\u0080-\u0095\u2018-\u201f]/gu, "-")
    .replace(/\u00e2\u20ac\u2122/gu, "'")
    .replace(/[\u2010-\u2015\u2212]/gu, "-")
    .replace(/[\r\n\t]/g, " ")
    .trim();
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const characterSets = new WeakMap();
const shapedFonts = new WeakMap();
const runWidth = (run, size) => {
  const face = shapedFonts.get(run.font);
  return face
    ? (face
        .layout(run.text)
        .positions.reduce((sum, position) => sum + position.xAdvance, 0) *
        size) /
        face.unitsPerEm
    : run.font.widthOfTextAtSize(run.text, size);
};

/** Shape complete script runs, keeping Devanagari combining sequences together. */
function runs(text, fonts) {
  const result = [];
  for (const { segment } of segmenter.segment(text)) {
    const font = /\p{Script=Devanagari}/u.test(segment)
      ? fonts.devanagari
      : fonts.latin;
    if (!characterSets.has(font))
      characterSets.set(font, new Set(font.getCharacterSet()));
    const missing = [...segment].some(
      (character) =>
        !/[\u200c\u200d]/u.test(character) &&
        !characterSets.get(font).has(character.codePointAt(0))
    );
    if (missing)
      throw new Error(
        "This certificate contains a script that the installed PDF fonts do not support. Contact your organization administrator."
      );
    const last = result.at(-1);
    if (last?.font === font) last.text += segment;
    else result.push({ text: segment, font });
  }
  return result;
}
const width = (text, fonts, size) =>
  runs(text, fonts).reduce((sum, run) => sum + runWidth(run, size), 0);

/** Fit text within a bounded area using measured wrapping and grapheme-safe long-word breaks. */
export function fitCertificateText(
  text,
  fonts,
  {
    width: maxWidth,
    height,
    maxSize,
    minSize = 7.5,
    fieldName = "Certificate text"
  }
) {
  text = clean(text);
  if (!text) throw new Error(`${fieldName} is required for the certificate.`);
  if (text.length > 2000)
    throw new Error(
      `${fieldName} exceeds the printable area on a certificate.`
    );
  for (let size = maxSize; size >= minSize; size -= 0.5) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/u)) {
      const candidate = line ? `${line} ${word}` : word;
      if (width(candidate, fonts, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) {
        lines.push(line);
        line = "";
      }
      for (const { segment } of segmenter.segment(word)) {
        if (line && width(line + segment, fonts, size) > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    if (line) lines.push(line);
    if (
      lines.length * size * 1.5 <= height &&
      lines.every((value) => width(value, fonts, size) <= maxWidth)
    )
      return { lines, size, lineHeight: size * 1.5 };
  }
  throw new Error(
    `${fieldName} does not fit within the printable area on a certificate.`
  );
}

/** Generate a printable PDF locally. Fonts are fetched only when downloading; no private data leaves the browser. */
export async function createCertificatePdf(
  certificate,
  {
    fontBytes,
    verificationOrigin = globalThis.location?.origin ?? "https://ascendra.app",
    verificationUrl,
    verificationQrDataUrl
  } = {}
) {
  if (!fontBytes) {
    const load = async (file) => {
      const response = await fetch(
        `${import.meta.env.BASE_URL}fonts/certificates/${file}`
      );
      if (!response.ok)
        throw new Error(
          "Certificate fonts could not be loaded. Please try again."
        );
      return response.arrayBuffer();
    };
    fontBytes = await Promise.all([
      load("NotoSans-Regular.ttf"),
      load("NotoSansDevanagari-Regular.ttf")
    ]);
  }
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const [latin, devanagari] = await Promise.all(
    fontBytes.map((bytes) => document.embedFont(bytes))
  );
  const fonts = { latin, devanagari },
    page = document.addPage([792, 612]);
  shapedFonts.set(devanagari, fontkit.create(new Uint8Array(fontBytes[1])));
  const primary = rgb(0.08, 0.25, 0.32),
    muted = rgb(0.31, 0.36, 0.39),
    gold = rgb(0.72, 0.55, 0.28),
    paper = rgb(0.99, 0.985, 0.96),
    pale = rgb(0.89, 0.92, 0.89);
  document.setTitle(`Certificate ${clean(certificate.number)}`);
  document.setSubject(
    `Verified course completion certificate ${clean(certificate.number)}`
  );
  page.drawRectangle({ x: 0, y: 0, width: 792, height: 612, color: paper });
  page.drawRectangle({
    x: 20,
    y: 20,
    width: 752,
    height: 572,
    borderWidth: 2.5,
    borderColor: gold
  });
  page.drawRectangle({
    x: 29,
    y: 29,
    width: 734,
    height: 554,
    borderWidth: 0.8,
    borderColor: primary
  });
  page.drawRectangle({
    x: 42,
    y: 42,
    width: 708,
    height: 528,
    borderWidth: 0.5,
    borderColor: pale
  });
  const draw = (
    text,
    top,
    height,
    maxSize,
    color = muted,
    {
      areaX = 68,
      areaWidth = 656,
      align = "center",
      minSize = 7.5,
      fieldName = "Certificate text"
    } = {}
  ) => {
    const block = fitCertificateText(text, fonts, {
      width: areaWidth,
      height,
      maxSize,
      minSize,
      fieldName
    });
    for (const [index, line] of block.lines.entries()) {
      let x =
        align === "center"
          ? areaX + (areaWidth - width(line, fonts, block.size)) / 2
          : areaX;
      for (const run of runs(line, fonts)) {
        const y = top - block.size - index * block.lineHeight;
        const face = shapedFonts.get(run.font);
        if (face) {
          // PDF-LIB's text operator omits complex-script positioning offsets.
          // Preserve Fontkit's shaped glyphs AND offsets as printable vector outlines.
          const shaped = face.layout(run.text),
            factor = block.size / face.unitsPerEm;
          let pen = 0;
          shaped.glyphs.forEach((glyph, glyphIndex) => {
            const position = shaped.positions[glyphIndex],
              path = glyph.path.toSVG();
            if (path) {
              page.pushOperators(
                pushGraphicsState(),
                translate(
                  x + (pen + position.xOffset) * factor,
                  y + position.yOffset * factor
                ),
                scale(1, -1)
              );
              page.drawSvgPath(path, { x: 0, y: 0, scale: factor, color });
              page.pushOperators(popGraphicsState());
            }
            pen += position.xAdvance;
          });
        } else
          page.drawText(run.text, {
            x,
            y,
            font: run.font,
            size: block.size,
            color
          });
        x += runWidth(run, block.size);
      }
    }
    return block;
  };
  page.drawCircle({
    x: 396,
    y: 540,
    size: 20,
    color: primary
  });
  draw("A", 546, 28, 18, paper, { areaX: 376, areaWidth: 40 });
  draw("ASCENDRA", 510, 25, 14, primary);
  page.drawLine({
    start: { x: 300, y: 487 },
    end: { x: 492, y: 487 },
    thickness: 1.2,
    color: gold
  });
  draw("CERTIFICATE OF COMPLETION", 462, 42, 27, primary);
  draw("This certificate is proudly presented to", 421, 24, 13);
  const recipientBlock = draw(certificate.recipientName, 380, 62, 29, primary, {
    minSize: 8.5,
    fieldName: "Recipient name"
  });
  const recipientBottom =
    380 - recipientBlock.lines.length * recipientBlock.lineHeight;
  const courseIntroTop = recipientBottom - 10;
  draw(
    "for successfully completing the learning programme",
    courseIntroTop,
    22,
    13
  );
  const courseTop = courseIntroTop - 31;
  const organizationTop = 191;
  const courseHeight = Math.max(24, courseTop - organizationTop - 12);
  draw(certificate.courseTitle, courseTop, courseHeight, 22, primary, {
    minSize: 7.5,
    fieldName: "Course title"
  });
  draw(certificate.organizationName, organizationTop, 38, 13, muted, {
    minSize: 7.5,
    fieldName: "Organization name"
  });
  page.drawLine({
    start: { x: 216, y: 145 },
    end: { x: 576, y: 145 },
    thickness: 0.7,
    color: pale
  });
  const issued = new Date(certificate.issuedAt);
  if (Number.isNaN(issued.getTime()))
    throw new Error("The certificate issue date is invalid.");
  draw(`Issued ${issued.toISOString().slice(0, 10)}`, 136, 22, 11);
  draw(`Certificate number  ${certificate.number}`, 113, 22, 10);
  draw(
    certificate.status === "revoked"
      ? "REVOKED - scan the code to confirm current status"
      : "Scan the code to verify this certificate online",
    83,
    22,
    9,
    muted,
    { areaX: 68, areaWidth: 510 }
  );
  const verifyUrl =
    verificationUrl ??
    new URL(
      `/verify-certificate/${encodeURIComponent(certificate.verificationRef)}`,
      verificationOrigin
    ).toString();
  if (verificationQrDataUrl) {
    const base64 = verificationQrDataUrl.split(",")[1];
    if (!base64) throw new Error("The certificate QR code is invalid.");
    const qrBytes = Uint8Array.from(atob(base64), (character) =>
      character.charCodeAt(0)
    );
    const qrImage = await document.embedPng(qrBytes);
    page.drawRectangle({
      x: 644,
      y: 50,
      width: 100,
      height: 112,
      color: rgb(1, 1, 1),
      borderColor: pale,
      borderWidth: 0.8
    });
    page.drawImage(qrImage, { x: 654, y: 67, width: 80, height: 80 });
    draw("SCAN TO VERIFY", 59, 12, 7.5, primary, {
      areaX: 644,
      areaWidth: 100
    });
  }
  draw(`Verify: ${verifyUrl}`, 59, 28, 7.5, muted, {
    areaX: 68,
    areaWidth: 510
  });
  return document.save();
}
