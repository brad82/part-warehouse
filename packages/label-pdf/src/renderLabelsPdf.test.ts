import { describe, expect, it } from "vitest";
import { type LabelLayout, type Part } from "@parts-warehouse/shared";
import { renderLabelsPdf } from "./renderLabelsPdf.js";

const part: Part = {
  code: "A01-001-001",
  groupId: "A01-001",
  part: "01",
  revision: 0,
  name: "Grouser",
  partTypeId: "printed",
  qtyPerBuild: 40,
  notes: null,
  onHand: 0,
  attributes: {},
  status: "planned",
  source: "csv",
  updatedAt: "",
  image: null,
  locationId: null,
  locationName: null,
};

// Dymo 30252, designed landscape and fed narrow edge first.
const address: LabelLayout = {
  widthMm: 88.9,
  heightMm: 27.686,
  rotation: 90,
  elements: [
    { type: "text", text: "{code}", x: 2, y: 6, width: 60, font: "sans", fontSizePt: 10, lineHeight: 4, maxLines: 1 },
  ],
};

const bag: LabelLayout = {
  widthMm: 58.76,
  heightMm: 101.6,
  elements: [
    { type: "image", source: "render", x: 3, y: 30, width: 50, height: 40 },
  ],
};

// 1×1 PNG.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const text = (pdf: Buffer) => pdf.toString("latin1");
const pageCount = (pdf: Buffer) => text(pdf).match(/\/Type \/Page\b/g)?.length;

describe("renderLabelsPdf", () => {
  it("puts one label per label-sized page", async () => {
    const { pdf, pages } = await renderLabelsPdf([part, part], {
      template: bag,
    });
    expect(pages).toBe(2);
    expect(pageCount(pdf)).toBe(2);
    // 58.76×101.6mm in points.
    expect(text(pdf)).toMatch(/\/MediaBox \[0 0 166\.56\d* 288\]/);
  });

  it("turns a rotated label onto a page on its side", async () => {
    const { pdf } = await renderLabelsPdf([part], { template: address });
    // 27.686×88.9mm in points: the driver's 30252 page (w79h252).
    expect(text(pdf)).toMatch(/\/MediaBox \[0 0 78\.4\d* 252(\.\d+)?\]/);
  });

  it("draws each part's render when given one", async () => {
    const without = await renderLabelsPdf([part], { template: bag });
    const withRender = await renderLabelsPdf([part], {
      template: bag,
      assets: () => ({ render: PNG }),
    });
    expect(text(without.pdf)).not.toContain("/Subtype /Image");
    expect(text(withRender.pdf)).toContain("/Subtype /Image");
  });
});
