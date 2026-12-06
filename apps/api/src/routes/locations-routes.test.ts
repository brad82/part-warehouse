import { afterEach, describe, expect, it } from "vitest";
import { groupingsRepository, openDb, partsRepository } from "@parts-warehouse/db";
import { buildServer } from "../app.js";

let app: Awaited<ReturnType<typeof buildServer>>;

async function start() {
  const db = openDb(":memory:");
  const repo = partsRepository(db);
  const groupings = groupingsRepository(db);
  groupings.upsertGrouping({ id: "A", taxonomy: "module", name: "Chassis", revision: 0, parentId: null });
  groupings.upsertGrouping({ id: "A01", taxonomy: "subassembly", name: "Tracks", revision: 0, parentId: "A" });
  groupings.upsertGrouping({ id: "A01-001", taxonomy: "group", name: "Grousers", revision: 0, parentId: "A01" });
  for (const [code, part] of [["A01-001-001", "01"], ["A01-001-002", "02"]]) {
    repo.upsertCatalogPart({
      code, groupId: "A01-001", part, revision: 0, name: `Grouser ${part}`,
      qtyPerBuild: 1, notes: null, source: "csv", attributes: {},
    });
  }
  app = await buildServer({ db, logger: false });
}

afterEach(() => app?.close());

const create = (name: string) =>
  app.inject({ method: "POST", url: "/locations", payload: { name } });

const putAway = (id: string, code: string) =>
  app.inject({ method: "POST", url: `/locations/${id}/parts`, payload: { code } });

describe("locations routes", () => {
  it("numbers new locations LOC-0001, LOC-0002… and never reuses one", async () => {
    await start();
    expect((await create("Box 1")).json()).toMatchObject({ id: "LOC-0001", name: "Box 1", partCount: 0 });
    expect((await create("Box 2")).json().id).toBe("LOC-0002");
    await app.inject({ method: "DELETE", url: "/locations/LOC-0002" });
    expect((await create("Box 3")).json().id).toBe("LOC-0003");
    const list = (await app.inject({ url: "/locations" })).json();
    expect(list.map((l: { id: string }) => l.id)).toEqual(["LOC-0001", "LOC-0003"]);
  });

  it("puts parts away, reporting where each came from", async () => {
    await start();
    await create("Box 1");
    await create("Box 2");

    const first = await putAway("LOC-0001", "A01-001-001");
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({
      part: { code: "A01-001-001", locationId: "LOC-0001", locationName: "Box 1" },
      from: null,
    });

    const moved = await putAway("LOC-0002", "A01-001-001");
    expect(moved.json().from).toEqual({ id: "LOC-0001", name: "Box 1" });

    const box2 = (await app.inject({ url: "/locations/LOC-0002" })).json();
    expect(box2.partCount).toBe(1);
    expect(box2.parts.map((p: { code: string }) => p.code)).toEqual(["A01-001-001"]);
    const part = (await app.inject({ url: "/parts/A01-001-001" })).json();
    expect(part).toMatchObject({ locationId: "LOC-0002", locationName: "Box 2" });
  });

  it("404s an unknown part or location", async () => {
    await start();
    await create("Box 1");
    expect((await putAway("LOC-0001", "A09-009-009")).statusCode).toBe(404);
    expect((await putAway("LOC-0099", "A01-001-001")).statusCode).toBe(404);
    expect((await app.inject({ url: "/locations/LOC-0099" })).statusCode).toBe(404);
  });

  it("refuses to delete a location that still holds parts", async () => {
    await start();
    await create("Box 1");
    await putAway("LOC-0001", "A01-001-001");
    const res = await app.inject({ method: "DELETE", url: "/locations/LOC-0001" });
    expect(res.statusCode).toBe(409);
    await app.inject({
      method: "PATCH",
      url: "/parts/A01-001-001",
      payload: { locationId: null },
    });
    expect((await app.inject({ method: "DELETE", url: "/locations/LOC-0001" })).statusCode).toBe(204);
  });

  it("sets a part's location by PATCH, checking it exists", async () => {
    await start();
    await create("Box 1");
    const ok = await app.inject({
      method: "PATCH",
      url: "/parts/A01-001-002",
      payload: { locationId: "LOC-0001" },
    });
    expect(ok.json()).toMatchObject({ locationId: "LOC-0001", locationName: "Box 1" });
    const bad = await app.inject({
      method: "PATCH",
      url: "/parts/A01-001-002",
      payload: { locationId: "LOC-0042" },
    });
    expect(bad.statusCode).toBe(400);
  });

  it("renames a location", async () => {
    await start();
    await create("Box 1");
    const res = await app.inject({
      method: "PATCH",
      url: "/locations/LOC-0001",
      payload: { name: "Shelf 2 / Bin 5", notes: "Top left" },
    });
    expect(res.json()).toMatchObject({ name: "Shelf 2 / Bin 5", notes: "Top left" });
  });

  it("finds parts by their location in search", async () => {
    await start();
    await create("Blue bin");
    await putAway("LOC-0001", "A01-001-002");
    const parts = (await app.inject({ url: "/parts?q=blue bin" })).json();
    expect(parts.map((p: { code: string }) => p.code)).toEqual(["A01-001-002"]);
  });
});
