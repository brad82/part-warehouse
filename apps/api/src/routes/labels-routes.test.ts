import { afterEach, describe, expect, it } from "vitest";
import { groupingsRepository, openDb, partsRepository } from "@parts-warehouse/db";
import { buildServer } from "../app.js";
import type { PrintSystem } from "../lib/printers.js";

let app: Awaited<ReturnType<typeof buildServer>>;

type Job = Parameters<PrintSystem["print"]>[2] & { printer: string; pdf: Buffer };

async function start(withPrinter: boolean) {
  const db = openDb(":memory:");
  const repo = partsRepository(db);
  const groupings = groupingsRepository(db);
  groupings.upsertGrouping({ id: "A", taxonomy: "module", name: "Chassis", revision: 0, parentId: null });
  groupings.upsertGrouping({ id: "A01", taxonomy: "subassembly", name: "Tracks", revision: 0, parentId: "A" });
  groupings.upsertGrouping({ id: "A01-001", taxonomy: "group", name: "Grousers", revision: 0, parentId: "A01" });
  repo.upsertCatalogPart({
    code: "A01-001-001", groupId: "A01-001", part: "01", revision: 0, name: "Grouser",
    qtyPerBuild: 12, notes: null, source: "csv", attributes: {},
  });
  const jobs: Job[] = [];
  const printSystem: PrintSystem = {
    listPrinters: async () => [
      { name: "Test_Printer", enabled: true, status: "idle" },
      { name: "Small_Printer", enabled: true, status: "idle" },
    ],
    print: async (printer, pdf, opts) => void jobs.push({ printer, pdf, ...opts }),
  };
  app = await buildServer({ db, printSystem, logger: false });
  if (withPrinter) {
    await app.inject({
      method: "PUT",
      url: "/settings/label-printer",
      payload: { printer: "Test_Printer" },
    });
  }
  return jobs;
}

afterEach(() => app?.close());

const pdfPages = (body: Buffer) =>
  body.toString("latin1").match(/\/Type \/Page\b/g)?.length;

describe("labels routes", () => {
  it("renders a label-sized page per copy", async () => {
    await start(false);
    const res = await app.inject({
      method: "POST",
      url: "/labels/pdf",
      payload: { code: "A01-001-001", templateId: "bag", copies: 2 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.rawPayload.subarray(0, 4).toString()).toBe("%PDF");
    expect(pdfPages(res.rawPayload)).toBe(2);
    // The bag template is the Dymo driver page: 58.76×101.6mm.
    expect(res.rawPayload.toString("latin1")).toMatch(/\/MediaBox \[0 0 166\.56\d* 288\]/);
  });

  it("404s an unknown part or template", async () => {
    await start(false);
    const part = await app.inject({
      method: "POST",
      url: "/labels/pdf",
      payload: { code: "A09-999-999", templateId: "bag" },
    });
    expect(part.statusCode).toBe(404);
    const template = await app.inject({
      method: "POST",
      url: "/labels/pdf",
      payload: { code: "A01-001-001", templateId: "nope" },
    });
    expect(template.statusCode).toBe(404);
  });

  it("sends one label to the printer with the copies and label size", async () => {
    const jobs = await start(true);
    expect((await app.inject("/capabilities")).json()).toMatchObject({
      labelPrinter: "Test_Printer",
    });
    const res = await app.inject({
      method: "POST",
      url: "/labels/print",
      payload: { code: "A01-001-001", templateId: "bag", copies: 3 },
    });
    expect(res.json()).toEqual({ printer: "Test_Printer", copies: 3 });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      printer: "Test_Printer",
      widthMm: 58.76,
      heightMm: 101.6,
      copies: 1,
    });
    // The copies are pages: driverless queues ignore `lp -n`.
    expect(pdfPages(jobs[0].pdf)).toBe(3);
  });

  it("prints a rotated label at its page size: small on the Dymo 30252", async () => {
    const jobs = await start(true);
    await app.inject({
      method: "POST",
      url: "/labels/print",
      payload: { code: "A01-001-001", templateId: "small" },
    });
    // Designed 88.9×27.686mm, printed on the driver's 27.686×88.9mm page.
    expect(jobs[0]).toMatchObject({ widthMm: 27.686, heightMm: 88.9 });
  });

  /** Gives the small template its own printer. */
  const routeSmallTo = async (printer: string | null) => {
    const small = (await app.inject("/label-templates/small")).json();
    const { name, description, widthMm, heightMm, rotation, elements } = small;
    await app.inject({
      method: "PUT",
      url: "/label-templates/small",
      payload: { name, description, widthMm, heightMm, rotation, elements, printer },
    });
  };

  it("prints to the template's own printer over the default", async () => {
    const jobs = await start(true);
    await routeSmallTo("Small_Printer");
    const res = await app.inject({
      method: "POST",
      url: "/labels/print",
      payload: { code: "A01-001-001", templateId: "small" },
    });
    expect(res.json()).toEqual({ printer: "Small_Printer", copies: 1 });
    // Other templates still use the default.
    await app.inject({
      method: "POST",
      url: "/labels/print",
      payload: { code: "A01-001-001", templateId: "bag" },
    });
    expect(jobs.map((j) => j.printer)).toEqual(["Small_Printer", "Test_Printer"]);
  });

  it("prints to the template's printer with no default set", async () => {
    const jobs = await start(false);
    await routeSmallTo("Small_Printer");
    const res = await app.inject({
      method: "POST",
      url: "/labels/print",
      payload: { code: "A01-001-001", templateId: "small" },
    });
    expect(res.statusCode).toBe(200);
    expect(jobs[0].printer).toBe("Small_Printer");
  });

  it("refuses to print without a printer", async () => {
    await start(false);
    const res = await app.inject({
      method: "POST",
      url: "/labels/print",
      payload: { code: "A01-001-001", templateId: "bag" },
    });
    expect(res.statusCode).toBe(409);
  });
  it("prints location labels, alone or several at once", async () => {
    await start(false);
    await app.inject({ method: "POST", url: "/locations", payload: { name: "Box 1" } });
    await app.inject({ method: "POST", url: "/locations", payload: { name: "Box 2" } });
    const one = await app.inject({
      method: "POST",
      url: "/labels/pdf",
      payload: { code: "LOC-0001", templateId: "location" },
    });
    expect(one.statusCode).toBe(200);
    expect(pdfPages(one.rawPayload)).toBe(1);
    const both = await app.inject({
      method: "POST",
      url: "/labels/pdf",
      payload: { codes: ["LOC-0001", "LOC-0002"], templateId: "location", copies: 2 },
    });
    expect(both.statusCode).toBe(200);
    expect(pdfPages(both.rawPayload)).toBe(4);
  });

  it("refuses a template meant for the other kind of label", async () => {
    await start(false);
    await app.inject({ method: "POST", url: "/locations", payload: { name: "Box 1" } });
    const partOnLocation = await app.inject({
      method: "POST",
      url: "/labels/pdf",
      payload: { code: "LOC-0001", templateId: "bag" },
    });
    expect(partOnLocation.statusCode).toBe(400);
    const locationOnPart = await app.inject({
      method: "POST",
      url: "/labels/pdf",
      payload: { code: "A01-001-001", templateId: "location" },
    });
    expect(locationOnPart.statusCode).toBe(400);
    const missing = await app.inject({
      method: "POST",
      url: "/labels/pdf",
      payload: { code: "LOC-0009", templateId: "location" },
    });
    expect(missing.statusCode).toBe(404);
  });
});
