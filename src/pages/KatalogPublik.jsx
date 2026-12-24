import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Package,
  AlertTriangle,
  XCircle,
  Boxes,
  QrCode,
  MapPin,
  FlaskConical,
  LayoutGrid,
  List,
  RefreshCw,
} from 'lucide-react';
import { api, ASSET_CATEGORIES, getStockBadge } from '../api';
import { useSync } from '../context/SyncContext';
import { useI18n } from '../i18n';
import BarcodeModal from '../components/BarcodeModal';

export default function KatalogPublik() {
  const navigate = useNavigate();
  const { dataVersion } = useSync();
  const { t } = useI18n();
  const [assets, setAssets] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [viewMode, setViewMode] = useState('grid');
  const [selectedBarcode, setSelectedBarcode] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [assetsData, dashData] = await Promise.all([
        api.getAssets({ q: search, category, status: statusFilter }),
        api.getDashboard(),
      ]);
      setAssets(assetsData);
      setDashboard(dashData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [search, category, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchData, 150);
    return () => clearTimeout(timer);
  }, [fetchData, dataVersion]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 mb-2">
            {t('catalogBadge')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {t('catalogTitle')}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {t('catalogSubtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {t('refresh')}
          </button>
          <button
            onClick={() => navigate('/permintaan-lab')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition shadow-xs"
          >
            <FlaskConical className="w-4 h-4" />
            {t('btnCreateLabRequest')}
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{t('kpiAssetTypes')}</p>
            <div className="h-9 w-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">
            {dashboard?.assets?.total_assets ?? '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1">{t('kpiAssetTypesSub')}</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{t('kpiTotalStock')}</p>
            <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <Boxes className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-teal-700 mt-2">
            {dashboard?.assets?.total_units ?? '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1">{t('kpiTotalStockSub')}</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{t('kpiLowStock')}</p>
            <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-2">
            {dashboard?.assets?.low_stock ?? '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1">{t('kpiLowStockSub')}</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{t('kpiOutOfStock')}</p>
            <div className="h-9 w-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <XCircle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 mt-2">
            {dashboard?.assets?.out_of_stock ?? '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1">{t('kpiOutOfStockSub')}</p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchAssetPlaceholder')}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              <option value="semua">{t('allStatus')}</option>
              <option value="tersedia">{t('statusAvailable')}</option>
              <option value="menipis">{t('statusLow')}</option>
              <option value="habis">{t('statusEmpty')}</option>
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition ${
                  viewMode === 'grid' ? 'bg-white shadow-2xs text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Tampilan Kartu"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg transition ${
                  viewMode === 'table' ? 'bg-white shadow-2xs text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Tampilan Tabel"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['Semua', ...ASSET_CATEGORIES].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                category === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {loading && assets.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center text-slate-400 text-sm">
          Memuat database Ruang Aset...
        </div>
      ) : assets.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center space-y-2">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-700">Tidak ada barang yang cocok</p>
          <p className="text-xs text-slate-500">Coba ubah kata kunci pencarian atau filter kategori.</p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {assets.map((asset) => {
            const badge = getStockBadge(asset);
            return (
              <div
                key={asset.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between hover:border-teal-300 hover:shadow-md transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                      {asset.code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${badge.className}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                      {badge.label}
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-base mt-3 leading-snug">
                    {asset.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 min-h-[2rem]">
                    {asset.description || 'Tidak ada deskripsi tambahan.'}
                  </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">{t('categoryLabel')}</span>
                      <span className="font-semibold text-slate-700">{asset.category}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{t('locationLabel')}</span>
                      <span className="font-semibold text-slate-700 inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-teal-600" />
                        {asset.location}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] text-slate-400 block">{t('availableStockLabel')}</span>
                    <span className="text-xl font-extrabold text-slate-900">
                      {asset.stock}{' '}
                      <span className="text-xs font-semibold text-slate-500">{asset.unit}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setSelectedBarcode(asset)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                      title="QR & Barcode"
                    >
                      <QrCode className="w-4 h-4 text-slate-600" />
                      QR
                    </button>
                    <button
                      onClick={() => navigate(`/permintaan-lab?asset_id=${asset.id}`)}
                      disabled={asset.stock === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      {t('btnRequestItem')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Kode</th>
                  <th className="py-3.5 px-4">Nama Barang</th>
                  <th className="py-3.5 px-4">Kategori</th>
                  <th className="py-3.5 px-4">Lokasi</th>
                  <th className="py-3.5 px-4 text-right">Stok</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {assets.map((asset) => {
                  const badge = getStockBadge(asset);
                  return (
                    <tr key={asset.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-700">
                        {asset.code}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{asset.name}</p>
                        {asset.description && (
                          <p className="text-xs text-slate-400 truncate max-w-xs">{asset.description}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 text-xs font-medium">{asset.category}</td>
                      <td className="py-3.5 px-4 text-slate-600 text-xs">{asset.location}</td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                        {asset.stock} <span className="text-xs font-normal text-slate-500">{asset.unit}</span>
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
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setSelectedBarcode(asset)}
                            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title="Lihat QR & Barcode"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => navigate(`/permintaan-lab?asset_id=${asset.id}`)}
                            disabled={asset.stock === 0}
                            className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-40"
                          >
                            Minta
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <BarcodeModal asset={selectedBarcode} onClose={() => setSelectedBarcode(null)} />
    </div>
  );
}
