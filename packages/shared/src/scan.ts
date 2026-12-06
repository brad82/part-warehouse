import { LOCATION_CODE_PATTERN, PART_CODE_PATTERN } from "./schemas.js";

/** What a scan found: a part code or a storage location ID. */
export type ScanResult =
  | { kind: "part"; code: string }
  | { kind: "location"; code: string };

/**
 * Pulls a part code or location ID out of scanned text. Accepts a bare
 * code (`A01-001-001`, `LOC-0001`) or any text containing one, e.g. a URL
 * ending `/parts/A01-001-001`. Returns null when neither is present.
 */
export function parseScan(text: string): ScanResult | null {
  const upper = text.trim().toUpperCase();
  const location = upper.match(LOCATION_CODE_PATTERN);
  if (location) return { kind: "location", code: location[0] };
  const part = upper.match(PART_CODE_PATTERN);
  return part ? { kind: "part", code: part[0] } : null;
}
