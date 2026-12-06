import type { LabelLayout } from "@parts-warehouse/shared";

/**
 * The printed page for `label`: its own size, or turned on its side when
 * `rotation` is 90 or 270 (what the printer driver's paper size matches).
 */
export function labelPageSize(label: LabelLayout): {
  widthMm: number;
  heightMm: number;
} {
  const { widthMm, heightMm, rotation = 0 } = label;
  return rotation === 0
    ? { widthMm, heightMm }
    : { widthMm: heightMm, heightMm: widthMm };
}
