'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const OBJECTS_DIR = path.join(DATA_DIR, 'objects');
const LEGACY_DB_PATH = path.join(DATA_DIR, 'buluts3.db');
const DB_PATH = path.join(DATA_DIR, 'uzcloud.db');

// Default pre-configured Admin credentials (overridable via env)
const DEFAULT_ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@UzCloud!2026';

let dbInstance = null;

function initDb() {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(OBJECTS_DIR, { recursive: true });

  // Seamless migration from legacy buluts3.db if present and uzcloud.db not yet created
  if (!fs.existsSync(DB_PATH) && fs.existsSync(LEGACY_DB_PATH)) {
    try {
      const legacyDb = new DatabaseSync(LEGACY_DB_PATH);
      legacyDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      legacyDb.close();
      fs.copyFileSync(LEGACY_DB_PATH, DB_PATH);
    } catch {
      // Fallback to fresh DB if legacy copy fails
    }
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      enc_salt TEXT NOT NULL,
      wrapped_vault_key TEXT NOT NULL,
      wrap_iv TEXT NOT NULL,
      accepted_privacy INTEGER NOT NULL DEFAULT 1,
      privacy_accepted_at TEXT NOT NULL,
      bonus_bytes INTEGER NOT NULL,
      bonus_expires_at TEXT NOT NULL,
      bonus_notice_seen INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS buckets (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      encrypted_name TEXT NOT NULL,
      name_iv TEXT NOT NULL,
      encrypted_description TEXT,
      desc_iv TEXT,
      icon TEXT NOT NULL DEFAULT 'folder',
      color TEXT NOT NULL DEFAULT '#1d4ed8',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS objects (
      id TEXT PRIMARY KEY,
      bucket_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      storage_filename TEXT NOT NULL UNIQUE,
      encrypted_name TEXT NOT NULL,
      name_iv TEXT NOT NULL,
      encrypted_description TEXT,
      desc_iv TEXT,
      encrypted_mime TEXT NOT NULL,
      mime_iv TEXT NOT NULL,
      file_iv TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      ciphertext_bytes INTEGER NOT NULL,
      checksum_sha256 TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (bucket_id) REFERENCES buckets(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS storage_purchases (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      plan_id TEXT NOT NULL,
      plan_type TEXT NOT NULL,
      plan_label TEXT NOT NULL,
      storage_bytes INTEGER NOT NULL,
      price_uzs INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      card_last4 TEXT,
      purchased_at TEXT NOT NULL,
      expires_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_buckets_user ON buckets(user_id);
    CREATE INDEX IF NOT EXISTS idx_objects_user ON objects(user_id);
    CREATE INDEX IF NOT EXISTS idx_objects_bucket ON objects(bucket_id);
    CREATE INDEX IF NOT EXISTS idx_purchases_user ON storage_purchases(user_id);
  `);

  // Migrate legacy storage_purchases table (price_usd -> price_uzs) if migrated from v1
  const purchaseCols = db
    .prepare('PRAGMA table_info(storage_purchases)')
    .all()
    .map((c) => c.name);
  if (!purchaseCols.includes('price_uzs')) {
    db.exec('ALTER TABLE storage_purchases ADD COLUMN price_uzs INTEGER NOT NULL DEFAULT 0;');
    if (purchaseCols.includes('price_usd')) {
      db.exec('UPDATE storage_purchases SET price_uzs = CAST(ROUND(price_usd * 10000) AS INTEGER);');
    }
  }

  // Ensure default admin exists and has current UzCloud credentials synced
  const existingAdmin = db
    .prepare('SELECT id FROM admins WHERE username = ?')
    .get(DEFAULT_ADMIN_USERNAME);

  if (!existingAdmin) {
    db.prepare(
      'INSERT INTO admins (username, password_hash, full_name, created_at) VALUES (?, ?, ?, ?)'
    ).run(
      DEFAULT_ADMIN_USERNAME,
      hashPassword(DEFAULT_ADMIN_PASSWORD),
      'UzCloud Bosh Administratori',
      new Date().toISOString()
    );
  } else {
    db.prepare('UPDATE admins SET password_hash = ?, full_name = ? WHERE id = ?').run(
      hashPassword(DEFAULT_ADMIN_PASSWORD),
      'UzCloud Bosh Administratori',
      existingAdmin.id
    );
  }

  dbInstance = db;
  return db;
}

module.exports = {
  initDb,
  DATA_DIR,
  OBJECTS_DIR,
  DB_PATH,
  DEFAULT_ADMIN_USERNAME,
  DEFAULT_ADMIN_PASSWORD,
};
