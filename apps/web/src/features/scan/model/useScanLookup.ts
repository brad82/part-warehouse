import { useState } from "react";
import { parseScan, type ScanResult } from "@parts-warehouse/shared";

/**
 * Turns raw scanned text into a confirmed part code or location ID.
 * `lookup` resolves whether it exists; `onFound` fires for a known one
 * (and may reject with a readable message). Owns the error message for
 * unreadable or unknown codes.
 */
export function useScanLookup(
  lookup: (scan: ScanResult) => Promise<boolean>,
  onFound: (scan: ScanResult) => void | Promise<void>,
) {
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function handle(text: string) {
    const scan = parseScan(text);
    if (!scan) {
      setError(`Not a part or location code: "${text.trim()}"`);
      return;
    }
    setChecking(true);
    try {
      if (await lookup(scan)) {
        setError(null);
        await onFound(scan);
      } else {
        setError(
          `${scan.kind === "part" ? "Part" : "Location"} not found: ${scan.code}`,
        );
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setChecking(false);
    }
  }

  return { error, checking, handle, clearError: () => setError(null) };
}
