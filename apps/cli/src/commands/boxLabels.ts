/**
 * Box labels: one per sub-assembly (A01 Tracks), on the bag label's DYMO
 * 30857 badge, as a PDF to print by hand with `lp`. Not a stored template,
 * so it stays out of the app.
 */
import { writeFileSync } from "node:fs";
import type Database from "better-sqlite3";
import { groupingsRepository, openDb } from "@parts-warehouse/db";
import { renderLabelsPdf } from "@parts-warehouse/label-pdf";
import { labelPageSheet, measureText } from "@parts-warehouse/labels";
import type { LabelLayout, Part } from "@parts-warehouse/shared";

const WIDTH = 58.76;
const CODE_PT = 48;

/** The renderer only left-aligns text; centres a sub-assembly code (always 3 chars). */
const codeX = +((WIDTH - measureText("A00", "mono-bold", CODE_PT)) / 2).toFixed(2);

export const BOX_LAYOUT: LabelLayout = {
  widthMm: WIDTH,
  heightMm: 101.6,
  elements: [
    { type: "text", text: "{module}", x: 3.8, y: 10.6, width: 51, font: "sans", fontSizePt: 10, lineHeight: 4, maxLines: 1 },
    { type: "text", text: "{name}", x: 3.8, y: 19, width: 51, font: "sans-bold", fontSizePt: 18, lineHeight: 7, maxLines: 2 },
    { type: "barcode", symbology: "qrcode", field: "code", x: 10.63, y: 34.25, width: 37.5, height: 37.5 },
    { type: "text", text: "{code}", x: codeX, y: 95, width: 51, font: "mono-bold", fontSizePt: CODE_PT, lineHeight: 17, maxLines: 1 },
  ],
};

/** What a box label prints: its sub-assembly's code, name and module line. */
export type Box = { code: string; name: string; module: string };

/** Sub-assemblies named by `codes`, or all of them, sorted by code. */
export function selectBoxes(
  db: Database.Database,
  { codes, all }: { codes: string[]; all: boolean },
): Box[] {
  if (!codes.length && !all) throw new Error("Give sub-assembly codes or --all");
  const groupings = groupingsRepository(db).listGroupings();
  const byId = new Map(groupings.map((g) => [g.id, g]));
  const subs = groupings.filter((g) => g.taxonomy === "subassembly");
  const wanted = all ? subs : codes.map((c) => byId.get(c.toUpperCase()));
  const missing = codes.filter((_c, i) => !all && wanted[i]?.taxonomy !== "subassembly");
  if (missing.length) {
    throw new Error(
      `Unknown sub-assemblies: ${missing.join(", ")}. ` +
        `Sub-assemblies: ${subs.map((s) => s.id).join(", ")}`,
    );
  }
  return wanted
    .map((g) => {
      const mod = byId.get(g!.parentId ?? "");
      return {
        code: g!.id,
        name: g!.name,
        module: mod ? `${mod.id} · ${mod.name}` : "",
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** A box as the renderer's part: unknown fields (`module`) come from attributes. */
export function boxAsPart(box: Box): Part {
  return {
    code: box.code,
    name: box.name,
    attributes: { module: box.module },
  } as unknown as Part;
}

export async function runBoxLabels({
  dbPath,
  codes,
  all,
  outPath,
}: {
  dbPath: string;
  codes: string[];
  all: boolean;
  outPath: string;
}) {
  const db = openDb(dbPath);
  let boxes: Box[];
  try {
    boxes = selectBoxes(db, { codes, all });
  } finally {
    db.close();
  }
  const { pdf } = await renderLabelsPdf(boxes.map(boxAsPart), {
    template: BOX_LAYOUT,
    sheet: labelPageSheet(BOX_LAYOUT),
  });
  writeFileSync(outPath, pdf);
  console.log(`Wrote ${boxes.length} box label${boxes.length === 1 ? "" : "s"} to ${outPath}`);
  console.log(`Print: lp -d <printer> -o media=w167h288 "${outPath}"`);
}
