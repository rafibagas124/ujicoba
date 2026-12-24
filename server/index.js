import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db,
  initDatabase,
  hashPassword,
  verifyPassword,
  generateNextAssetCode,
  generateNextRequestCode,
} from './db.js';
import { verifyOwnerCredentials } from './owner-auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initDatabase();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ===================== AUTH & LOCKOUT (NIP + NAMA) =====================
const LOCK_15_MIN_MS = 15 * 60 * 1000;
const LOCK_20_MIN_MS = 20 * 60 * 1000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const TOKEN_SECRET = process.env.SESSION_SECRET || 'ruangaset-secret-key-2026-v1';

function createSignedToken(user, expiresAt) {
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      nip: user.nip,
      name: user.name,
      role: user.role,
      department: user.department || '',
      exp: expiresAt,
      jti: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || !data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function getClientKey(req) {
  const clientId = String(req.headers['x-client-id'] || '').trim().slice(0, 80);
  const ip =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'local';
  return clientId ? `${ip}::${clientId}` : ip;
}

function getLockoutState(clientKey) {
  const now = Date.now();
  let row = db.prepare('SELECT * FROM auth_lockouts WHERE client_key = ?').get(clientKey);
  if (!row) {
    return {
      locked: false,
      failed_attempts: 0,
      locked_until: 0,
      remaining_seconds: 0,
      lock_minutes: 0,
    };
  }

  // Active lockout
  if (row.locked_until > now) {
    const remaining_seconds = Math.ceil((row.locked_until - now) / 1000);
    const lock_minutes = row.failed_attempts >= 6 ? 20 : 15;
    return {
      locked: true,
      failed_attempts: row.failed_attempts,
      locked_until: row.locked_until,
      remaining_seconds,
      lock_minutes,
    };
  }

  // Lockout expired
  if (row.locked_until > 0 && row.locked_until <= now) {
    if (row.failed_attempts >= 6) {
      // Setelah pemblokiran 20 menit selesai, reset counter agar bisa mulai input kembali
      db.prepare(
        `UPDATE auth_lockouts SET failed_attempts = 0, locked_until = 0, last_attempt_at = datetime('now', 'localtime') WHERE client_key = ?`
      ).run(clientKey);
      return {
        locked: false,
        failed_attempts: 0,
        locked_until: 0,
        remaining_seconds: 0,
        lock_minutes: 0,
      };
    } else {
      // Setelah pemblokiran 15 menit selesai, buka kunci tapi pertahankan counter (3) agar salah ke-6 jadi 20 menit
      db.prepare(
        `UPDATE auth_lockouts SET locked_until = 0, last_attempt_at = datetime('now', 'localtime') WHERE client_key = ?`
      ).run(clientKey);
      return {
        locked: false,
        failed_attempts: row.failed_attempts,
        locked_until: 0,
        remaining_seconds: 0,
        lock_minutes: 0,
      };
    }
  }

  return {
    locked: false,
    failed_attempts: row.failed_attempts,
    locked_until: 0,
    remaining_seconds: 0,
    lock_minutes: 0,
  };
}

function getUserFromRequest(req) {
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;

  const now = Date.now();
  const session = db
    .prepare(`
      SELECT s.token, s.expires_at, u.id, u.nip, u.name, u.role, u.department
      FROM user_sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.token = ?
    `)
    .get(token);

  if (session) {
    if (session.expires_at < now) {
      db.prepare('DELETE FROM user_sessions WHERE token = ?').run(token);
      return null;
    }
    return {
      id: session.id,
      nip: session.nip,
      name: session.name,
      role: session.role,
      department: session.department || '',
      token: session.token,
    };
  }

  // Fallback untuk Vercel Serverless (antar instance /tmp berbeda): verifikasi token HMAC bertanda tangan
  if (IS_VERCEL) {
    const verified = verifySignedToken(token);
    if (verified) {
      // Pastikan jika akun tersebut masih ada di DB lokal atau memang owner
      const existing = db.prepare('SELECT id, nip, name, role, department FROM users WHERE id = ?').get(verified.id);
      if (existing) {
        return { ...existing, department: existing.department || '', token };
      }
      if (verified.role === 'owner') {
        return {
          id: verified.id,
          nip: verified.nip,
          name: verified.name,
          role: 'owner',
          department: verified.department || 'Pemilik Sistem',
          token,
        };
      }
    }
  }

  return null;
}

function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    const user = getUserFromRequest(req);
    if (!user) {
      return res.status(401).json({
        error: 'Sesi login tidak ditemukan atau telah berakhir. Silakan masuk menggunakan NIP dan Nama terdaftar.',
      });
    }
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        error: `Akses ditolak. Fitur ini hanya untuk role: ${allowedRoles.join(' / ').toUpperCase()}.`,
      });
    }
    req.user = user;
    next();
  };
}

const requireOwner = requireRoles('owner');
const requireAdmin = requireRoles('admin', 'owner');
const requireAuthenticated = requireRoles('user', 'admin', 'owner');

app.get('/api/auth/lockout-status', (req, res) => {
  const clientKey = getClientKey(req);
  res.setHeader('Cache-Control', 'no-store');
  res.json(getLockoutState(clientKey));
});

app.get('/api/auth/me', (req, res) => {
  const user = getUserFromRequest(req);
  if (!user) {
    return res.json({ authenticated: false, user: null });
  }
  res.json({
    authenticated: true,
    user: {
      id: user.id,
      nip: user.nip,
      name: user.name,
      role: user.role,
      department: user.department,
    },
  });
});

app.post('/api/auth/login', (req, res) => {
  try {
    const clientKey = getClientKey(req);
    const lockState = getLockoutState(clientKey);

    if (lockState.locked) {
      const mins = Math.ceil(lockState.remaining_seconds / 60);
      return res.status(429).json({
        error: `Akses login diblokir selama ${lockState.lock_minutes} menit karena salah memasukkan NIP/Nama ${lockState.failed_attempts} kali. Coba lagi dalam ${mins} menit.`,
        ...lockState,
      });
    }

    const identifier = String(req.body?.identifier || req.body?.nip || req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const portal = String(req.body?.portal || 'user').trim().toLowerCase(); // 'owner' | 'admin' | 'user' | 'auto'

    if (!identifier || !password) {
      return res.status(400).json({ error: 'NIP / Nama dan Password wajib diisi.' });
    }

    let account = null;

    // 1. Cek kredensial Owner via hash satu-arah (scrypt + salt + Base64) di server/owner-auth.js
    if (verifyOwnerCredentials(identifier, password)) {
      account = db.prepare(`SELECT * FROM users WHERE role = 'owner' ORDER BY id ASC LIMIT 1`).get();
      if (!account) {
        const ins = db
          .prepare(`INSERT INTO users (nip, name, password_hash, role, department) VALUES ('OWNER', 'Owner Utama', '', 'owner', 'Pemilik Sistem')`)
          .run();
        account = db.prepare('SELECT * FROM users WHERE id = ?').get(ins.lastInsertRowid);
      }
    } else {
      // 2. Cek akun Admin & User Biasa berdasarkan NIP ATAU Nama + Password ter-hash
      const candidates = db
        .prepare(`SELECT * FROM users WHERE role != 'owner' AND (TRIM(nip) = ? OR LOWER(TRIM(name)) = LOWER(?))`)
        .all(identifier, identifier);
      account = candidates.find((c) => verifyPassword(password, c.password_hash)) || null;
    }

    if (!account) {
      const nextAttempts = lockState.failed_attempts + 1;
      const now = Date.now();
      let lockedUntil = 0;
      let lockMinutes = 0;

      if (nextAttempts === 3) {
        lockedUntil = now + LOCK_15_MIN_MS;
        lockMinutes = 15;
      } else if (nextAttempts >= 6) {
        lockedUntil = now + LOCK_20_MIN_MS;
        lockMinutes = 20;
      }

      db.prepare(`
        INSERT INTO auth_lockouts (client_key, failed_attempts, locked_until, last_attempt_at)
        VALUES (?, ?, ?, datetime('now', 'localtime'))
        ON CONFLICT(client_key) DO UPDATE SET
          failed_attempts = excluded.failed_attempts,
          locked_until = excluded.locked_until,
          last_attempt_at = excluded.last_attempt_at
      `).run(clientKey, nextAttempts, lockedUntil);

      if (lockedUntil > 0) {
        const remaining_seconds = Math.ceil((lockedUntil - now) / 1000);
        return res.status(429).json({
          error: `NIP / Nama atau Password salah ${nextAttempts} kali! Login diblokir selama ${lockMinutes} menit. Setelah waktu habis, Anda dapat mencoba kembali.`,
          locked: true,
          failed_attempts: nextAttempts,
          locked_until: lockedUntil,
          remaining_seconds,
          lock_minutes: lockMinutes,
        });
      }

      const nextThreshold = nextAttempts < 3 ? 3 : 6;
      const nextLockDuration = nextThreshold === 3 ? 15 : 20;
      const triesLeft = nextThreshold - nextAttempts;

      return res.status(401).json({
        error: `NIP / Nama atau Password salah! Kesalahan ke-${nextAttempts}. Tersisa ${triesLeft} percobaan sebelum diblokir ${nextLockDuration} menit.`,
        locked: false,
        failed_attempts: nextAttempts,
        locked_until: 0,
        remaining_seconds: 0,
        lock_minutes: 0,
      });
    }

    // Validasi portal sesuai role akun (jika portal === 'auto', arahkan otomatis sesuai role!)
    if (portal === 'owner' && account.role !== 'owner') {
      return res.status(403).json({
        error: `Akun ini terdaftar sebagai ${account.role.toUpperCase()}, bukan OWNER. Silakan masuk melalui Portal ${
          account.role === 'admin' ? 'Admin' : 'User'
        }.`,
      });
    }
    if (portal === 'admin' && account.role !== 'admin') {
      return res.status(403).json({
        error: `Akun ini terdaftar sebagai ${account.role.toUpperCase()}, bukan ADMIN. Silakan masuk melalui Portal ${
          account.role === 'owner' ? 'Owner' : 'User'
        }.`,
      });
    }
    if (portal === 'user' && account.role !== 'user') {
      return res.status(403).json({
        error: `Akun ini terdaftar sebagai ${account.role.toUpperCase()}. Silakan masuk melalui Portal ${
          account.role === 'owner' ? 'Owner' : 'Admin'
        }.`,
      });
    }

    // Login berhasil — reset lockout & buat token sesi bertanda tangan
    db.prepare('DELETE FROM auth_lockouts WHERE client_key = ?').run(clientKey);
    const expiresAt = Date.now() + SESSION_TTL_MS;
    const token = createSignedToken(account, expiresAt);
    db.prepare('INSERT INTO user_sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
      token,
      account.id,
      expiresAt
    );

    const redirectUrl =
      account.role === 'owner'
        ? '/owner.html'
        : account.role === 'admin'
        ? '/admin.html'
        : '/';

    res.json({
      success: true,
      token,
      redirect_url: redirectUrl,
      user: {
        id: account.id,
        nip: account.nip,
        name: account.name,
        role: account.role,
        department: account.department || '',
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const user = getUserFromRequest(req);
  if (user) {
    db.prepare('DELETE FROM user_sessions WHERE token = ?').run(user.token);
  }
  res.json({ success: true });
});

// ===================== OWNER: KELOLA ADMIN =====================
app.get('/api/owner/admins', requireOwner, (req, res) => {
  try {
    const admins = db
      .prepare(`
        SELECT id, nip, name, role, department, created_at
        FROM users
        WHERE role = 'admin'
        ORDER BY id DESC
      `)
      .all();
    res.json(admins);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/owner/admins', requireOwner, (req, res) => {
  try {
    const nip = String(req.body?.nip || '').trim();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const department = String(req.body?.department || 'Ruang Aset').trim();
    if (!nip || !name || !password) {
      return res.status(400).json({ error: 'NIP, Nama, dan Password Admin wajib diisi.' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Password minimal 4 karakter.' });
    }
    const result = db
      .prepare(`INSERT INTO users (nip, name, password_hash, role, department, created_by) VALUES (?, ?, ?, 'admin', ?, ?)`)
      .run(nip, name, hashPassword(password), department, req.user.id);
    const created = db
      .prepare('SELECT id, nip, name, role, department, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);
    broadcastEvent('data_changed', { scope: 'accounts', action: 'create_admin', id: created.id });
    res.status(201).json(created);
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'NIP tersebut sudah terdaftar di sistem.' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/owner/admins/:id', requireOwner, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const target = db.prepare(`SELECT * FROM users WHERE id = ? AND role = 'admin'`).get(id);
    if (!target) {
      return res.status(404).json({ error: 'Akun Admin tidak ditemukan.' });
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    broadcastEvent('account_revoked', { user_id: id, role: 'admin', nip: target.nip });
    broadcastEvent('data_changed', { scope: 'accounts', action: 'delete_admin', id });
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================== ADMIN: KELOLA USER BIASA (ROTASI PEGAWAI) =====================
app.get('/api/admin/regular-users', requireAdmin, (req, res) => {
  try {
    const users = db
      .prepare(`
        SELECT id, nip, name, role, department, created_at
        FROM users
        WHERE role = 'user'
        ORDER BY id DESC
      `)
      .all();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/regular-users', requireAdmin, (req, res) => {
  try {
    const nip = String(req.body?.nip || '').trim();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const department = String(req.body?.department || '').trim();
    if (!nip || !name || !password) {
      return res.status(400).json({ error: 'NIP manual, Nama manual, dan Password User wajib diisi.' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Password minimal 4 karakter.' });
    }
    const result = db
      .prepare(`INSERT INTO users (nip, name, password_hash, role, department, created_by) VALUES (?, ?, ?, 'user', ?, ?)`)
      .run(nip, name, hashPassword(password), department, req.user.id);
    const created = db
      .prepare('SELECT id, nip, name, role, department, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);
    broadcastEvent('data_changed', { scope: 'accounts', action: 'create_user', id: created.id });
    res.status(201).json(created);
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'NIP tersebut sudah terdaftar di sistem.' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/regular-users/:id', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const target = db.prepare(`SELECT * FROM users WHERE id = ? AND role = 'user'`).get(id);
    if (!target) {
      return res.status(404).json({ error: 'Akun User Biasa tidak ditemukan.' });
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    broadcastEvent('account_revoked', { user_id: id, role: 'user', nip: target.nip });
    broadcastEvent('data_changed', { scope: 'accounts', action: 'delete_user', id });
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================== REAL-TIME SSE & SYSTEM STATUS =====================
const IS_VERCEL = Boolean(process.env.VERCEL);
const sseClients = new Set();

function getAppVersion() {
  try {
    if (process.env.VERCEL_DEPLOYMENT_ID) {
      return `vercel-${process.env.VERCEL_DEPLOYMENT_ID}`;
    }
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    const distHtml = path.join(__dirname, '..', 'dist', 'index.html');
    const buildStamp = fs.existsSync(distHtml)
      ? Math.floor(fs.statSync(distHtml).mtimeMs)
      : 0;
    return `${pkg.version || '1.0.0'}-${buildStamp}`;
  } catch {
    return '1.0.0-0';
  }
}

function getDataRevision() {
  const row = db.prepare(`SELECT value FROM system_settings WHERE key = 'data_revision'`).get();
  return parseInt(row?.value || '1', 10) || 1;
}

function bumpDataRevision() {
  const next = getDataRevision() + 1;
  db.prepare(
    `INSERT INTO system_settings (key, value, updated_at) VALUES ('data_revision', ?, datetime('now', 'localtime'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(String(next));
  return next;
}

function getMaintenanceState() {
  const modeRow = db.prepare(`SELECT value, updated_at FROM system_settings WHERE key = 'maintenance_mode'`).get();
  const msgRow = db.prepare(`SELECT value FROM system_settings WHERE key = 'maintenance_message'`).get();
  return {
    maintenance: modeRow?.value === '1',
    maintenance_message:
      msgRow?.value ||
      'Sistem sedang dalam pemeliharaan rutin. Data akan diperbarui otomatis setelah selesai.',
    updated_at: modeRow?.updated_at || null,
  };
}

function broadcastEvent(eventName, payload = {}) {
  if (eventName === 'data_changed' || eventName === 'account_revoked') {
    bumpDataRevision();
  }
  const data = JSON.stringify({
    ...payload,
    data_revision: getDataRevision(),
    timestamp: new Date().toISOString(),
  });
  for (const client of sseClients) {
    try {
      client.write(`event: ${eventName}\ndata: ${data}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Keep-alive heartbeat every 25s (hanya untuk server persistent non-serverless)
if (!IS_VERCEL) {
  setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(`: heartbeat\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);
}

app.get('/api/system/status', (req, res) => {
  try {
    const state = getMaintenanceState();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      online: true,
      sse_supported: !IS_VERCEL,
      data_revision: getDataRevision(),
      version: getAppVersion(),
      ...state,
      connected_clients: sseClients.size,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/system/maintenance', requireAdmin, (req, res) => {
  try {
    const { maintenance, message } = req.body;
    const isMaint = Boolean(maintenance);
    db.prepare(
      `UPDATE system_settings SET value = ?, updated_at = datetime('now', 'localtime') WHERE key = 'maintenance_mode'`
    ).run(isMaint ? '1' : '0');

    if (typeof message === 'string' && message.trim()) {
      db.prepare(
        `UPDATE system_settings SET value = ?, updated_at = datetime('now', 'localtime') WHERE key = 'maintenance_message'`
      ).run(message.trim());
    }

    const state = getMaintenanceState();
    broadcastEvent('maintenance_changed', {
      ...state,
      version: getAppVersion(),
    });

    // When maintenance finishes, also trigger data refresh across all clients
    if (!isMaint) {
      broadcastEvent('data_changed', { scope: 'all', reason: 'maintenance_finished' });
    }

    res.json({
      success: true,
      version: getAppVersion(),
      ...state,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);

  const initialPayload = JSON.stringify({
    online: true,
    version: getAppVersion(),
    ...getMaintenanceState(),
    timestamp: new Date().toISOString(),
  });
  res.write(`event: connected\ndata: ${initialPayload}\n\n`);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

// ===================== DASHBOARD =====================
app.get('/api/dashboard', (req, res) => {
  try {
    const summary = db
      .prepare(`
        SELECT
          COUNT(*) AS total_assets,
          COALESCE(SUM(stock), 0) AS total_units,
          SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) AS out_of_stock,
          SUM(CASE WHEN stock > 0 AND stock <= min_stock THEN 1 ELSE 0 END) AS low_stock
        FROM assets
      `)
      .get();

    const requestSummary = db
      .prepare(`
        SELECT
          COUNT(*) AS total_requests,
          SUM(CASE WHEN status = 'Menunggu' THEN 1 ELSE 0 END) AS pending_requests,
          SUM(CASE WHEN status = 'Disetujui' THEN 1 ELSE 0 END) AS approved_requests,
          SUM(CASE WHEN status = 'Selesai' THEN 1 ELSE 0 END) AS completed_requests
        FROM requests
      `)
      .get();

    const scanToday = db
      .prepare(`
        SELECT COUNT(*) AS count, COALESCE(SUM(ABS(quantity_change)), 0) AS units_out
        FROM stock_logs
        WHERE type = 'KELUAR_SCAN' AND date(created_at) = date('now', 'localtime')
      `)
      .get();

    const categories = db
      .prepare(`
        SELECT category, COUNT(*) AS item_count, COALESCE(SUM(stock), 0) AS total_stock
        FROM assets
        GROUP BY category
        ORDER BY item_count DESC
      `)
      .all();

    const accountSummary = db
      .prepare(`
        SELECT
          SUM(CASE WHEN role = 'owner' THEN 1 ELSE 0 END) AS owners,
          SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins,
          SUM(CASE WHEN role = 'user' THEN 1 ELSE 0 END) AS users
        FROM users
      `)
      .get();

    res.json({
      assets: {
        total_assets: summary.total_assets || 0,
        total_units: summary.total_units || 0,
        out_of_stock: summary.out_of_stock || 0,
        low_stock: summary.low_stock || 0,
      },
      requests: {
        total_requests: requestSummary.total_requests || 0,
        pending_requests: requestSummary.pending_requests || 0,
        approved_requests: requestSummary.approved_requests || 0,
        completed_requests: requestSummary.completed_requests || 0,
      },
      scans_today: {
        count: scanToday.count || 0,
        units_out: scanToday.units_out || 0,
      },
      accounts: {
        owners: accountSummary.owners || 0,
        admins: accountSummary.admins || 0,
        users: accountSummary.users || 0,
      },
      connected_clients: sseClients.size,
      categories,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================== LABS =====================
app.get('/api/labs', (req, res) => {
  try {
    const labs = db
      .prepare(`
        SELECT l.*,
          (SELECT COUNT(*) FROM requests r WHERE r.lab_id = l.id) AS total_requests,
          (SELECT COUNT(*) FROM requests r WHERE r.lab_id = l.id AND r.status = 'Menunggu') AS pending_requests
        FROM labs l
        ORDER BY l.name ASC
      `)
      .all();
    res.json(labs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/labs', requireAdmin, (req, res) => {
  try {
    const { code, name, pic, location = '' } = req.body;
    if (!code?.trim() || !name?.trim() || !pic?.trim()) {
      return res.status(400).json({ error: 'Kode Lab, Nama Lab, dan Penanggung Jawab wajib diisi.' });
    }
    const cleanCode = code.trim().toUpperCase();
    const result = db
      .prepare('INSERT INTO labs (code, name, pic, location) VALUES (?, ?, ?, ?)')
      .run(cleanCode, name.trim(), pic.trim(), location.trim());
    const lab = db.prepare('SELECT * FROM labs WHERE id = ?').get(result.lastInsertRowid);
    broadcastEvent('data_changed', { scope: 'labs', action: 'create', id: lab.id });
    res.status(201).json(lab);
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Kode Lab sudah terdaftar.' });
    }
    res.status(500).json({ error: err.message });
  }
});

// ===================== ASSETS =====================
app.get('/api/assets', (req, res) => {
  try {
    const { q = '', category = '', status = '' } = req.query;
    const conditions = [];
    const params = [];

    if (q.trim()) {
      conditions.push('(LOWER(name) LIKE ? OR LOWER(code) LIKE ? OR LOWER(location) LIKE ? OR LOWER(description) LIKE ?)');
      const term = `%${q.trim().toLowerCase()}%`;
      params.push(term, term, term, term);
    }
    if (category.trim() && category !== 'Semua') {
      conditions.push('category = ?');
      params.push(category.trim());
    }
    if (status === 'tersedia') {
      conditions.push('stock > min_stock');
    } else if (status === 'menipis') {
      conditions.push('stock > 0 AND stock <= min_stock');
    } else if (status === 'habis') {
      conditions.push('stock = 0');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const assets = db
      .prepare(`SELECT * FROM assets ${whereClause} ORDER BY updated_at DESC, id DESC`)
      .all(...params);
    res.json(assets);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/assets/code/:code', (req, res) => {
  try {
    const code = decodeURIComponent(req.params.code).trim();
    const asset = db
      .prepare('SELECT * FROM assets WHERE UPPER(code) = UPPER(?)')
      .get(code);
    if (!asset) {
      return res.status(404).json({ error: `Barang dengan kode "${code}" tidak ditemukan di database Ruang Aset.` });
    }
    res.json(asset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/assets', requireAdmin, (req, res) => {
  try {
    const {
      code,
      name,
      category,
      stock = 0,
      min_stock = 5,
      unit = 'Unit',
      location = 'Rak Utama',
      condition = 'Baik',
      description = '',
      actor = 'Admin Ruang Aset',
    } = req.body;

    if (!name?.trim() || !category?.trim()) {
      return res.status(400).json({ error: 'Nama barang dan kategori wajib diisi.' });
    }

    const parsedStock = Math.max(0, parseInt(stock, 10) || 0);
    const parsedMinStock = Math.max(0, parseInt(min_stock, 10) || 0);
    const assetCode = code?.trim() ? code.trim().toUpperCase() : generateNextAssetCode();

    const result = db
      .prepare(`
        INSERT INTO assets (code, name, category, stock, min_stock, unit, location, condition, description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        assetCode,
        name.trim(),
        category.trim(),
        parsedStock,
        parsedMinStock,
        unit.trim() || 'Unit',
        location.trim() || 'Rak Utama',
        condition.trim() || 'Baik',
        description.trim()
      );

    const created = db.prepare('SELECT * FROM assets WHERE id = ?').get(result.lastInsertRowid);

    if (parsedStock > 0) {
      db.prepare(`
        INSERT INTO stock_logs (asset_id, asset_code, asset_name, type, quantity_change, stock_before, stock_after, scan_method, actor, note)
        VALUES (?, ?, ?, 'MASUK', ?, 0, ?, 'INPUT_ASET', ?, 'Input barang baru ke Ruang Aset')
      `).run(created.id, created.code, created.name, parsedStock, parsedStock, actor);
    }

    broadcastEvent('data_changed', { scope: 'assets', action: 'create', id: created.id });
    res.status(201).json(created);
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Kode Barcode/QR sudah digunakan oleh barang lain.' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/assets/:id', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    }

    const {
      code = existing.code,
      name = existing.name,
      category = existing.category,
      stock = existing.stock,
      min_stock = existing.min_stock,
      unit = existing.unit,
      location = existing.location,
      condition = existing.condition,
      description = existing.description,
      actor = 'Admin Ruang Aset',
    } = req.body;

    const newStock = Math.max(0, parseInt(stock, 10));
    const newMinStock = Math.max(0, parseInt(min_stock, 10));

    db.prepare(`
      UPDATE assets
      SET code = ?, name = ?, category = ?, stock = ?, min_stock = ?, unit = ?, location = ?, condition = ?, description = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code.trim().toUpperCase(),
      name.trim(),
      category.trim(),
      newStock,
      newMinStock,
      unit.trim(),
      location.trim(),
      condition.trim(),
      description.trim(),
      id
    );

    if (newStock !== existing.stock) {
      const diff = newStock - existing.stock;
      db.prepare(`
        INSERT INTO stock_logs (asset_id, asset_code, asset_name, type, quantity_change, stock_before, stock_after, scan_method, actor, note)
        VALUES (?, ?, ?, 'PENYESUAIAN', ?, ?, ?, 'MANUAL', ?, 'Penyesuaian stok dari Ruang Aset')
      `).run(id, code.trim().toUpperCase(), name.trim(), diff, existing.stock, newStock, actor);
    }

    const updated = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
    broadcastEvent('data_changed', { scope: 'assets', action: 'update', id: updated.id });
    res.json(updated);
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Kode Barcode/QR sudah digunakan.' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/assets/:id/restock', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { quantity, actor = 'Admin Ruang Aset', note = 'Penambahan stok masuk' } = req.body;
    const addQty = parseInt(quantity, 10);
    if (!addQty || addQty <= 0) {
      return res.status(400).json({ error: 'Jumlah tambah stok harus lebih dari 0.' });
    }

    const existing = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    }

    const newStock = existing.stock + addQty;
    db.prepare(`
      UPDATE assets SET stock = ?, updated_at = datetime('now', 'localtime') WHERE id = ?
    `).run(newStock, id);

    db.prepare(`
      INSERT INTO stock_logs (asset_id, asset_code, asset_name, type, quantity_change, stock_before, stock_after, scan_method, actor, note)
      VALUES (?, ?, ?, 'MASUK', ?, ?, ?, 'INPUT_ASET', ?, ?)
    `).run(existing.id, existing.code, existing.name, addQty, existing.stock, newStock, actor, note);

    const updated = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
    broadcastEvent('data_changed', { scope: 'assets', action: 'restock', id: updated.id });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/assets/:id', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    }
    db.prepare('DELETE FROM assets WHERE id = ?').run(id);
    broadcastEvent('data_changed', { scope: 'assets', action: 'delete', id });
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================== LAB REQUESTS =====================
app.get('/api/requests', (req, res) => {
  try {
    const { lab_id = '', status = '' } = req.query;
    const conditions = [];
    const params = [];

    if (lab_id && lab_id !== 'Semua') {
      conditions.push('r.lab_id = ?');
      params.push(parseInt(lab_id, 10));
    }
    if (status && status !== 'Semua') {
      conditions.push('r.status = ?');
      params.push(status);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`
        SELECT
          r.*,
          l.code AS lab_code,
          l.name AS lab_name,
          l.pic AS lab_pic,
          a.code AS asset_code,
          a.name AS asset_name,
          a.stock AS asset_stock,
          a.unit AS asset_unit,
          a.location AS asset_location
        FROM requests r
        JOIN labs l ON r.lab_id = l.id
        JOIN assets a ON r.asset_id = a.id
        ${whereClause}
        ORDER BY
          CASE r.status WHEN 'Menunggu' THEN 1 WHEN 'Disetujui' THEN 2 WHEN 'Selesai' THEN 3 ELSE 4 END,
          r.created_at DESC
      `)
      .all(...params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/requests', requireAuthenticated, (req, res) => {
  try {
    const {
      lab_id,
      asset_id,
      quantity,
      requester_name,
      purpose = '',
      priority = 'Normal',
    } = req.body;

    const qty = parseInt(quantity, 10);
    if (!lab_id || !asset_id || !qty || qty <= 0 || !requester_name?.trim()) {
      return res.status(400).json({
        error: 'Lab, Barang, Jumlah (> 0), dan Nama Pemohon wajib diisi.',
      });
    }

    const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(parseInt(asset_id, 10));
    if (!asset) {
      return res.status(404).json({ error: 'Barang yang diminta tidak ditemukan.' });
    }

    const lab = db.prepare('SELECT * FROM labs WHERE id = ?').get(parseInt(lab_id, 10));
    if (!lab) {
      return res.status(404).json({ error: 'Lab tidak ditemukan.' });
    }

    const reqCode = generateNextRequestCode();
    const result = db
      .prepare(`
        INSERT INTO requests (request_code, lab_id, asset_id, quantity, fulfilled_qty, requester_name, purpose, priority, status)
        VALUES (?, ?, ?, ?, 0, ?, ?, ?, 'Menunggu')
      `)
      .run(
        reqCode,
        lab.id,
        asset.id,
        qty,
        requester_name.trim(),
        purpose.trim(),
        priority === 'Mendesak' ? 'Mendesak' : 'Normal'
      );

    const created = db
      .prepare(`
        SELECT r.*, l.code AS lab_code, l.name AS lab_name, a.code AS asset_code, a.name AS asset_name, a.unit AS asset_unit, a.stock AS asset_stock
        FROM requests r
        JOIN labs l ON r.lab_id = l.id
        JOIN assets a ON r.asset_id = a.id
        WHERE r.id = ?
      `)
      .get(result.lastInsertRowid);

    broadcastEvent('data_changed', { scope: 'requests', action: 'create', id: created.id });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/requests/:id/status', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { status, admin_note = '' } = req.body;
    const allowed = ['Menunggu', 'Disetujui', 'Selesai', 'Ditolak'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Status tidak valid.' });
    }

    const existing = db.prepare('SELECT * FROM requests WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Permintaan tidak ditemukan.' });
    }

    db.prepare(`
      UPDATE requests
      SET status = ?, admin_note = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(status, admin_note.trim(), id);

    const updated = db
      .prepare(`
        SELECT r.*, l.code AS lab_code, l.name AS lab_name, a.code AS asset_code, a.name AS asset_name, a.unit AS asset_unit, a.stock AS asset_stock
        FROM requests r
        JOIN labs l ON r.lab_id = l.id
        JOIN assets a ON r.asset_id = a.id
        WHERE r.id = ?
      `)
      .get(id);

    broadcastEvent('data_changed', { scope: 'requests', action: 'status', id: updated.id });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================== SCAN BARCODE / QR DEDUCTION =====================
app.post('/api/scan/deduct', requireAuthenticated, (req, res) => {
  try {
    const {
      code,
      quantity = 1,
      lab_id = null,
      request_id = null,
      scan_method = 'SCANNER_BARCODE',
      actor = 'Petugas Ruang Aset',
      note = '',
    } = req.body;

    if (!code?.trim()) {
      return res.status(400).json({ error: 'Kode Barcode/QR wajib di-scan atau diisi.' });
    }

    const qty = parseInt(quantity, 10);
    if (!qty || qty <= 0) {
      return res.status(400).json({ error: 'Jumlah barang keluar harus minimal 1.' });
    }

    const asset = db
      .prepare('SELECT * FROM assets WHERE UPPER(code) = UPPER(?)')
      .get(code.trim());

    if (!asset) {
      return res.status(404).json({
        error: `Kode "${code.trim()}" tidak ditemukan di database Ruang Aset.`,
      });
    }

    if (asset.stock < qty) {
      return res.status(400).json({
        error: `Stok "${asset.name}" tidak mencukupi! Stok saat ini: ${asset.stock} ${asset.unit}.`,
      });
    }

    let resolvedLabId = lab_id ? parseInt(lab_id, 10) : null;
    let resolvedRequest = null;

    if (request_id) {
      resolvedRequest = db
        .prepare('SELECT * FROM requests WHERE id = ?')
        .get(parseInt(request_id, 10));
      if (resolvedRequest) {
        if (resolvedRequest.asset_id !== asset.id) {
          return res.status(400).json({
            error: `Barang yang di-scan (${asset.code}) tidak cocok dengan permintaan ${resolvedRequest.request_code}.`,
          });
        }
        resolvedLabId = resolvedRequest.lab_id;
      }
    }

    const stockBefore = asset.stock;
    const stockAfter = stockBefore - qty;

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE assets
        SET stock = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(stockAfter, asset.id);

      let requestStatusUpdated = null;
      if (resolvedRequest) {
        const newFulfilled = resolvedRequest.fulfilled_qty + qty;
        const newStatus = newFulfilled >= resolvedRequest.quantity ? 'Selesai' : 'Disetujui';
        db.prepare(`
          UPDATE requests
          SET fulfilled_qty = ?, status = ?, updated_at = datetime('now', 'localtime')
          WHERE id = ?
        `).run(newFulfilled, newStatus, resolvedRequest.id);
        requestStatusUpdated = {
          request_code: resolvedRequest.request_code,
          fulfilled_qty: newFulfilled,
          quantity: resolvedRequest.quantity,
          status: newStatus,
        };
      }

      const logNote =
        note.trim() ||
        (resolvedRequest
          ? `Pengambilan via scan untuk ${resolvedRequest.request_code}`
          : 'Pengurangan stok melalui scan Barcode/QR');

      const logResult = db
        .prepare(`
          INSERT INTO stock_logs (
            asset_id, asset_code, asset_name, type, quantity_change,
            stock_before, stock_after, lab_id, request_id, scan_method, actor, note
          )
          VALUES (?, ?, ?, 'KELUAR_SCAN', ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          asset.id,
          asset.code,
          asset.name,
          -qty,
          stockBefore,
          stockAfter,
          resolvedLabId,
          resolvedRequest ? resolvedRequest.id : null,
          scan_method,
          actor.trim() || 'Petugas Ruang Aset',
          logNote
        );

      db.exec('COMMIT');

      const updatedAsset = db.prepare('SELECT * FROM assets WHERE id = ?').get(asset.id);
      const createdLog = db
        .prepare(`
          SELECT sl.*, l.name AS lab_name, r.request_code
          FROM stock_logs sl
          LEFT JOIN labs l ON sl.lab_id = l.id
          LEFT JOIN requests r ON sl.request_id = r.id
          WHERE sl.id = ?
        `)
        .get(logResult.lastInsertRowid);

      broadcastEvent('data_changed', {
        scope: 'scan',
        action: 'deduct',
        asset_id: asset.id,
        code: asset.code,
      });

      res.json({
        success: true,
        message: `Berhasil mengurangi ${qty} ${asset.unit} ${asset.name}. Sisa stok: ${stockAfter} ${asset.unit}.`,
        asset: updatedAsset,
        log: createdLog,
        request: requestStatusUpdated,
      });
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================== STOCK LOGS =====================
app.get('/api/logs', (req, res) => {
  try {
    const { type = '', q = '', limit = '200' } = req.query;
    const conditions = [];
    const params = [];

    if (type && type !== 'Semua') {
      conditions.push('sl.type = ?');
      params.push(type);
    }
    if (q.trim()) {
      conditions.push(
        '(LOWER(sl.asset_name) LIKE ? OR LOWER(sl.asset_code) LIKE ? OR LOWER(sl.actor) LIKE ? OR LOWER(sl.note) LIKE ?)'
      );
      const term = `%${q.trim().toLowerCase()}%`;
      params.push(term, term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const parsedLimit = Math.min(500, Math.max(10, parseInt(limit, 10) || 200));

    const logs = db
      .prepare(`
        SELECT sl.*, l.name AS lab_name, l.code AS lab_code, r.request_code
        FROM stock_logs sl
        LEFT JOIN labs l ON sl.lab_id = l.id
        LEFT JOIN requests r ON sl.request_id = r.id
        ${whereClause}
        ORDER BY sl.id DESC
        LIMIT ?
      `)
      .all(...params, parsedLimit);

    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve production frontend if built
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
        if (filePath.endsWith('sw.js') || filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      },
    })
  );
  app.get('/owner', (req, res) => {
    res.sendFile(path.join(distDir, 'owner.html'));
  });
  app.get('/owner/{*splat}', (req, res) => {
    res.sendFile(path.join(distDir, 'owner.html'));
  });
  app.get('/admin', (req, res) => {
    res.sendFile(path.join(distDir, 'admin.html'));
  });
  app.get('/admin/{*splat}', (req, res) => {
    res.sendFile(path.join(distDir, 'admin.html'));
  });
  app.get('/{*splat}', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(distDir, 'index.html'));
    }
  });
}

function getLocalIP() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

if (!IS_VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    const lanIp = getLocalIP();
    console.log(`Server Ruang Aset berjalan di http://localhost:${PORT}`);
    if (lanIp) {
      console.log(`Akses dari HP / perangkat satu Wi-Fi: http://${lanIp}:${PORT}`);
    }
  });
}

export default app;
