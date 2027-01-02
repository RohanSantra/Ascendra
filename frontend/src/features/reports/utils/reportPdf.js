import "regenerator-runtime/runtime.js";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  buildReportPresentation,
  reportLabel,
  reportValue
} from "./reportPresentation.js";

const PAGE = { width: 842, height: 595, margin: 40 };
const COLORS = {
  ink: rgb(0.12, 0.16, 0.2),
  muted: rgb(0.36, 0.41, 0.45),
  border: rgb(0.84, 0.87, 0.88),
  accent: rgb(0.12, 0.38, 0.34),
  tint: rgb(0.94, 0.97, 0.96),
  white: rgb(1, 1, 1),
  series: [
    rgb(0.12, 0.38, 0.34),
    rgb(0.2, 0.42, 0.68),
    rgb(0.68, 0.38, 0.16),
    rgb(0.48, 0.35, 0.65),
    rgb(0.18, 0.52, 0.47),
    rgb(0.72, 0.36, 0.4),
    rgb(0.42, 0.48, 0.22),
    rgb(0.35, 0.43, 0.5),
    rgb(0.63, 0.48, 0.25),
    rgb(0.34, 0.38, 0.65)
  ]
};
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function pdfText(value) {
  return [...String(value ?? "Not available").normalize("NFC")]
    .map((character) => (character.codePointAt(0) <= 0x1f ? " " : character))
    .join("");
}

function safeFilePart(value) {
  return (
    pdfText(value)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "report"
  );
}

async function loadFontBytes(fontBytes) {
  if (fontBytes) return fontBytes.map((bytes) => Uint8Array.from(bytes));
  const baseUrl = import.meta.env.BASE_URL || "/";
  const load = async (filename) => {
    const response = await fetch(`${baseUrl}fonts/certificates/${filename}`, {
      credentials: "same-origin"
    });
    if (!response.ok)
      throw new Error(
        "Report fonts could not be loaded. Please try again before exporting."
      );
    return response.arrayBuffer();
  };
  const loaded = await Promise.all([
    load("NotoSans-Regular.ttf"),
    load("NotoSansDevanagari-Regular.ttf")
  ]);
  return loaded.map((bytes) => new Uint8Array(bytes));
}

function makeFont(font, bytes) {
  const face = fontkit.create(new Uint8Array(bytes));
  return {
    font,
    face,
    characters: new Set(face.characterSet)
  };
}

function fontRuns(text, fonts) {
  const runs = [];
  for (const { segment } of graphemes.segment(text)) {
    const preferDevanagari = /\p{Script=Devanagari}/u.test(segment);
    const preferred = preferDevanagari ? fonts.devanagari : fonts.latin;
    const alternate = preferDevanagari ? fonts.latin : fonts.devanagari;
    const supports = (candidate) =>
      [...segment].every(
        (character) =>
          /[\u200c\u200d]/u.test(character) ||
          candidate.characters.has(character.codePointAt(0))
      );
    const selected = supports(preferred)
      ? preferred
      : supports(alternate)
        ? alternate
        : null;
    if (!selected)
      throw new Error(
        `The report PDF font does not support "${segment}". Use a supported script or export CSV.`
      );
    const last = runs.at(-1);
    if (last?.font === selected) last.text += segment;
    else runs.push({ font: selected, text: segment });
  }
  return runs;
}

function runWidth(run, size) {
  const positions = run.font.face.layout(run.text).positions;
  return (
    (positions.reduce((sum, position) => sum + position.xAdvance, 0) * size) /
    run.font.face.unitsPerEm
  );
}

function textWidth(text, fonts, size) {
  return fontRuns(pdfText(text), fonts).reduce(
    (total, run) => total + runWidth(run, size),
    0
  );
}

function drawText(page, text, options, fonts) {
  const clean = pdfText(text);
  let x = options.x;
  for (const run of fontRuns(clean, fonts)) {
    page.drawText(run.text, { ...options, x, font: run.font.font });
    x += runWidth(run, options.size);
  }
}

function wrapText(text, fonts, size, maxWidth) {
  const words = pdfText(text).split(/\s+/u).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (!line || textWidth(next, fonts, size) <= maxWidth) {
      if (textWidth(next, fonts, size) <= maxWidth) {
        line = next;
        continue;
      }
    }
    if (line) lines.push(line);
    line = "";
    for (const { segment } of graphemes.segment(word)) {
      const candidate = line + segment;
      if (line && textWidth(candidate, fonts, size) > maxWidth) {
        lines.push(line);
        line = segment;
      } else line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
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
  periodLabel,
  fontBytes
}) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [latinBytes, devanagariBytes] = await loadFontBytes(fontBytes);
  const [latinFont, devanagariFont] = await Promise.all([
    pdf.embedFont(latinBytes),
    pdf.embedFont(devanagariBytes)
  ]);
  const fonts = {
    latin: makeFont(latinFont, latinBytes),
    devanagari: makeFont(devanagariFont, devanagariBytes)
  };
  const presentation = buildReportPresentation(data, reportKey);
  const logoImage = await embedOrganizationLogo(pdf, organizationLogo);
  const pages = [];
  let page;
  let y;

  pdf.setTitle(`${reportTitle} - ${organizationName || "Organization"}`);
  pdf.setSubject(`Organization report for ${periodLabel}`);
  pdf.setAuthor("Ascendra");
  pdf.setCreator("Ascendra organization reporting");
  pdf.setCreationDate(new Date());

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
    drawText(
      page,
      "ASCENDRA  /  ORGANIZATION REPORT",
      {
        x: PAGE.margin,
        y,
        size: 8,
        color: COLORS.accent
      },
      fonts
    );
    if (logoImage) {
      const scale = Math.min(34 / logoImage.width, 34 / logoImage.height);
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
    drawText(
      page,
      reportTitle,
      {
        x: PAGE.margin,
        y,
        size: 20,
        color: COLORS.ink
      },
      fonts
    );
    y -= 25;
    drawText(
      page,
      organizationName || "Organization",
      {
        x: PAGE.margin,
        y,
        size: 10,
        color: COLORS.muted
      },
      fonts
    );
    y -= 16;
    drawText(
      page,
      `Reporting period: ${periodLabel}`,
      {
        x: PAGE.margin,
        y,
        size: 9,
        color: COLORS.muted
      },
      fonts
    );
    y -= 25;
  }

  function ensure(height) {
    if (!page || y - height < PAGE.margin + 25) addPage();
  }

  function section(title) {
    ensure(32);
    y -= 5;
    drawText(
      page,
      title,
      {
        x: PAGE.margin,
        y,
        size: 12,
        color: COLORS.ink
      },
      fonts
    );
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
    const lines = wrapText(text, fonts, size, width);
    ensure(lines.length * (size + 3) + 5);
    for (const line of lines) {
      drawText(
        page,
        line,
        {
          x: PAGE.margin + indent,
          y,
          size,
          color
        },
        fonts
      );
      y -= size + 3;
    }
    y -= 3;
  }

  function drawTable(title, columns, rows) {
    section(title);
    if (!rows.length) {
      paragraph("No records were returned for this period.", {
        color: COLORS.muted
      });
      return;
    }
    const tableWidth = PAGE.width - 2 * PAGE.margin;
    const weights = columns.map((_, index) => (index === 0 ? 1.7 : 1));
    const totalWeight = weights.reduce((sum, value) => sum + value, 0);
    const widths = weights.map((weight) => (tableWidth * weight) / totalWeight);
    const fontSize = columns.length > 7 ? 6.5 : 7.5;
    const cellPadding = 4;

    function drawHeader() {
      const lines = columns.map((column, index) =>
        wrapText(column, fonts, fontSize, widths[index] - cellPadding * 2)
      );
      const height = Math.max(
        16,
        ...lines.map((items) => items.length * (fontSize + 1.5) + 6)
      );
      page.drawRectangle({
        x: PAGE.margin,
        y: y - height,
        width: tableWidth,
        height,
        color: COLORS.tint,
        borderColor: COLORS.border,
        borderWidth: 0.5
      });
      let x = PAGE.margin;
      lines.forEach((items, index) => {
        items.forEach((line, lineIndex) =>
          drawText(
            page,
            line,
            {
              x: x + cellPadding,
              y: y - 10 - lineIndex * (fontSize + 1.5),
              size: fontSize,
              color: COLORS.ink
            },
            fonts
          )
        );
        x += widths[index];
      });
      y -= height;
    }

    drawHeader();
    rows.forEach((row, rowIndex) => {
      const lines = row.map((value, index) =>
        wrapText(value ?? "", fonts, fontSize, widths[index] - cellPadding * 2)
      );
      const height = Math.max(
        15,
        ...lines.map((items) => items.length * (fontSize + 1.5) + 6)
      );
      if (y - height < PAGE.margin + 25) {
        addPage();
        section(title);
        drawHeader();
      }
      if (rowIndex % 2 === 1)
        page.drawRectangle({
          x: PAGE.margin,
          y: y - height,
          width: tableWidth,
          height,
          color: rgb(0.985, 0.99, 0.99)
        });
      let x = PAGE.margin;
      lines.forEach((items, index) => {
        items.forEach((line, lineIndex) =>
          drawText(
            page,
            line,
            {
              x: x + cellPadding,
              y: y - 9 - lineIndex * (fontSize + 1.5),
              size: fontSize,
              color: COLORS.ink
            },
            fonts
          )
        );
        x += widths[index];
      });
      page.drawLine({
        start: { x: PAGE.margin, y: y - height },
        end: { x: PAGE.width - PAGE.margin, y: y - height },
        color: COLORS.border,
        thickness: 0.35
      });
      y -= height;
    });
    y -= 9;
  }

  addPage();
  paragraph(`Generated ${reportValue(data?.generatedAt, "date")}`, {
    size: 8,
    color: COLORS.muted
  });
  if (presentation.methodology) {
    section("Methodology");
    paragraph(presentation.methodology, { size: 8, color: COLORS.muted });
  }

  if (presentation.metrics.length) {
    section("Key measures");
    const columns = 3;
    const gap = 10;
    const cardWidth =
      (PAGE.width - 2 * PAGE.margin - gap * (columns - 1)) / columns;
    for (let index = 0; index < presentation.metrics.length; index += columns) {
      ensure(50);
      const row = presentation.metrics.slice(index, index + columns);
      row.forEach((item, column) => {
        const x = PAGE.margin + column * (cardWidth + gap);
        page.drawRectangle({
          x,
          y: y - 43,
          width: cardWidth,
          height: 43,
          color: COLORS.tint,
          borderColor: COLORS.border,
          borderWidth: 0.5
        });
        drawText(
          page,
          item.label,
          {
            x: x + 9,
            y: y - 14,
            size: 8,
            color: COLORS.muted
          },
          fonts
        );
        drawText(
          page,
          reportValue(item.value, item.key),
          {
            x: x + 9,
            y: y - 32,
            size: 12,
            color: COLORS.ink
          },
          fonts
        );
      });
      y -= 51;
    }
  }

  for (const distribution of presentation.distributions) {
    const values = Object.entries(distribution.values ?? {}).filter(
      ([, value]) => typeof value === "number" || value == null
    );
    drawTable(
      distribution.title,
      ["Category", "Count"],
      values.map(([key, value]) => [
        reportLabel(key),
        value == null ? "" : reportValue(value)
      ])
    );
  }

  if (presentation.trends.length) {
    section("Activity over time");
    const periods = [
      ...new Set(
        presentation.trends.flatMap((item) =>
          item.points.map((point) => point.period)
        )
      )
    ].sort();
    const max = Math.max(
      1,
      ...presentation.trends.flatMap((item) =>
        item.points.map((point) => point.count)
      )
    );
    const chartWidth = PAGE.width - 2 * PAGE.margin - 30;
    const chartHeight = 130;
    const legendLines = Math.max(1, Math.ceil(presentation.trends.length / 5));
    ensure(chartHeight + legendLines * 13 + 40);

    let legendX = PAGE.margin;
    let legendY = y - 2;
    for (const [index, series] of presentation.trends.entries()) {
      const labelWidth = textWidth(series.title, fonts, 7);
      const itemWidth = 16 + labelWidth + 18;
      if (legendX + itemWidth > PAGE.width - PAGE.margin) {
        legendX = PAGE.margin;
        legendY -= 13;
      }
      page.drawLine({
        start: { x: legendX, y: legendY + 2 },
        end: { x: legendX + 10, y: legendY + 2 },
        color: COLORS.series[index % COLORS.series.length],
        thickness: 2
      });
      drawText(
        page,
        series.title,
        {
          x: legendX + 14,
          y: legendY,
          size: 7,
          color: COLORS.muted
        },
        fonts
      );
      legendX += itemWidth;
    }

    const chartLeft = PAGE.margin + 30;
    const chartTop = legendY - 10;
    const chartBottom = chartTop - chartHeight;
    const plotWidth = chartWidth;
    for (let tick = 0; tick <= 4; tick += 1) {
      const value = (max * tick) / 4;
      const tickY = chartBottom + (chartHeight * tick) / 4;
      page.drawLine({
        start: { x: chartLeft, y: tickY },
        end: { x: chartLeft + plotWidth, y: tickY },
        color: COLORS.border,
        thickness: 0.45
      });
      drawText(
        page,
        reportValue(value),
        {
          x: PAGE.margin,
          y: tickY - 2,
          size: 6.5,
          color: COLORS.muted
        },
        fonts
      );
    }
    page.drawLine({
      start: { x: chartLeft, y: chartBottom },
      end: { x: chartLeft, y: chartTop },
      color: COLORS.muted,
      thickness: 0.6
    });

    const slot = plotWidth / Math.max(periods.length - 1, 1);
    presentation.trends.forEach((series, seriesIndex) => {
      const lookup = new Map(
        series.points.map((point) => [point.period, point.count])
      );
      let previous = null;
      periods.forEach((period, index) => {
        const value = lookup.get(period);
        if (!isNumericValue(value)) {
          previous = null;
          return;
        }
        const point = {
          x: chartLeft + index * slot,
          y: chartBottom + (value / max) * chartHeight
        };
        if (previous)
          page.drawLine({
            start: previous,
            end: point,
            color: COLORS.series[seriesIndex % COLORS.series.length],
            thickness: 1.8
          });
        page.drawCircle({
          x: point.x,
          y: point.y,
          size: 2,
          color: COLORS.series[seriesIndex % COLORS.series.length]
        });
        previous = point;
      });
    });
    const labelInterval = Math.max(1, Math.ceil(periods.length / 12));
    periods.forEach((period, index) => {
      if (index % labelInterval !== 0 && index !== periods.length - 1) return;
      const x = chartLeft + index * slot;
      drawText(
        page,
        period,
        {
          x: Math.max(PAGE.margin, x - 17),
          y: chartBottom - 12,
          size: 6.5,
          color: COLORS.muted
        },
        fonts
      );
    });
    y = chartBottom - 28;

    drawTable(
      "Monthly series",
      ["Period", ...presentation.trends.map((item) => item.title)],
      periods.map((period) => [
        period,
        ...presentation.trends.map(
          (item) =>
            item.points.find((point) => point.period === period)?.count ?? ""
        )
      ])
    );
  }

  for (const collection of presentation.records) {
    const columns = collection.columns;
    drawTable(
      collection.title,
      columns.map(([, label]) => label),
      collection.rows.map((row) =>
        columns.map(([key]) =>
          row?.[key] == null ? "" : reportValue(row[key], key)
        )
      )
    );
  }

  pages.forEach((item, index) => {
    item.drawLine({
      start: { x: PAGE.margin, y: 25 },
      end: { x: PAGE.width - PAGE.margin, y: 25 },
      color: COLORS.border,
      thickness: 0.5
    });
    drawText(
      item,
      "Confidential organization report",
      {
        x: PAGE.margin,
        y: 12,
        size: 7,
        color: COLORS.muted
      },
      fonts
    );
    drawText(
      item,
      `Page ${index + 1} of ${pages.length}`,
      {
        x: PAGE.width - PAGE.margin - 70,
        y: 12,
        size: 7,
        color: COLORS.muted
      },
      fonts
    );
  });

  const bytes = await pdf.save();
  return {
    bytes,
    filename: `ascendra-${safeFilePart(reportKey)}-${safeFilePart(periodLabel)}-${new Date().toISOString().slice(0, 10)}.pdf`
  };
}

function isNumericValue(value) {
  return typeof value === "number" && Number.isFinite(value);
}
