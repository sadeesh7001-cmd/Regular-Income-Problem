// SQLite database (better-sqlite3). One file: web/data/monsoon.db
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
export const db = new Database(config.dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE,
  mobile TEXT UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT,
  google_id TEXT UNIQUE,
  google_tokens TEXT,
  avatar TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  zone TEXT NOT NULL DEFAULT 'Koramangala',
  vehicle TEXT NOT NULL DEFAULT 'petrol_bike',
  platforms TEXT NOT NULL DEFAULT '["Swiggy"]',
  work_days INTEGER NOT NULL DEFAULT 6,
  planned_hours REAL NOT NULL DEFAULT 9,
  living_costs REAL NOT NULL DEFAULT 2000,
  starting_savings REAL NOT NULL DEFAULT 0,
  debt REAL NOT NULL DEFAULT 0,
  cycle_day INTEGER NOT NULL DEFAULT 1,
  start_date TEXT NOT NULL,
  notify_email INTEGER NOT NULL DEFAULT 1,
  is_demo INTEGER NOT NULL DEFAULT 0,
  demo_rider TEXT,
  onboarded INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  amount REAL NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'monthly',
  due_day INTEGER NOT NULL DEFAULT 1,
  last_paid TEXT,
  gcal_event_id TEXT
);
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  hours REAL NOT NULL DEFAULT 0,
  orders INTEGER NOT NULL DEFAULT 0,
  earned REAL NOT NULL DEFAULT 0,
  petrol REAL NOT NULL DEFAULT 0,
  food REAL NOT NULL DEFAULT 0,
  repairs REAL NOT NULL DEFAULT 0,
  other REAL NOT NULL DEFAULT 0,
  costs REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual',
  note TEXT,
  UNIQUE(user_id, date)
);
CREATE TABLE IF NOT EXISTS reserve_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  amount REAL NOT NULL,
  kind TEXT NOT NULL,
  bill_id INTEGER,
  note TEXT
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read INTEGER NOT NULL DEFAULT 0,
  emailed INTEGER NOT NULL DEFAULT 0,
  preview_url TEXT,
  UNIQUE(user_id, key)
);
CREATE TABLE IF NOT EXISTS cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entries_user_date ON entries(user_id, date);
`);

export const json = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };

export function cacheGet(key) {
  const r = db.prepare('SELECT value, expires_at FROM cache WHERE key = ?').get(key);
  if (!r || r.expires_at < Date.now()) return null;
  return json(r.value, null);
}
export function cacheSet(key, value, ttlMs) {
  db.prepare('INSERT INTO cache(key, value, expires_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at')
    .run(key, JSON.stringify(value), Date.now() + ttlMs);
}

export const Users = {
  get: (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id),
  byEmail: (e) => db.prepare('SELECT * FROM users WHERE email = ?').get(e),
  byMobile: (m) => db.prepare('SELECT * FROM users WHERE mobile = ?').get(m),
  byGoogle: (g) => db.prepare('SELECT * FROM users WHERE google_id = ?').get(g),
  update(id, fields) {
    const keys = Object.keys(fields);
    if (!keys.length) return;
    db.prepare(`UPDATE users SET ${keys.map(k => `${k} = @${k}`).join(', ')} WHERE id = @id`).run({ ...fields, id });
  },
};
export const entriesOf = (uid) => db.prepare('SELECT * FROM entries WHERE user_id = ? ORDER BY date').all(uid);
export const billsOf = (uid) => db.prepare('SELECT * FROM bills WHERE user_id = ? ORDER BY id').all(uid);
export const movesOf = (uid) => db.prepare('SELECT * FROM reserve_moves WHERE user_id = ? ORDER BY date, id').all(uid);
