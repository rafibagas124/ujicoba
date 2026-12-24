import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = process.env.VERCEL
  ? path.join(os.tmpdir(), 'ruang_aset.db')
  : path.join(__dirname, '..', 'ruang_aset.db');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(12).toString('hex');
  const hash = crypto.scryptSync(String(plainPassword), salt, 32).toString('base64');
  return `${salt}:${hash}`;
}

export function verifyPassword(plainPassword, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedB64] = storedHash.split(':');
  const derived = crypto.scryptSync(String(plainPassword || ''), salt, 32);
  const expected = Buffer.from(expectedB64, 'base64');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS labs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      pic TEXT NOT NULL,
      location TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      min_stock INTEGER NOT NULL DEFAULT 5,
      unit TEXT NOT NULL DEFAULT 'Unit',
      location TEXT NOT NULL DEFAULT 'Rak Utama',
      condition TEXT NOT NULL DEFAULT 'Baik',
      description TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT UNIQUE NOT NULL,
      lab_id INTEGER NOT NULL,
      asset_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      fulfilled_qty INTEGER NOT NULL DEFAULT 0,
      requester_name TEXT NOT NULL,
      purpose TEXT DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'Normal',
      status TEXT NOT NULL DEFAULT 'Menunggu',
      admin_note TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (lab_id) REFERENCES labs(id) ON DELETE CASCADE,
      FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS stock_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER,
      asset_code TEXT NOT NULL,
      asset_name TEXT NOT NULL,
      type TEXT NOT NULL,
      quantity_change INTEGER NOT NULL,
      stock_before INTEGER NOT NULL,
      stock_after INTEGER NOT NULL,
      lab_id INTEGER,
      request_id INTEGER,
      scan_method TEXT DEFAULT '',
      actor TEXT DEFAULT '',
      note TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE SET NULL,
      FOREIGN KEY (lab_id) REFERENCES labs(id) ON DELETE SET NULL,
      FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nip TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('owner', 'admin', 'user')),
      department TEXT DEFAULT '',
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auth_lockouts (
      client_key TEXT PRIMARY KEY,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      last_attempt_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  // Migrasi aman jika tabel users lama belum punya kolom password_hash
  const userCols = db.prepare(`PRAGMA table_info(users)`).all();
  if (!userCols.some((c) => c.name === 'password_hash')) {
    db.exec(`ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''`);
  }

  db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value) VALUES ('maintenance_mode', '0')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value) VALUES ('maintenance_message', 'Sistem sedang dalam pemeliharaan rutin. Data akan diperbarui otomatis setelah selesai.')`
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value) VALUES ('data_revision', '1')`
  ).run();

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    const insertUser = db.prepare(
      'INSERT INTO users (nip, name, password_hash, role, department) VALUES (?, ?, ?, ?, ?)'
    );
    insertUser.run('200101', 'Admin Aset', hashPassword('admin123'), 'admin', 'Ruang Aset');
    insertUser.run('300101', 'Petugas Lab', hashPassword('user123'), 'user', 'Lab Komputer & Jaringan');
  }

  const labCount = db.prepare('SELECT COUNT(*) AS count FROM labs').get().count;
  if (labCount === 0) {
    seedInitialData();
  }
}

function seedInitialData() {
  const insertLab = db.prepare(
    'INSERT INTO labs (code, name, pic, location) VALUES (?, ?, ?, ?)'
  );
  const labs = [
    ['LAB-KOM', 'Lab Komputer & Jaringan', 'Budi Santoso, S.Kom', 'Gedung A Lt. 2'],
    ['LAB-KIM', 'Lab Kimia Analitik', 'Dr. Siti Rahmawati', 'Gedung B Lt. 1'],
    ['LAB-BIO', 'Lab Biologi & Mikrobiologi', 'Apt. Rina Kusuma', 'Gedung B Lt. 2'],
    ['LAB-FIS', 'Lab Fisika & Instrumentasi', 'Hendra Wijaya, M.Si', 'Gedung C Lt. 1'],
    ['LAB-ELK', 'Lab Elektronika & IoT', 'Dimas Pratama, M.T', 'Gedung C Lt. 2'],
  ];
  for (const lab of labs) {
    insertLab.run(...lab);
  }

  const insertAsset = db.prepare(`
    INSERT INTO assets (code, name, category, stock, min_stock, unit, location, condition, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const assets = [
    ['AST-2026-0001', 'Multimeter Digital Fluke 117', 'Elektronik', 14, 4, 'Unit', 'Rak A-01', 'Baik', 'Multimeter digital True-RMS untuk pengukuran tegangan & arus lab'],
    ['AST-2026-0002', 'Gelas Beaker Pyrex 500ml', 'Alat Gelas & Kimia', 32, 10, 'Pcs', 'Lemari B-02', 'Baik', 'Gelas ukur borosilikat tahan panas kapasitas 500 ml'],
    ['AST-2026-0003', 'Sarung Tangan Nitrile (Box 100)', 'Bahan Habis Pakai', 8, 10, 'Box', 'Rak C-04', 'Baik', 'Sarung tangan bebas powder ukuran M untuk praktikum'],
    ['AST-2026-0004', 'Kabel LAN Cat6 UTP 3 Meter', 'Elektronik', 25, 8, 'Pcs', 'Rak A-03', 'Baik', 'Patch cord RJ45 siap pakai untuk instalasi jaringan lab'],
    ['AST-2026-0005', 'Mikroskop Binokuler Olympus CX23', 'Alat Lab Utama', 6, 2, 'Unit', 'Lemari Kaca D-01', 'Baik', 'Mikroskop LED binokuler pembesaran hingga 1000x'],
    ['AST-2026-0006', 'Arduino Uno R3 Kit + Breadboard', 'Elektronik', 18, 5, 'Set', 'Rak A-02', 'Baik', 'Paket mikrokontroler lengkap kabel jumper dan sensor dasar'],
    ['AST-2026-0007', 'Alkohol 70% Teknis 1 Liter', 'Bahan Habis Pakai', 4, 6, 'Botol', 'Lemari Kimia B-05', 'Baik', 'Cairan sterilisasi meja dan peralatan laboratorium'],
    ['AST-2026-0008', 'Kacamata Safety Lab Anti-Splash', 'Perlengkapan K3', 20, 5, 'Pcs', 'Rak K3-01', 'Baik', 'Pelindung mata standar praktikum kimia dan mekanik'],
  ];
  for (const asset of assets) {
    insertAsset.run(...asset);
  }

  const insertLog = db.prepare(`
    INSERT INTO stock_logs (asset_id, asset_code, asset_name, type, quantity_change, stock_before, stock_after, lab_id, request_id, scan_method, actor, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const allAssets = db.prepare('SELECT id, code, name, stock FROM assets').all();
  for (const a of allAssets) {
    insertLog.run(
      a.id,
      a.code,
      a.name,
      'MASUK',
      a.stock,
      0,
      a.stock,
      null,
      null,
      'INPUT_ASET',
      'Admin Ruang Aset',
      'Stok awal database Ruang Aset'
    );
  }

  const insertRequest = db.prepare(`
    INSERT INTO requests (request_code, lab_id, asset_id, quantity, fulfilled_qty, requester_name, purpose, priority, status, admin_note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertRequest.run(
    'REQ-2026-0001',
    2, // Lab Kimia
    3, // Sarung Tangan Nitrile
    3,
    0,
    'Siti Rahmawati',
    'Kebutuhan praktikum titrasi semester genap',
    'Mendesak',
    'Disetujui',
    'Silakan ambil di Ruang Aset dan scan barcode saat pengambilan'
  );

  insertRequest.run(
    'REQ-2026-0002',
    5, // Lab Elektronika
    6, // Arduino Uno R3
    4,
    0,
    'Dimas Pratama',
    'Modul praktikum mikrokontroler minggu ke-4',
    'Normal',
    'Menunggu',
    ''
  );

  insertRequest.run(
    'REQ-2026-0003',
    1, // Lab Komputer
    4, // Kabel LAN
    5,
    5,
    'Budi Santoso',
    'Penggantian kabel patch rack server lab',
    'Normal',
    'Selesai',
    'Sudah diserahkan via scan barcode'
  );
}

export function generateNextAssetCode() {
  const year = new Date().getFullYear();
  const prefix = `AST-${year}-`;
  const row = db
    .prepare(`SELECT code FROM assets WHERE code LIKE ? ORDER BY id DESC LIMIT 1`)
    .get(`${prefix}%`);
  let nextNum = 1;
  if (row?.code) {
    const parts = row.code.split('-');
    const parsed = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(parsed)) nextNum = parsed + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

export function generateNextRequestCode() {
  const year = new Date().getFullYear();
  const prefix = `REQ-${year}-`;
  const row = db
    .prepare(`SELECT request_code FROM requests WHERE request_code LIKE ? ORDER BY id DESC LIMIT 1`)
    .get(`${prefix}%`);
  let nextNum = 1;
  if (row?.request_code) {
    const parts = row.request_code.split('-');
    const parsed = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(parsed)) nextNum = parsed + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}
