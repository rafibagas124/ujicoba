import { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Download,
  ArrowDownLeft,
  ArrowUpRight,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react';
import { api, formatDateTime } from '../api';
import { useSync } from '../context/SyncContext';

const TYPE_META = {
  MASUK: {
    label: 'Barang Masuk',
    badge: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
    icon: ArrowDownLeft,
  },
  KELUAR_SCAN: {
    label: 'Keluar (Scan)',
    badge: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
    icon: ArrowUpRight,
  },
  PENYESUAIAN: {
    label: 'Penyesuaian',
    badge: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-600/20',
    icon: SlidersHorizontal,
  },
};

export default function RiwayatTransaksi() {
  const { dataVersion } = useSync();
  const [logs, setLogs] = useState([]);
  const [typeFilter, setTypeFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getLogs({ type: typeFilter, q: search });
      setLogs(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, search]);

  useEffect(() => {
    const t = setTimeout(fetchLogs, 150);
    return () => clearTimeout(t);
  }, [fetchLogs, dataVersion]);

  const handleExportCSV = () => {
    if (logs.length === 0) return;
    const headers = [
      'Waktu',
      'Kode Barang',
      'Nama Barang',
      'Jenis',
      'Perubahan',
      'Stok Sebelum',
      'Stok Sesudah',
      'Metode',
      'Lab',
      'Kode Permintaan',
      'Petugas',
      'Catatan',
    ];
    const rows = logs.map((l) => [
      l.created_at,
      l.asset_code,
      `"${(l.asset_name || '').replace(/"/g, '""')}"`,
      l.type,
      l.quantity_change,
      l.stock_before,
      l.stock_after,
      l.scan_method || '',
      `"${(l.lab_name || '').replace(/"/g, '""')}"`,
      l.request_code || '',
      `"${(l.actor || '').replace(/"/g, '""')}"`,
      `"${(l.note || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `riwayat-ruang-aset-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-200 text-slate-800 mb-2">
            Tampilan 5 • Audit & Riwayat Mutasi Stok
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Riwayat & Log Transaksi Aset
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Catatan lengkap setiap barang masuk, pengurangan stok via scan Barcode/QR, dan penyerahan permintaan lab.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLogs}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
          <button
            onClick={handleExportCSV}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-40 transition"
          >
            <Download className="w-4 h-4" />
            Ekspor CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode barang, nama barang, petugas, atau catatan..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { key: 'Semua', label: 'Semua' },
            { key: 'KELUAR_SCAN', label: 'Keluar via Scan' },
            { key: 'MASUK', label: 'Barang Masuk' },
            { key: 'PENYESUAIAN', label: 'Penyesuaian' },
          ].map((item) => (
            <button
              key={item.key}
              onClick={() => setTypeFilter(item.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                typeFilter === item.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Waktu</th>
                <th className="py-3.5 px-4">Barang</th>
                <th className="py-3.5 px-4">Aktivitas</th>
                <th className="py-3.5 px-4 text-right">Mutasi</th>
                <th className="py-3.5 px-4 text-center">Stok</th>
                <th className="py-3.5 px-4">Lab / Ref</th>
                <th className="py-3.5 px-4">Petugas & Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Memuat riwayat transaksi...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Tidak ada catatan mutasi stok.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const meta = TYPE_META[log.type] || TYPE_META.PENYESUAIAN;
                  const Icon = meta.icon;
                  const isPositive = log.quantity_change > 0;
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(log.created_at)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-mono text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                          {log.asset_code}
                        </span>
                        <p className="font-semibold text-slate-900 text-sm mt-1">{log.asset_name}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.badge}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {meta.label}
                        </span>
                        {log.scan_method && (
                          <p className="text-[11px] text-slate-400 mt-1">{log.scan_method.replace('_', ' ')}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-extrabold">
                        <span className={isPositive ? 'text-emerald-600' : 'text-rose-600'}>
                          {isPositive ? `+${log.quantity_change}` : log.quantity_change}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-xs text-slate-600 whitespace-nowrap">
                        {log.stock_before} → <strong className="text-slate-900">{log.stock_after}</strong>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {log.lab_name ? (
                          <span className="font-semibold text-violet-700 block">{log.lab_name}</span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                        {log.request_code && (
                          <span className="font-mono text-[11px] text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded inline-block mt-0.5">
                            {log.request_code}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-semibold text-slate-800">{log.actor || '-'}</p>
                        <p className="text-slate-500 mt-0.5">{log.note || '-'}</p>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
