import { useEffect, useState, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  Plus,
  Search,
  QrCode,
  Edit3,
  Trash2,
  PackagePlus,
  Printer,
  CheckCircle2,
  AlertCircle,
  X,
  Wrench,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { api, ASSET_CATEGORIES, ASSET_UNITS, getStockBadge } from '../api';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';
import BarcodeModal from '../components/BarcodeModal';

const EMPTY_FORM = {
  code: '',
  name: '',
  category: 'Elektronik',
  stock: 10,
  min_stock: 3,
  unit: 'Unit',
  location: 'Rak A-01',
  condition: 'Baik',
  description: '',
};

export default function RuangAset() {
  const { dataVersion, maintenance, toggleMaintenance } = useSync();
  const { admin } = useAuth();
  const [assets, setAssets] = useState([]);
  const [togglingMaint, setTogglingMaint] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminUsers, setAdminUsers] = useState([]);
  const [newAdmin, setNewAdmin] = useState({ nip: '', name: '', role: 'Admin' });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [selectedBarcode, setSelectedBarcode] = useState(null);
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockQty, setRestockQty] = useState(5);
  const [restockNote, setRestockNote] = useState('');

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAssets({ q: search });
      setAssets(data);
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchAssets, 150);
    return () => clearTimeout(t);
  }, [fetchAssets, dataVersion]);

  const openAdminModal = async () => {
    setShowAdminModal(true);
    try {
      const list = await api.getAdminUsers();
      setAdminUsers(list);
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    try {
      await api.createAdminUser(newAdmin);
      setNewAdmin({ nip: '', name: '', role: 'Admin' });
      const list = await api.getAdminUsers();
      setAdminUsers(list);
      showToast('success', 'Akun Admin / Host baru berhasil ditambahkan.');
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleDeleteAdmin = async (u) => {
    if (!window.confirm(`Hapus akses Admin "${u.name}" (NIP ${u.nip})?`)) return;
    try {
      await api.deleteAdminUser(u.id);
      const list = await api.getAdminUsers();
      setAdminUsers(list);
      showToast('success', `Akses "${u.name}" telah dihapus.`);
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleToggleMaintenance = async () => {
    setTogglingMaint(true);
    try {
      const next = !maintenance;
      await toggleMaintenance(
        next,
        'Ruang Aset sedang melakukan maintenance & sinkronisasi database. Halaman akan otomatis terbarui setelah selesai.'
      );
      showToast(
        'success',
        next
          ? 'Mode Maintenance diaktifkan. Perangkat lain otomatis menunggu dan akan sinkron ulang saat dimatikan.'
          : 'Mode Maintenance dimatikan! Seluruh perangkat otomatis memperbarui data terbaru.'
      );
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setTogglingMaint(false);
    }
  };

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (asset) => {
    setEditingId(asset.id);
    setForm({
      code: asset.code,
      name: asset.name,
      category: asset.category,
      stock: asset.stock,
      min_stock: asset.min_stock,
      unit: asset.unit,
      location: asset.location,
      condition: asset.condition,
      description: asset.description || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        const updated = await api.updateAsset(editingId, form);
        showToast('success', `Data "${updated.name}" berhasil diperbarui.`);
      } else {
        const created = await api.createAsset(form);
        showToast('success', `Barang "${created.name}" (${created.code}) berhasil ditambahkan ke database!`);
        setSelectedBarcode(created);
      }
      setShowForm(false);
      setForm(EMPTY_FORM);
      setEditingId(null);
      fetchAssets();
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRestock = async (e) => {
    e.preventDefault();
    if (!restockTarget) return;
    try {
      const updated = await api.restockAsset(restockTarget.id, {
        quantity: restockQty,
        note: restockNote || 'Penambahan stok masuk Ruang Aset',
      });
      showToast(
        'success',
        `Stok "${updated.name}" bertambah +${restockQty} ${updated.unit} (total: ${updated.stock}).`
      );
      setRestockTarget(null);
      setRestockQty(5);
      setRestockNote('');
      fetchAssets();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleDelete = async (asset) => {
    if (!window.confirm(`Hapus barang "${asset.name}" (${asset.code}) dari database Ruang Aset?`)) {
      return;
    }
    try {
      await api.deleteAsset(asset.id);
      showToast('success', `Barang "${asset.name}" telah dihapus.`);
      fetchAssets();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleBatchPrintQR = async () => {
    if (assets.length === 0) return;
    const cardsHtml = await Promise.all(
      assets.map(async (a) => {
        const qr = await QRCode.toDataURL(a.code, { width: 160, margin: 1 });
        return `
          <div class="card">
            <img src="${qr}" alt="${a.code}" />
            <div class="code">${a.code}</div>
            <div class="name">${a.name}</div>
            <div class="loc">${a.location} • ${a.category}</div>
          </div>
        `;
      })
    );

    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Cetak Massal Label QR Ruang Aset</title>
          <style>
            body { font-family: system-ui, sans-serif; padding: 16px; color: #0f172a; }
            h2 { text-align: center; margin-bottom: 16px; font-size: 18px; }
            .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
            .card {
              border: 1.5px solid #cbd5e1;
              border-radius: 10px;
              padding: 12px;
              text-align: center;
              break-inside: avoid;
            }
            .card img { width: 120px; height: 120px; display: block; margin: 0 auto 6px; }
            .code { font-family: monospace; font-weight: 700; font-size: 12px; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; display: inline-block; }
            .name { font-weight: 700; font-size: 12px; margin-top: 6px; }
            .loc { font-size: 10px; color: #64748b; margin-top: 2px; }
          </style>
        </head>
        <body>
          <h2>Lembar Label QR — Database Ruang Aset (${assets.length} Barang)</h2>
          <div class="grid">${cardsHtml.join('')}</div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-100 text-teal-800 mb-2">
            Tampilan 2 • Admin Ruang Aset
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Input & Kelola Database Ruang Aset
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Tambahkan barang baru, kelola stok masuk, dan cetak label QR / Barcode otomatis untuk setiap aset.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openAdminModal}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition"
          >
            <Users className="w-4 h-4 text-teal-600" />
            Kelola Admin
          </button>
          <button
            onClick={handleToggleMaintenance}
            disabled={togglingMaint}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition ${
              maintenance
                ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Wrench className="w-4 h-4" />
            {maintenance ? 'Selesaikan Maintenance' : 'Mode Maintenance'}
          </button>
          <button
            onClick={handleBatchPrintQR}
            disabled={assets.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40 transition"
          >
            <Printer className="w-4 h-4" />
            Cetak Semua QR
          </button>
          <button
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Input Barang Baru
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium border ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button onClick={() => setToast(null)}>
            <X className="w-4 h-4 opacity-60 hover:opacity-100" />
          </button>
        </div>
      )}

      {/* Create / Edit Asset Form Card */}
      {showForm && (
        <div className="bg-white rounded-2xl border-2 border-teal-500/40 shadow-lg overflow-hidden">
          <div className="px-6 py-4 bg-teal-50/70 border-b border-teal-100 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {editingId ? 'Edit Data Barang Aset' : 'Form Input Barang Baru ke Database'}
              </h3>
              <p className="text-xs text-slate-600">
                Kode Barcode/QR akan dibuat otomatis jika kolom kode dikosongkan.
              </p>
            </div>
            <button
              onClick={() => setShowForm(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kode Barcode / QR <span className="text-slate-400 font-normal">(Opsional / Otomatis)</span>
                </label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="Kosongkan untuk auto (AST-2026-...)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Barang <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: Osiloskop Digital Rigol 100MHz"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="col-span-2 md:col-span-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kategori</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                >
                  {ASSET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Stok {editingId ? 'Saat Ini' : 'Awal'}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Stok Minimum</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.min_stock}
                  onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Satuan</label>
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                >
                  {ASSET_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kondisi</label>
                <select
                  value={form.condition}
                  onChange={(e) => setForm({ ...form, condition: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                >
                  <option value="Baik">Baik</option>
                  <option value="Perlu Cek">Perlu Cek</option>
                  <option value="Rusak Ringan">Rusak Ringan</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Lokasi Penyimpanan</label>
                <input
                  type="text"
                  required
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Contoh: Rak A-02 / Lemari B-01"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Spesifikasi / Deskripsi</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Keterangan singkat, merk, tipe, atau catatan penggunaan..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 shadow-xs"
              >
                {saving
                  ? 'Menyimpan...'
                  : editingId
                  ? 'Simpan Perubahan'
                  : 'Simpan & Generate QR/Barcode'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search & Asset Management Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari barang atau kode di database..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>
          <p className="text-xs font-medium text-slate-500">
            Total <span className="font-bold text-slate-900">{assets.length}</span> barang di database
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Kode Barcode/QR</th>
                <th className="py-3.5 px-4">Barang & Lokasi</th>
                <th className="py-3.5 px-4">Kategori</th>
                <th className="py-3.5 px-4 text-right">Stok / Min</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Kelola</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading && assets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Memuat data...
                  </td>
                </tr>
              ) : assets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Belum ada barang. Klik &ldquo;Input Barang Baru&rdquo; untuk memulai.
                  </td>
                </tr>
              ) : (
                assets.map((asset) => {
                  const badge = getStockBadge(asset);
                  return (
                    <tr key={asset.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4">
                        <button
                          onClick={() => setSelectedBarcode(asset)}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-800 hover:bg-teal-50 hover:text-teal-700 transition"
                          title="Klik untuk lihat & cetak QR/Barcode"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          {asset.code}
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{asset.name}</p>
                        <p className="text-xs text-slate-500">
                          {asset.location} • Kondisi: {asset.condition}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-600">{asset.category}</td>
                      <td className="py-3.5 px-4 text-right">
                        <span className="font-extrabold text-slate-900">{asset.stock}</span>
                        <span className="text-xs text-slate-400">
                          {' '}
                          / min {asset.min_stock} {asset.unit}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${badge.className}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => {
                              setRestockTarget(asset);
                              setRestockQty(5);
                              setRestockNote('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition"
                            title="Tambah Stok Masuk"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            +Stok
                          </button>
                          <button
                            onClick={() => openEditForm(asset)}
                            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
                            title="Edit Barang"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(asset)}
                            className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                            title="Hapus Barang"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Restock Modal */}
      {restockTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setRestockTarget(null)}
        >
          <form
            onSubmit={handleRestock}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Tambah Stok Masuk</h3>
                <p className="text-xs text-slate-600">{restockTarget.name}</p>
              </div>
              <button type="button" onClick={() => setRestockTarget(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between text-xs bg-slate-50 px-3.5 py-2.5 rounded-xl">
                <span className="text-slate-500">Stok saat ini</span>
                <span className="font-bold text-slate-900">
                  {restockTarget.stock} {restockTarget.unit}
                </span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jumlah Barang Masuk ({restockTarget.unit})
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Catatan</label>
                <input
                  type="text"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder="Contoh: Pengadaan batch semester baru"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>
            </div>
            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-white"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
              >
                Simpan Stok Masuk
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Admin / Host Accounts Modal */}
      {showAdminModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setShowAdminModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-teal-400" />
                <div>
                  <h3 className="font-bold text-sm">Kelola Akun Admin / Host (NIP & Nama)</h3>
                  <p className="text-[11px] text-slate-400">NIP & Nama terdaftar digunakan untuk login akses penuh</p>
                </div>
              </div>
              <button onClick={() => setShowAdminModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <form onSubmit={handleAddAdmin} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <p className="text-xs font-bold text-slate-800">Tambah Admin / Host Baru</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newAdmin.nip}
                    onChange={(e) => setNewAdmin({ ...newAdmin, nip: e.target.value })}
                    placeholder="NIP Pegawai"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={newAdmin.name}
                    onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })}
                    placeholder="Nama Lengkap"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={newAdmin.role}
                    onChange={(e) => setNewAdmin({ ...newAdmin, role: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                  >
                    <option value="Admin">Role: Admin</option>
                    <option value="Host">Role: Host</option>
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700"
                  >
                    + Tambah Akun
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Daftar NIP Terdaftar ({adminUsers.length})
                </p>
                {adminUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {u.name}{' '}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 ml-1">
                          {u.role}
                        </span>
                        {admin?.id === u.id && (
                          <span className="text-[10px] font-semibold text-slate-400 ml-1">(Anda)</span>
                        )}
                      </p>
                      <p className="font-mono text-xs text-slate-500">NIP: {u.nip}</p>
                    </div>
                    {admin?.id !== u.id && (
                      <button
                        onClick={() => handleDeleteAdmin(u)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Hapus akun admin"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <BarcodeModal asset={selectedBarcode} onClose={() => setSelectedBarcode(null)} />
    </div>
  );
}
