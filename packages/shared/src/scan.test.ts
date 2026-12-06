import { describe, expect, it } from "vitest";
import { parseScan } from "./scan.js";

describe("parseScan", () => {
  it("accepts a bare part code", () => {
    expect(parseScan("A01-001-001")).toEqual({ kind: "part", code: "A01-001-001" });
  });

  it("trims scanner whitespace and normalizes case", () => {
    expect(parseScan("  a06-050-004\r\n")).toEqual({ kind: "part", code: "A06-050-004" });
  });

  it("extracts a code from a URL", () => {
    expect(parseScan("http://localhost:3000/parts/A03-002-001")).toEqual({
      kind: "part",
      code: "A03-002-001",
    });
  });

  it("recognises a location ID", () => {
    expect(parseScan("loc-0007")).toEqual({ kind: "location", code: "LOC-0007" });
    expect(parseScan("http://x/locations/LOC-12345")).toEqual({
      kind: "location",
      code: "LOC-12345",
    });
  });

  it("rejects junk", () => {
    expect(parseScan("hello")).toBeNull();
    expect(parseScan("A01-001")).toBeNull();
    expect(parseScan("LOC-12")).toBeNull();
  });
});
