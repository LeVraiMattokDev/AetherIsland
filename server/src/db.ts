import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.AETHER_DATA_DIR ?? path.join(process.cwd(), "data");
export const ASSETS_DIR = path.join(DATA_DIR, "assets", "buildings");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(ASSETS_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, "aether.db"));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'player',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS villages (
    user_id INTEGER PRIMARY KEY,
    gold REAL NOT NULL,
    elixir REAL NOT NULL,
    workers INTEGER NOT NULL,
    buildings TEXT NOT NULL,
    last_tick REAL NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS custom_buildings (
    id TEXT PRIMARY KEY,
    def TEXT NOT NULL
  );
`);
