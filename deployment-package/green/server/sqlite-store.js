import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dbPath = path.resolve(process.env.DATABASE_PATH || '/app/data/cloudvault.db');
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new DatabaseSync(dbPath);

// Enable WAL mode, foreign keys, and 5-second busy timeout for safe concurrent access by Blue and Green
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  PRAGMA synchronous = NORMAL;
`);

// Initialize database schema (with favorite column & index for V2 candidate features)
db.exec(`
  CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    original_name TEXT NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL CHECK(size >= 0),
    uploaded_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0, 1))
  );

  CREATE INDEX IF NOT EXISTS idx_files_name ON files(original_name COLLATE NOCASE);
  CREATE INDEX IF NOT EXISTS idx_files_uploaded_at ON files(uploaded_at);
  CREATE INDEX IF NOT EXISTS idx_files_favorite ON files(favorite);

  PRAGMA user_version = 2;
`);

export const fileRepo = {
  list({ search = '', type = '', favorite = false } = {}) {
    let sql = 'SELECT * FROM files WHERE 1=1';
    const params = [];

    if (search) {
      sql += ' AND original_name LIKE ? COLLATE NOCASE';
      params.push(`%${search}%`);
    }

    if (type && type !== 'All') {
      if (type === 'Images') {
        sql += ' AND (mime_type LIKE "image/%" OR original_name LIKE "%.png" OR original_name LIKE "%.jpg" OR original_name LIKE "%.jpeg" OR original_name LIKE "%.gif" OR original_name LIKE "%.webp" OR original_name LIKE "%.svg")';
      } else if (type === 'Videos') {
        sql += ' AND (mime_type LIKE "video/%" OR original_name LIKE "%.mp4" OR original_name LIKE "%.mov" OR original_name LIKE "%.mkv" OR original_name LIKE "%.webm")';
      } else if (type === 'Documents') {
        sql += ' AND (mime_type LIKE "%pdf%" OR mime_type LIKE "%document%" OR mime_type LIKE "%sheet%" OR mime_type LIKE "%text%" OR original_name LIKE "%.pdf" OR original_name LIKE "%.docx" OR original_name LIKE "%.txt" OR original_name LIKE "%.xlsx")';
      } else if (type === 'Others') {
        sql += ' AND NOT (mime_type LIKE "image/%" OR mime_type LIKE "video/%" OR mime_type LIKE "%pdf%" OR mime_type LIKE "%document%" OR mime_type LIKE "%sheet%" OR mime_type LIKE "%text%")';
      }
    }

    if (favorite) {
      sql += ' AND favorite = 1';
    }

    sql += ' ORDER BY uploaded_at DESC';
    return db.prepare(sql).all(...params);
  },

  getById(id) {
    return db.prepare('SELECT * FROM files WHERE id = ?').get(id);
  },

  create({ id, original_name, storage_key, mime_type, size, uploaded_at, updated_at }) {
    const stmt = db.prepare(`
      INSERT INTO files (id, original_name, storage_key, mime_type, size, uploaded_at, updated_at, favorite)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `);
    stmt.run(id, original_name, storage_key, mime_type, size, uploaded_at, updated_at);
    return this.getById(id);
  },

  rename(id, newName) {
    const now = new Date().toISOString();
    db.prepare('UPDATE files SET original_name = ?, updated_at = ? WHERE id = ?').run(newName, now, id);
    return this.getById(id);
  },

  setFavorite(id, isFavorite) {
    const now = new Date().toISOString();
    db.prepare('UPDATE files SET favorite = ?, updated_at = ? WHERE id = ?').run(isFavorite ? 1 : 0, now, id);
    return this.getById(id);
  },

  delete(id) {
    const file = this.getById(id);
    if (!file) return null;
    db.prepare('DELETE FROM files WHERE id = ?').run(id);
    return file;
  },

  checkHealth() {
    return db.prepare('SELECT 1 as healthy').get()?.healthy === 1;
  }
};
