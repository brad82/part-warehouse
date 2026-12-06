import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import { labelPageSize, renderLabelSvg } from "@parts-warehouse/labels";
import {
  type LabelAssets,
  type LabelData,
  type LabelLayout,
} from "@parts-warehouse/shared";

const MM_TO_PT = 72 / 25.4;

// The SVG's fonts, as standard PDF fonts (same metrics the template wraps with).
function pdfFont(family: string, bold: boolean): string {
  if (/courier|mono/i.test(family)) return bold ? "Courier-Bold" : "Courier";
  return bold ? "Helvetica-Bold" : "Helvetica";
}

/**
 * One label per page, for label printers (Dymo, Brother) that feed a label
 * per page. A rotated template turns onto a page of its size on its side:
 * at 90 the label's top edge runs down the page's right side, at 270 down
 * its left. Returns the PDF and page count. `parts` may be locations too;
 * `assets` gives each one's images (e.g. a part's render).
 */
export function renderLabelsPdf<T extends LabelData>(
  parts: T[],
  {
    template,
    assets,
  }: {
    template: LabelLayout;
    assets?: (item: T) => LabelAssets;
  },
): Promise<{ pdf: Buffer; pages: number }> {
  const w = template.widthMm * MM_TO_PT;
  const h = template.heightMm * MM_TO_PT;
  const page = labelPageSize(template);
  const doc = new PDFDocument({
    size: [page.widthMm * MM_TO_PT, page.heightMm * MM_TO_PT],
    margin: 0,
    autoFirstPage: false,
    info: { Title: "Parts Warehouse labels" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) =>
    doc.on("end", () => resolve(Buffer.concat(chunks))),
  );

  for (const part of parts) {
    doc.addPage();
    doc.save();
    // Label (x, y) → page: 90 is (h − y, x), 270 is (y, w − x).
    if (template.rotation === 90) doc.transform(0, 1, -1, 0, h, 0);
    if (template.rotation === 270) doc.transform(0, -1, 1, 0, 0, w);
    SVGtoPDF(doc, renderLabelSvg(template, part, assets?.(part)), 0, 0, {
      width: w,
      height: h,
      fontCallback: pdfFont,
    });
    doc.restore();
  }
  doc.end();
  return done.then((pdf) => ({ pdf, pages: parts.length }));
}
