import { PDFDocument, StandardFonts } from "pdf-lib";

export async function createReaderPdf(
  pages = ["Ascendra reader test document"]
) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  for (const text of pages) {
    const page = pdf.addPage([612, 792]);
    page.drawText(text, { x: 54, y: 720, size: 18, font });
  }

  return Buffer.from(await pdf.save());
}
