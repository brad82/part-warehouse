import type Database from "better-sqlite3";
import type {
  Location,
  LocationCreate,
  LocationUpdate,
} from "@parts-warehouse/shared";
import { DomainError } from "../errors.js";

type Row = {
  id: string;
  name: string;
  notes: string | null;
  part_count: number;
  updated_at: string;
};

const SELECT = `
  SELECT l.id, l.name, l.notes, l.updated_at,
         (SELECT COUNT(*) FROM parts p WHERE p.location_id = l.id) AS part_count
    FROM locations l`;

const toLocation = (row: Row): Location => ({
  id: row.id,
  name: row.name,
  notes: row.notes,
  partCount: row.part_count,
  updatedAt: row.updated_at,
});

/** LOC-0001, LOC-0002…; wider once past 9999. */
export const formatLocationId = (n: number) =>
  `LOC-${String(n).padStart(4, "0")}`;

/** Storage locations in this project, and which parts sit in them. */
export function locationsRepository(db: Database.Database) {
  /** One past the highest number ever used (deleted ones included). */
  const nextNumber = () =>
    (db
      .prepare<[], { seq: number }>(
        "SELECT seq FROM sqlite_sequence WHERE name = 'locations'",
      )
      .get()?.seq ?? 0) + 1;

  const repo = {
    list(): Location[] {
      return db
        .prepare<[], Row>(`${SELECT} ORDER BY l.num`)
        .all()
        .map(toLocation);
    },

    get(id: string): Location | null {
      const row = db.prepare<[string], Row>(`${SELECT} WHERE l.id = ?`).get(id);
      return row ? toLocation(row) : null;
    },

    /** Stores a new location under the next free ID. */
    create(input: LocationCreate): Location {
      const id = db.transaction(() => {
        const num = nextNumber();
        const id = formatLocationId(num);
        db.prepare(
          "INSERT INTO locations (num, id, name, notes) VALUES (?, ?, ?, ?)",
        ).run(num, id, input.name, input.notes || null);
        return id;
      })();
      return repo.get(id)!;
    },

    /** Null when there's no such location. */
    update(id: string, input: LocationUpdate): Location | null {
      const current = repo.get(id);
      if (!current) return null;
      db.prepare(
        `UPDATE locations
            SET name = ?, notes = ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          WHERE id = ?`,
      ).run(
        input.name ?? current.name,
        input.notes === undefined ? current.notes : input.notes || null,
        id,
      );
      return repo.get(id);
    },

    /** False when there's no such location; one holding parts can't go. */
    delete(id: string): boolean {
      const location = repo.get(id);
      if (!location) return false;
      if (location.partCount > 0) {
        throw new DomainError(
          409,
          `${id} still holds ${location.partCount} part(s); move them first`,
        );
      }
      db.prepare("DELETE FROM locations WHERE id = ?").run(id);
      return true;
    },

    /**
     * Puts a part away in location `id`. Returns where it was before
     * (null: nowhere), or undefined when the part doesn't exist.
     */
    putAway(
      id: string,
      code: string,
    ): { id: string; name: string } | null | undefined {
      if (!repo.get(id)) throw new DomainError(404, `No location ${id}`);
      const before = db
        .prepare<[string], { id: string | null; name: string | null }>(
          `SELECT l.id, l.name FROM parts p
             LEFT JOIN locations l ON l.id = p.location_id
            WHERE p.code = ?`,
        )
        .get(code);
      if (!before) return undefined;
      db.prepare(
        `UPDATE parts SET location_id = ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          WHERE code = ?`,
      ).run(id, code);
      return before.id ? { id: before.id, name: before.name! } : null;
    },
  };
  return repo;
}

export type LocationsRepository = ReturnType<typeof locationsRepository>;
