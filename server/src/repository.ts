import { db } from "./db.js";
import { ADMIN_USERNAME } from "./constants.js";
import { BuildingDef } from "./catalog.js";
import { VillageState } from "./village.js";

export interface UserRow {
  id: number;
  username: string;
  display_name: string;
  password_hash: string;
  role: string;
  created_at: number;
}

export const usersRepo = {
  create(username: string, displayName: string, passwordHash: string): UserRow {
    const role = username === ADMIN_USERNAME ? "admin" : "player";
    const stmt = db.prepare(
      "INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
    );
    const info = stmt.run(username, displayName, passwordHash, role, Date.now());
    return this.findById(Number(info.lastInsertRowid))!;
  },

  findByUsername(username: string): UserRow | undefined {
    return db.prepare("SELECT * FROM users WHERE username = ?").get(username) as UserRow | undefined;
  },

  findById(id: number): UserRow | undefined {
    return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
  },

  /** Rôle effectif : "matt0k" est toujours admin, même sur un compte plus ancien. */
  effectiveRole(user: UserRow): "admin" | "player" {
    return user.username === ADMIN_USERNAME ? "admin" : (user.role as "admin" | "player");
  },
};

export const sessionsRepo = {
  create(token: string, userId: number): void {
    db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(token, userId, Date.now());
  },

  findUser(token: string): UserRow | undefined {
    return db
      .prepare(
        `SELECT users.* FROM sessions
         JOIN users ON users.id = sessions.user_id
         WHERE sessions.token = ?`,
      )
      .get(token) as UserRow | undefined;
  },

  destroy(token: string): void {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  },
};

export const villagesRepo = {
  find(userId: number): { state: VillageState; lastTick: number } | undefined {
    const row = db.prepare("SELECT * FROM villages WHERE user_id = ?").get(userId) as
      | { gold: number; elixir: number; workers: number; buildings: string; last_tick: number }
      | undefined;
    if (!row) return undefined;
    return {
      state: { gold: row.gold, elixir: row.elixir, workers: row.workers, buildings: JSON.parse(row.buildings) },
      lastTick: row.last_tick,
    };
  },

  save(userId: number, state: VillageState, lastTick: number): void {
    db.prepare(
      `INSERT INTO villages (user_id, gold, elixir, workers, buildings, last_tick)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         gold = excluded.gold, elixir = excluded.elixir, workers = excluded.workers,
         buildings = excluded.buildings, last_tick = excluded.last_tick`,
    ).run(userId, state.gold, state.elixir, state.workers, JSON.stringify(state.buildings), lastTick);
  },
};

export const customBuildingsRepo = {
  loadAll(): Array<{ id: string; def: Partial<BuildingDef> }> {
    const rows = db.prepare("SELECT id, def FROM custom_buildings").all() as Array<{ id: string; def: string }>;
    return rows.map((r) => ({ id: r.id, def: JSON.parse(r.def) }));
  },

  save(id: string, def: Partial<BuildingDef>): void {
    db.prepare(
      `INSERT INTO custom_buildings (id, def) VALUES (?, ?)
       ON CONFLICT(id) DO UPDATE SET def = excluded.def`,
    ).run(id, JSON.stringify(def));
  },

  delete(id: string): void {
    db.prepare("DELETE FROM custom_buildings WHERE id = ?").run(id);
  },
};
