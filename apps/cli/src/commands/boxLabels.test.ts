import { describe, expect, it } from "vitest";
import { openDb } from "@parts-warehouse/db";
import { renderLabelSvg } from "@parts-warehouse/labels";
import { importParts } from "./import.js";
import { BOX_LAYOUT, boxAsPart, selectBoxes } from "./boxLabels.js";

const csv = [
  "Code,Module,Module name,Sub-assembly,Sub-assembly name,Group,Group name,Part,Revision,Part name,Qty per build,Notes",
  "A02-001-001,A,Chassis,A02,Blade,001,Plates,01,0,Blade plate,1,",
  "A01-001-001,A,Chassis,A01,Tracks,001,Grousers,01,0,Grouser,40,",
].join("\n");

function db() {
  const d = openDb(":memory:");
  importParts(d, csv);
  return d;
}

describe("selectBoxes", () => {
  it("returns only sub-assemblies, sorted, with their module line", () => {
    expect(selectBoxes(db(), { codes: [], all: true })).toEqual([
      { code: "A01", name: "Tracks", module: "A · Chassis" },
      { code: "A02", name: "Blade", module: "A · Chassis" },
    ]);
  });

  it("picks given codes (any case)", () => {
    expect(selectBoxes(db(), { codes: ["a02"], all: false })).toEqual([
      { code: "A02", name: "Blade", module: "A · Chassis" },
    ]);
  });

  it("rejects unknown codes, non-sub-assemblies and an empty selection", () => {
    expect(() => selectBoxes(db(), { codes: ["A09"], all: false })).toThrow(
      "Unknown sub-assemblies: A09. Sub-assemblies: A01, A02",
    );
    expect(() => selectBoxes(db(), { codes: ["A01-001"], all: false })).toThrow("A01-001");
    expect(() => selectBoxes(db(), { codes: [], all: false })).toThrow();
  });
});

describe("BOX_LAYOUT", () => {
  it("renders the name, module line, code and a QR code", () => {
    const svg = renderLabelSvg(
      BOX_LAYOUT,
      boxAsPart({ code: "A01", name: "Tracks", module: "A · Chassis" }),
    );
    expect(svg).toContain(">Tracks<");
    expect(svg).toContain(">A · Chassis<");
    expect(svg).toContain(">A01<");
    expect(svg).toMatch(/<svg x="10\.63" y="34\.25" width="37\.5" height="37\.5"/);
  });
});
