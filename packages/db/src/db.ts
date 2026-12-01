import Database from "better-sqlite3";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const migrationsDir = new URL("../migrations/", import.meta.url);

export function openDb(file: string): Database.Database {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(readFileSync(new URL("001_initial.sql", migrationsDir), "utf8"));
  addColumn(db, "label_templates", "rotation", "INTEGER NOT NULL DEFAULT 0");
  addColumn(db, "label_templates", "printer", "TEXT");
  return db;
}

/**
 * Adds a column 001_initial.sql has gained since `table` was created
 * (CREATE TABLE IF NOT EXISTS leaves existing tables as they were).
 */
function addColumn(
  db: Database.Database,
  table: string,
  column: string,
  definition: string,
) {
  const columns = db.pragma(`table_info(${table})`) as { name: string }[];
  if (!columns.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
