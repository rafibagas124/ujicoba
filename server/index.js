import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db,
  initDatabase,
  generateNextAssetCode,
  generateNextRequestCode,
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initDatabase();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ===================== REAL-TIME SSE & SYSTEM STATUS =====================
const sseClients = new Set();

function getAppVersion() {
  try {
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
  const data = JSON.stringify({
    ...payload,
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

// Keep-alive heartbeat every 25s
setInterval(() => {
  for (const client of sseClients) {
    try {
      client.write(`: heartbeat\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}, 25000);

app.get('/api/system/status', (req, res) => {
  try {
    const state = getMaintenanceState();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      online: true,
      version: getAppVersion(),
      ...state,
      connected_clients: sseClients.size,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/system/maintenance', (req, res) => {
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

app.post('/api/labs', (req, res) => {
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

app.post('/api/assets', (req, res) => {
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

app.put('/api/assets/:id', (req, res) => {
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

app.post('/api/assets/:id/restock', (req, res) => {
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

app.delete('/api/assets/:id', (req, res) => {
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

app.post('/api/requests', (req, res) => {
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

app.patch('/api/requests/:id/status', (req, res) => {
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
app.post('/api/scan/deduct', (req, res) => {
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
        }
        if (filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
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

app.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLocalIP();
  console.log(`Server Ruang Aset berjalan di http://localhost:${PORT}`);
  if (lanIp) {
    console.log(`Akses dari HP / perangkat satu Wi-Fi: http://${lanIp}:${PORT}`);
  }
});
