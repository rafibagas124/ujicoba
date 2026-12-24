import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FlaskConical,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  ScanBarcode,
  Plus,
  AlertCircle,
  X,
  Building2,
} from 'lucide-react';
import { api, formatDateTime } from '../api';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';

const STATUS_STYLES = {
  Menunggu: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  Disetujui: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  Selesai: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  Ditolak: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
};

export default function PermintaanLab() {
  const navigate = useNavigate();
  const { dataVersion } = useSync();
  const { user, isAdmin } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedAssetId = searchParams.get('asset_id') || '';

  const [labs, setLabs] = useState([]);
  const [assets, setAssets] = useState([]);
  const [requests, setRequests] = useState([]);
  const [filterLab, setFilterLab] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Request Form
  const [form, setForm] = useState({
    lab_id: '',
    asset_id: preselectedAssetId,
    quantity: 1,
    requester_name: user?.name || '',
    priority: 'Normal',
    purpose: '',
  });

  useEffect(() => {
    if (user?.name) {
      setForm((prev) => ({
        ...prev,
        requester_name: prev.requester_name || `${user.name} (${user.nip})`,
      }));
    }
  }, [user]);
  const [submitting, setSubmitting] = useState(false);

  // New Lab Modal
  const [showLabModal, setShowLabModal] = useState(false);
  const [labForm, setLabForm] = useState({ code: '', name: '', pic: '', location: '' });

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [labsData, assetsData, reqData] = await Promise.all([
        api.getLabs(),
        api.getAssets(),
        api.getRequests({ lab_id: filterLab, status: filterStatus }),
      ]);
      setLabs(labsData);
      setAssets(assetsData);
      setRequests(reqData);
      setForm((prev) => ({
        ...prev,
        lab_id: prev.lab_id || (labsData[0]?.id ? String(labsData[0].id) : ''),
        asset_id: prev.asset_id || preselectedAssetId || (assetsData[0]?.id ? String(assetsData[0].id) : ''),
      }));
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [filterLab, filterStatus, preselectedAssetId]);

  useEffect(() => {
    loadAll();
  }, [loadAll, dataVersion]);

  const selectedAssetObj = assets.find((a) => String(a.id) === String(form.asset_id));

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await api.createRequest(form);
      showToast(
        'success',
        `Permintaan ${created.request_code} dari ${created.lab_name} berhasil dikirim ke Ruang Aset!`
      );
      setForm((prev) => ({
        ...prev,
        quantity: 1,
        purpose: '',
      }));
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (reqItem, newStatus) => {
    let note = '';
    if (newStatus === 'Disetujui') {
      note = 'Disetujui Ruang Aset. Silakan ambil barang dan lakukan scan QR/Barcode.';
    } else if (newStatus === 'Ditolak') {
      const reason = window.prompt('Alasan penolakan permintaan ini:', 'Stok sedang diprioritaskan');
      if (reason === null) return;
      note = reason;
    }

    try {
      await api.updateRequestStatus(reqItem.id, { status: newStatus, admin_note: note });
      showToast('success', `Permintaan ${reqItem.request_code} diubah menjadi "${newStatus}".`);
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleCreateLab = async (e) => {
    e.preventDefault();
    try {
      const created = await api.createLab(labForm);
      showToast('success', `Lab baru "${created.name}" berhasil didaftarkan!`);
      setShowLabModal(false);
      setLabForm({ code: '', name: '', pic: '', location: '' });
      setForm((prev) => ({ ...prev, lab_id: String(created.id) }));
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-violet-100 text-violet-800 mb-2">
            Tampilan 3 • Portal Permintaan Tiap Lab
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Permintaan Barang Laboratorium
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Setiap lab dapat mengajukan permintaan barang ke Ruang Aset, memantau persetujuan, lalu mengambil via Scan Barcode/QR.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowLabModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition"
          >
            <Plus className="w-4 h-4" />
            Daftarkan Lab Baru
          </button>
        )}
      </div>

      {/* Toast */}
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

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Request Submission Form */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 bg-violet-50/60 flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-violet-600 text-white flex items-center justify-center">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Ajukan Permintaan Barang</h3>
              <p className="text-xs text-slate-500">Pilih lab & barang dari database Ruang Aset</p>
            </div>
          </div>

          <form onSubmit={handleSubmitRequest} className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Laboratorium Pemohon <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={form.lab_id}
                onChange={(e) => setForm({ ...form, lab_id: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              >
                {labs.map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    {lab.name} ({lab.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Barang yang Diminta <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={form.asset_id}
                onChange={(e) => setForm({ ...form, asset_id: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              >
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name} — Stok: {asset.stock} {asset.unit}
                  </option>
                ))}
              </select>
              {selectedAssetObj && (
                <div className="mt-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-600">{selectedAssetObj.code}</span>
                  <span className="font-semibold text-slate-800">
                    Stok tersedia: {selectedAssetObj.stock} {selectedAssetObj.unit}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jumlah Diminta <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Prioritas</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                >
                  <option value="Normal">Normal</option>
                  <option value="Mendesak">Mendesak</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Pemohon / Laboran <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.requester_name}
                onChange={(e) => setForm({ ...form, requester_name: e.target.value })}
                placeholder="Contoh: Andi Prasetyo (Asisten Lab)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Keperluan / Keterangan</label>
              <textarea
                rows={3}
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="Contoh: Untuk praktikum mahasiswa kelas 2A minggu depan..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-50 transition shadow-xs"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Mengirim Permintaan...' : 'Kirim Permintaan ke Ruang Aset'}
            </button>
          </form>
        </div>

        {/* Right: Request List & Approval Panel */}
        <div className="lg:col-span-7 space-y-4">
          {/* Filter Bar */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex flex-col sm:flex-row gap-3">
            <select
              value={filterLab}
              onChange={(e) => setFilterLab(e.target.value)}
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white font-medium text-slate-700"
            >
              <option value="Semua">Semua Laboratorium</option>
              {labs.map((lab) => (
                <option key={lab.id} value={lab.id}>
                  {lab.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {['Semua', 'Menunggu', 'Disetujui', 'Selesai', 'Ditolak'].map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    filterStatus === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Requests Cards */}
          {loading && requests.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center text-sm text-slate-400">
              Memuat daftar permintaan...
            </div>
          ) : requests.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center text-sm text-slate-500">
              Belum ada permintaan barang untuk filter ini.
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((reqItem) => {
                const remaining = Math.max(0, reqItem.quantity - reqItem.fulfilled_qty);
                const pct = Math.min(100, Math.round((reqItem.fulfilled_qty / reqItem.quantity) * 100));

                return (
                  <div
                    key={reqItem.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs hover:border-slate-300 transition"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                          {reqItem.request_code}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            STATUS_STYLES[reqItem.status] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {reqItem.status}
                        </span>
                        {reqItem.priority === 'Mendesak' && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-600 text-white">
                            MENDESAK
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDateTime(reqItem.created_at)}
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-violet-700">
                        <Building2 className="w-3.5 h-3.5" />
                        {reqItem.lab_name} • Pemohon: {reqItem.requester_name}
                      </div>
                      <h4 className="font-bold text-slate-900 text-base mt-1">
                        {reqItem.asset_name}{' '}
                        <span className="font-mono text-xs font-medium text-slate-400">
                          ({reqItem.asset_code})
                        </span>
                      </h4>
                      {reqItem.purpose && (
                        <p className="text-xs text-slate-600 mt-1">{reqItem.purpose}</p>
                      )}
                    </div>

                    {/* Quantity & Progress */}
                    <div className="mt-4 bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-slate-600">
                          Diminta: <strong className="text-slate-900">{reqItem.quantity} {reqItem.asset_unit}</strong> • Sudah di-scan:{' '}
                          <strong className="text-teal-700">{reqItem.fulfilled_qty} {reqItem.asset_unit}</strong>
                        </span>
                        <span className="text-slate-500">
                          Stok Ruang Aset: <strong>{reqItem.asset_stock}</strong>
                        </span>
                      </div>
                      <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct >= 100 ? 'bg-emerald-500' : 'bg-teal-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {reqItem.admin_note && (
                      <p className="mt-3 text-xs text-slate-500 italic">
                        Catatan Ruang Aset: &ldquo;{reqItem.admin_note}&rdquo;
                      </p>
                    )}

                    {/* Action Buttons */}
                    <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                      {reqItem.status === 'Menunggu' && isAdmin && (
                        <>
                          <button
                            onClick={() => handleStatusChange(reqItem, 'Ditolak')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 transition"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Tolak
                          </button>
                          <button
                            onClick={() => handleStatusChange(reqItem, 'Disetujui')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Setujui Permintaan
                          </button>
                        </>
                      )}

                      {reqItem.status === 'Menunggu' && !isAdmin && (
                        <span className="text-xs text-slate-400 italic">
                          Menunggu persetujuan Admin / Host Ruang Aset
                        </span>
                      )}

                      {reqItem.status === 'Disetujui' && remaining > 0 && (
                        <button
                          onClick={() => navigate(`/scan?request_id=${reqItem.id}`)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition shadow-xs"
                        >
                          <ScanBarcode className="w-4 h-4" />
                          Scan Serahkan Barang ({remaining} {reqItem.asset_unit} tersisa)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add Lab Modal */}
      {showLabModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setShowLabModal(false)}
        >
          <form
            onSubmit={handleCreateLab}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm">Daftarkan Laboratorium Baru</h3>
              <button type="button" onClick={() => setShowLabModal(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Lab *</label>
                <input
                  type="text"
                  required
                  value={labForm.code}
                  onChange={(e) => setLabForm({ ...labForm, code: e.target.value })}
                  placeholder="Contoh: LAB-RBT"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Laboratorium *</label>
                <input
                  type="text"
                  required
                  value={labForm.name}
                  onChange={(e) => setLabForm({ ...labForm, name: e.target.value })}
                  placeholder="Contoh: Lab Robotika & Otomasi"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Penanggung Jawab (PIC) *</label>
                <input
                  type="text"
                  required
                  value={labForm.pic}
                  onChange={(e) => setLabForm({ ...labForm, pic: e.target.value })}
                  placeholder="Contoh: Ir. Ahmad Fauzi"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi Gedung / Ruang</label>
                <input
                  type="text"
                  value={labForm.location}
                  onChange={(e) => setLabForm({ ...labForm, location: e.target.value })}
                  placeholder="Contoh: Gedung D Lt. 1"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLabModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700"
              >
                Simpan Lab
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
