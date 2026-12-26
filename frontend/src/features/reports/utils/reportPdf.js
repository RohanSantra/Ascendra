import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  buildReportPresentation,
  reportLabel,
  reportRecord,
  reportValue
} from "./reportPresentation.js";

const PAGE = { width: 612, height: 792, margin: 46 };
const COLORS = {
  ink: rgb(0.12, 0.16, 0.2),
  muted: rgb(0.36, 0.41, 0.45),
  border: rgb(0.84, 0.87, 0.88),
  accent: rgb(0.12, 0.38, 0.34),
  tint: rgb(0.94, 0.97, 0.96),
  white: rgb(1, 1, 1)
};

function pdfText(value) {
  return String(value ?? "Not available")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u00b7]/g, " | ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
}

function wrapText(text, font, size, maxWidth) {
  const words = pdfText(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function safeFilePart(value) {
  return (
    pdfText(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "report"
  );
}

async function embedOrganizationLogo(pdf, logo) {
  if (!logo?.url || typeof fetch !== "function") return null;
  try {
    const response = await fetch(logo.url, {
      credentials: "omit",
      referrerPolicy: "no-referrer"
    });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (blob.size < 1 || blob.size > 5 * 1024 * 1024) return null;
    const mimeType = blob.type || logo.mimeType;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (mimeType === "image/png") return await pdf.embedPng(bytes);
    if (mimeType === "image/jpeg") return await pdf.embedJpg(bytes);
    if (mimeType !== "image/webp" || typeof createImageBitmap !== "function")
      return null;

    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(bitmap, 0, 0);
      const png = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      return png ? await pdf.embedPng(await png.arrayBuffer()) : null;
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

export async function createOrganizationReportPdf({
  data,
  reportKey,
  reportTitle,
  organizationName,
  organizationLogo,
  periodLabel
}) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const presentation = buildReportPresentation(data, reportKey);
  const logoImage = await embedOrganizationLogo(pdf, organizationLogo);
  const pages = [];
  let page;
  let y;

  function addPage() {
    page = pdf.addPage([PAGE.width, PAGE.height]);
    pages.push(page);
    y = PAGE.height - PAGE.margin;
    page.drawRectangle({
      x: PAGE.margin,
      y: y - 4,
      width: 42,
      height: 4,
      color: COLORS.accent
    });
    y -= 20;
    page.drawText("ASCENDRA  /  ORGANIZATION REPORT", {
      x: PAGE.margin,
      y,
      font: bold,
      size: 8,
      color: COLORS.accent
    });
    if (logoImage) {
      const scale = Math.min(32 / logoImage.width, 32 / logoImage.height);
      const width = logoImage.width * scale;
      const height = logoImage.height * scale;
      page.drawImage(logoImage, {
        x: PAGE.width - PAGE.margin - width,
        y: PAGE.height - PAGE.margin - height,
        width,
        height
      });
    }
    y -= 26;
    page.drawText(pdfText(reportTitle), {
      x: PAGE.margin,
      y,
      font: bold,
      size: 20,
      color: COLORS.ink,
      maxWidth: PAGE.width - 2 * PAGE.margin
    });
    y -= 25;
    page.drawText(pdfText(organizationName || "Organization"), {
      x: PAGE.margin,
      y,
      font: bold,
      size: 10,
      color: COLORS.muted
    });
    y -= 16;
    page.drawText(`Reporting period: ${pdfText(periodLabel)}`, {
      x: PAGE.margin,
      y,
      font: regular,
      size: 9,
      color: COLORS.muted
    });
    y -= 25;
  }

  function ensure(height) {
    if (!page || y - height < PAGE.margin + 24) addPage();
  }

  function section(title) {
    ensure(32);
    y -= 5;
    page.drawText(pdfText(title), {
      x: PAGE.margin,
      y,
      font: bold,
      size: 12,
      color: COLORS.ink
    });
    y -= 9;
    page.drawLine({
      start: { x: PAGE.margin, y },
      end: { x: PAGE.width - PAGE.margin, y },
      thickness: 0.7,
      color: COLORS.border
    });
    y -= 16;
  }

  function paragraph(text, { indent = 0, size = 9, color = COLORS.ink } = {}) {
    const width = PAGE.width - 2 * PAGE.margin - indent;
    const lines = wrapText(text, regular, size, width);
    ensure(lines.length * (size + 3) + 5);
    for (const line of lines) {
      page.drawText(line, {
        x: PAGE.margin + indent,
        y,
        font: regular,
        size,
        color
      });
      y -= size + 3;
    }
    y -= 3;
  }

  addPage();
  paragraph(`Generated ${reportValue(data?.generatedAt, "date")}`, {
    size: 8,
    color: COLORS.muted
  });

  if (presentation.metrics.length) {
    section("Key measures");
    const columns = 2;
    const gap = 10;
    const cardWidth = (PAGE.width - 2 * PAGE.margin - gap) / columns;
    for (let index = 0; index < presentation.metrics.length; index += 2) {
      ensure(52);
      const row = presentation.metrics.slice(index, index + columns);
      row.forEach((metric, column) => {
        const x = PAGE.margin + column * (cardWidth + gap);
        page.drawRectangle({
          x,
          y: y - 42,
          width: cardWidth,
          height: 42,
          color: COLORS.tint,
          borderColor: COLORS.border,
          borderWidth: 0.5
        });
        page.drawText(pdfText(metric.label), {
          x: x + 9,
          y: y - 14,
          font: regular,
          size: 8,
          color: COLORS.muted,
          maxWidth: cardWidth - 18
        });
        page.drawText(pdfText(reportValue(metric.value, metric.key)), {
          x: x + 9,
          y: y - 32,
          font: bold,
          size: 12,
          color: COLORS.ink,
          maxWidth: cardWidth - 18
        });
      });
      y -= 51;
    }
  }

  for (const distribution of presentation.distributions) {
    section(distribution.title);
    const values = Object.entries(distribution.values ?? {}).filter(
      ([, value]) => value == null || typeof value !== "object"
    );
    if (!values.length)
      paragraph("No distribution values were returned.", {
        color: COLORS.muted
      });
    for (const [key, value] of values) {
      paragraph(`${reportLabel(key)}: ${reportValue(value, key)}`, {
        indent: 8
      });
    }
  }

  for (const trend of presentation.trends) {
    section(trend.title);
    const points = trend.points;
    const max = Math.max(1, ...points.map((point) => point.count));
    const chartWidth = PAGE.width - 2 * PAGE.margin;
    const chartHeight = 98;
    ensure(chartHeight + 48);
    const chartY = y - chartHeight;
    page.drawLine({
      start: { x: PAGE.margin, y: chartY },
      end: { x: PAGE.margin + chartWidth, y: chartY },
      color: COLORS.border,
      thickness: 0.7
    });
    const slot = chartWidth / Math.max(points.length, 1);
    const barWidth = Math.max(2, Math.min(18, slot * 0.62));
    points.forEach((point, index) => {
      const height = Math.max(1.5, (point.count / max) * (chartHeight - 20));
      const x = PAGE.margin + index * slot + (slot - barWidth) / 2;
      page.drawRectangle({
        x,
        y: chartY,
        width: barWidth,
        height,
        color: COLORS.accent
      });
      if (points.length <= 12) {
        const label = pdfText(point.period).slice(0, 8);
        page.drawText(label, {
          x: PAGE.margin + index * slot,
          y: chartY - 12,
          font: regular,
          size: 6,
          color: COLORS.muted,
          maxWidth: slot
        });
      }
    });
    y = chartY - (points.length <= 12 ? 22 : 7);
    paragraph(
      points.map((point) => `${point.period}: ${point.count}`).join("   |   "),
      {
        size: 7,
        color: COLORS.muted
      }
    );
  }

  for (const collection of presentation.records) {
    section(collection.title);
    if (!collection.rows.length) {
      paragraph("No records were returned for this period.", {
        color: COLORS.muted
      });
      continue;
    }
    collection.rows.forEach((row, index) => {
      const record = reportRecord(row, index);
      ensure(28);
      paragraph(record.name, { size: 9 });
      if (!record.fields.length) {
        paragraph("No additional details available.", {
          indent: 10,
          size: 8,
          color: COLORS.muted
        });
      } else {
        for (const [key, value] of record.fields) {
          paragraph(`${reportLabel(key)}: ${reportValue(value, key)}`, {
            indent: 10,
            size: 8,
            color: COLORS.muted
          });
        }
      }
      page.drawLine({
        start: { x: PAGE.margin + 8, y: y + 2 },
        end: { x: PAGE.width - PAGE.margin, y: y + 2 },
        color: COLORS.border,
        thickness: 0.4
      });
      y -= 8;
    });
  }

  for (const name of presentation.emptyRecords) {
    section(reportLabel(name));
    paragraph("No records were returned for this period.", {
      color: COLORS.muted
    });
  }

  pages.forEach((item, index) => {
    item.drawLine({
      start: { x: PAGE.margin, y: 28 },
      end: { x: PAGE.width - PAGE.margin, y: 28 },
      color: COLORS.border,
      thickness: 0.5
    });
    item.drawText("Confidential organization report", {
      x: PAGE.margin,
      y: 15,
      font: regular,
      size: 7,
      color: COLORS.muted
    });
    item.drawText(`Page ${index + 1} of ${pages.length}`, {
      x: PAGE.width - PAGE.margin - 70,
      y: 15,
      font: regular,
      size: 7,
      color: COLORS.muted
    });
  });

  const bytes = await pdf.save();
  return {
    bytes,
    filename: `ascendra-${safeFilePart(reportKey)}-${safeFilePart(periodLabel)}-${new Date().toISOString().slice(0, 10)}.pdf`
  };
}
