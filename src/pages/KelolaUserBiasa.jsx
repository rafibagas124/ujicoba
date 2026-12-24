import { useEffect, useState, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Trash2,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api, formatDateTime } from '../api';
import { useSync } from '../context/SyncContext';

export default function KelolaUserBiasa() {
  const { dataVersion } = useSync();
  const [users, setUsers] = useState([]);
  const [labs, setLabs] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [form, setForm] = useState({ nip: '', name: '', password: '', department: '' });
  const [showUserPass, setShowUserPass] = useState(false);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersData, labsData] = await Promise.all([
        api.getRegularUsers(),
        api.getLabs(),
      ]);
      setUsers(usersData);
      setLabs(labsData);
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, dataVersion]);

  const handleAddUser = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await api.createRegularUser(form);
      setForm({ nip: '', name: '', password: '', department: '' });
      showToast(
        'success',
        `User Biasa "${created.name}" (NIP ${created.nip}) berhasil ditambahkan! Pegawai sudah bisa login di Portal User.`
      );
      loadData();
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (u) => {
    if (
      !window.confirm(
        `Hapus User Biasa "${u.name}" (NIP ${u.nip}) karena rotasi pegawai? Sesi aktif pegawai ini akan langsung dicabut.`
      )
    ) {
      return;
    }
    try {
      await api.deleteRegularUser(u.id);
      showToast('success', `User "${u.name}" telah dihapus dan aksesnya langsung dinonaktifkan.`);
      loadData();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.nip.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800 mb-2">
          Khusus Admin • Manajemen Pegawai & Rotasi
        </span>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Kelola User Biasa (NIP & Nama Manual)
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Tambahkan pegawai/laboran secara manual agar dapat melakukan scan barang & pengajuan permintaan lab, atau hapus akun saat terjadi rotasi pegawai.
        </p>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium border ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button onClick={() => setToast(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Tambah User Manual */}
        <form
          onSubmit={handleAddUser}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
        >
          <div className="px-5 py-4 bg-teal-50 border-b border-teal-100 flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Tambah User Biasa Baru</h3>
              <p className="text-xs text-slate-600">Input NIP manual & Nama lengkap pegawai</p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                NIP Manual <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.nip}
                onChange={(e) => setForm({ ...form, nip: e.target.value })}
                placeholder="Contoh: 300102"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Nama Manual <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: Sari Wulandari"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Password User <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showUserPass ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimal 4 karakter"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
                <button
                  type="button"
                  onClick={() => setShowUserPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700"
                  title={showUserPass ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showUserPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Lab / Unit Tugas <span className="text-slate-400 font-normal">(Opsional)</span>
              </label>
              <input
                type="text"
                list="lab-suggestions"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="Pilih atau ketik nama lab..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
              <datalist id="lab-suggestions">
                {labs.map((l) => (
                  <option key={l.id} value={l.name} />
                ))}
              </datalist>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold transition shadow-xs"
            >
              {saving ? 'Menyimpan...' : '+ Daftarkan User Biasa'}
            </button>
          </div>
        </form>

        {/* Daftar User Biasa + Hapus Rotasi Pegawai */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari NIP, nama pegawai, atau lab..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-sky-50 text-sky-800">
                <Users className="w-3.5 h-3.5" />
                {users.length} User Aktif
              </span>
              <button
                onClick={loadData}
                className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
                title="Segarkan"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                Belum ada User Biasa yang cocok.
              </div>
            ) : (
              filtered.map((u) => (
                <div
                  key={u.id}
                  className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 text-sm truncate">{u.name}</p>
                    <p className="font-mono text-xs text-slate-600 mt-0.5">NIP: {u.nip}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {u.department || 'Umum / Lab'} • Ditambahkan {formatDateTime(u.created_at)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteUser(u)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold transition shrink-0"
                    title="Hapus user (rotasi pegawai)"
                  >
                    <Trash2 className="w-4 h-4" />
                    Hapus (Rotasi)
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
