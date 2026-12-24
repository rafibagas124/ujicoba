import { useEffect, useState, useCallback } from 'react';
import {
  Crown,
  Activity,
  ShieldCheck,
  Users,
  Database,
  LogOut,
  Plus,
  Trash2,
  Wifi,
  WifiOff,
  Wrench,
  Boxes,
  AlertTriangle,
  ScanBarcode,
  FlaskConical,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  Menu,
  ExternalLink,
  Eye,
  EyeOff,
} from 'lucide-react';
import { I18nProvider, useI18n, LanguageSelector } from './i18n';
import { SyncProvider, useSync } from './context/SyncContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import PortalLoginCard from './components/PortalLoginCard';
import {
  usePWAInstall,
  SidebarInstallCard,
  MobileInstallButton,
  InstallGuideModal,
} from './components/InstallAppButton';
import { api, formatDateTime, getStockBadge } from './api';

function OwnerDashboard() {
  const { user, isOwner, loading, logout } = useAuth();
  const { t, locale } = useI18n();
  const sync = useSync();
  const pwa = usePWAInstall();

  const [activeTab, setActiveTab] = useState('live'); // 'live' | 'admins' | 'users' | 'inventory'
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [regularUsers, setRegularUsers] = useState([]);
  const [assets, setAssets] = useState([]);
  const [requests, setRequests] = useState([]);
  const [logs, setLogs] = useState([]);
  const [toast, setToast] = useState(null);

  const [newAdmin, setNewAdmin] = useState({ nip: '', name: '', password: '', department: 'Ruang Aset' });
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchAllLive = useCallback(async () => {
    if (!isOwner) return;
    try {
      const [dashData, adminsData, usersData, assetsData, reqData, logsData] = await Promise.all([
        api.getDashboard(),
        api.getAdmins(),
        api.getRegularUsers(),
        api.getAssets(),
        api.getRequests(),
        api.getLogs(),
      ]);
      setDashboard(dashData);
      setAdmins(adminsData);
      setRegularUsers(usersData);
      setAssets(assetsData);
      setRequests(reqData);
      setLogs(logsData);
    } catch (err) {
      console.error(err);
    }
  }, [isOwner]);

  useEffect(() => {
    fetchAllLive();
  }, [fetchAllLive, sync.dataVersion]);

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    setSavingAdmin(true);
    try {
      const created = await api.createAdmin(newAdmin);
      setNewAdmin({ nip: '', name: '', password: '', department: 'Ruang Aset' });
      showToast('success', `Admin baru "${created.name}" (NIP ${created.nip}) berhasil ditambahkan!`);
      fetchAllLive();
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleDeleteAdmin = async (adm) => {
    if (
      !window.confirm(
        `Hapus Admin "${adm.name}" (NIP ${adm.nip})? Sesi Admin tersebut akan langsung dicabut.`
      )
    ) {
      return;
    }
    try {
      await api.deleteAdmin(adm.id);
      showToast('success', `Admin "${adm.name}" berhasil dihapus & aksesnya dicabut.`);
      fetchAllLive();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleToggleMaintenance = async () => {
    try {
      const next = !sync.maintenance;
      await sync.toggleMaintenance(
        next,
        'Owner sedang menjalankan maintenance sistem. Seluruh data akan diperbarui otomatis setelah selesai.'
      );
      showToast(
        'success',
        next
          ? 'Mode Maintenance AKTIF.'
          : 'Mode Maintenance selesai — semua perangkat otomatis memperbarui data!'
      );
    } catch (err) {
      showToast('error', err.message);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-950 text-sm text-stone-300">
        Memuat Portal Owner...
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950/80 flex items-center justify-center p-4">
        <PortalLoginCard portal="owner" />
      </div>
    );
  }

  const TABS = [
    { id: 'live', label: t('navLiveMonitoring'), subtitle: t('navLiveMonitoringSub'), icon: Activity },
    { id: 'admins', label: t('navManageAdmins'), subtitle: t('navManageAdminsSub'), icon: ShieldCheck, count: admins.length },
    { id: 'users', label: t('navUserList'), subtitle: t('navUserListSub'), icon: Users, count: regularUsers.length },
    { id: 'inventory', label: t('navInventoryLive'), subtitle: t('navInventoryLiveSub'), icon: Database },
  ];

  return (
    <div className="min-h-screen flex bg-stone-50 text-slate-900">
      {/* Desktop Owner Sidebar (Obsidian + Gold Theme) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 bg-stone-950 text-stone-100 fixed inset-y-0 left-0 z-30 border-r border-amber-500/20">
        <div className="px-6 py-5 border-b border-stone-800">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-400 text-stone-950 flex items-center justify-center shadow-lg shadow-amber-500/25">
              <Crown className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <h1 className="font-extrabold text-base text-white tracking-tight">{t('ownerConsoleTitle')}</h1>
              <p className="text-[11px] text-amber-300/90 font-semibold">{t('ownerBadge')}</p>
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-amber-500/10 border border-amber-400/25 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-200 truncate">{user.name}</p>
              <p className="font-mono text-[10px] text-amber-300/80 truncate">OWNER • NIP {user.nip}</p>
            </div>
            <button
              onClick={async () => {
                await logout();
                window.location.href = '/';
              }}
              className="p-2 rounded-lg bg-stone-900 text-rose-300 hover:bg-rose-500/20 transition"
              title="Logout Owner"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition ${
                  active
                    ? 'bg-amber-400/15 text-white ring-1 ring-inset ring-amber-400/40'
                    : 'text-stone-400 hover:bg-stone-900 hover:text-stone-100'
                }`}
              >
                <div
                  className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? 'bg-amber-400 text-stone-950' : 'bg-stone-900 text-stone-400'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">{t.label}</span>
                    {typeof t.count === 'number' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300">
                        {t.count}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-400 truncate">{t.subtitle}</p>
                </div>
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-stone-800 space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1">
              {t('otherPortals')}
            </p>
            <a
              href="/admin"
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-stone-400 hover:bg-stone-900 hover:text-teal-300 transition"
            >
              <span>{t('openAdminPortal')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href="/"
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-stone-400 hover:bg-stone-900 hover:text-sky-300 transition"
            >
              <span>{t('openUserPortal')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </nav>

        <div className="p-4 border-t border-stone-800 space-y-3">
          <LanguageSelector variant="dark" />
          <div className="rounded-xl bg-stone-900 border border-stone-800 px-3 py-2.5 flex items-center gap-2.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                sync.connectionState === 'reconnecting'
                  ? 'bg-amber-400 animate-ping'
                  : 'bg-emerald-400 animate-pulse'
              }`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                {sync.connectionState === 'reconnecting' ? (
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                {sync.connectionState === 'reconnecting' ? t('reconnecting') : t('liveStream')}
              </p>
              <p className="text-[10px] text-stone-400 truncate">
                {t('syncedAt')}: {sync.lastSyncedAt.toLocaleTimeString(locale)}
              </p>
            </div>
          </div>
          <SidebarInstallCard pwa={pwa} />
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 bg-stone-950 text-white border-b border-amber-500/20 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-amber-400 text-stone-950 flex items-center justify-center">
            <Crown className="w-4 h-4 stroke-[2.4]" />
          </div>
          <div>
            <span className="font-bold text-sm block leading-none">Owner Console</span>
            <span className="text-[11px] text-amber-300">{user.name}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <MobileInstallButton pwa={pwa} />
          <button onClick={() => setMobileOpen(!mobileOpen)} className="p-2 text-stone-300">
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-72 bg-stone-950 text-white h-full p-4 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between pb-3 border-b border-stone-800">
                <span className="font-bold text-amber-300">Menu Owner</span>
                <button onClick={() => setMobileOpen(false)}><X className="w-5 h-5" /></button>
              </div>
              {TABS.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setActiveTab(t.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left ${
                      activeTab === t.id ? 'bg-amber-400/20 text-white' : 'text-stone-300'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-sm font-semibold">{t.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="space-y-2 pt-3 border-t border-stone-800">
              <button
                onClick={async () => {
                  await logout();
                  window.location.href = '/';
                }}
                className="w-full py-2.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-bold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Logout Owner
              </button>
              <SidebarInstallCard pwa={pwa} />
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-72 pt-14 lg:pt-0 min-w-0">
        {sync.maintenance && (
          <div className="bg-rose-600 text-white px-4 py-2 text-xs font-bold text-center">
            Mode Maintenance Sedang AKTIF — Seluruh tampilan User Biasa sedang ditahan sementara.
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
          {/* Top Bar */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 mb-2">
                <Crown className="w-3.5 h-3.5" />
                Portal Khusus Owner
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {TABS.find((t) => t.id === activeTab)?.label}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Kendali penuh atas akun Admin & pemantauan seluruh aktivitas Ruang Aset secara live real-time.
              </p>
            </div>
            <button
              onClick={handleToggleMaintenance}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border transition ${
                sync.maintenance
                  ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Wrench className="w-4 h-4" />
              {sync.maintenance ? t('finishMaintenance') : t('maintenanceMode')}
            </button>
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

          {/* TAB 1: LIVE MONITORING */}
          {activeTab === 'live' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase">Total Stok</span>
                    <Boxes className="w-5 h-5 text-amber-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-slate-900 mt-2">
                    {dashboard?.assets?.total_units ?? 0}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    dari {dashboard?.assets?.total_assets ?? 0} jenis barang
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase">Admin / User</span>
                    <ShieldCheck className="w-5 h-5 text-teal-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-teal-700 mt-2">
                    {dashboard?.accounts?.admins ?? 0}{' '}
                    <span className="text-base text-slate-400 font-semibold">
                      / {dashboard?.accounts?.users ?? 0}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Admin aktif / User biasa</p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase">Scan Hari Ini</span>
                    <ScanBarcode className="w-5 h-5 text-rose-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-rose-600 mt-2">
                    {dashboard?.scans_today?.count ?? 0}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {dashboard?.scans_today?.units_out ?? 0} unit keluar via scan
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase">Permintaan Lab</span>
                    <FlaskConical className="w-5 h-5 text-violet-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-violet-700 mt-2">
                    {dashboard?.requests?.pending_requests ?? 0}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    menunggu • {dashboard?.requests?.approved_requests ?? 0} disetujui
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Live Activity Stream */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">Aktivitas Data Live</h3>
                      <p className="text-xs text-slate-500">Update instan setiap ada barang masuk/scan keluar</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      LIVE
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                    {logs.slice(0, 15).map((log) => (
                      <div key={log.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {log.asset_code}
                            </span>
                            <span className="text-sm font-bold text-slate-900 truncate">
                              {log.asset_name}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            {log.actor} • {log.note}
                            {log.lab_name ? ` (${log.lab_name})` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono text-sm font-extrabold ${
                              log.quantity_change > 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {log.quantity_change > 0 ? `+${log.quantity_change}` : log.quantity_change}
                          </span>
                          <p className="text-[11px] text-slate-400 font-mono">
                            {log.stock_before} <ArrowRight className="w-3 h-3 inline" /> {log.stock_after}
                          </p>
                          <p className="text-[10px] text-slate-400">{formatDateTime(log.created_at)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Stock Alert & Pending Requests */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-3">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      Stok Menipis / Habis
                    </h3>
                    <div className="space-y-2">
                      {assets.filter((a) => a.stock <= a.min_stock).length === 0 ? (
                        <p className="text-xs text-slate-400">Semua stok barang dalam kondisi aman.</p>
                      ) : (
                        assets
                          .filter((a) => a.stock <= a.min_stock)
                          .map((a) => (
                            <div
                              key={a.id}
                              className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70"
                            >
                              <div>
                                <p className="text-xs font-bold text-slate-900">{a.name}</p>
                                <p className="font-mono text-[10px] text-slate-500">{a.code} • {a.location}</p>
                              </div>
                              <span className="text-xs font-extrabold text-rose-700">
                                {a.stock} / min {a.min_stock} {a.unit}
                              </span>
                            </div>
                          ))
                      )}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-3">
                      <FlaskConical className="w-4 h-4 text-violet-600" />
                      Permintaan Lab Terbaru
                    </h3>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {requests.slice(0, 6).map((r) => (
                        <div
                          key={r.id}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{r.asset_name}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {r.lab_name} • {r.requester_name} ({r.quantity} {r.asset_unit})
                            </p>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shrink-0">
                            {r.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: KELOLA ADMIN (TAMBAH & KURANGI ADMIN) */}
          {activeTab === 'admins' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddAdmin}
                className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
              >
                <div className="px-5 py-4 bg-amber-50 border-b border-amber-100 flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center">
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Tambah Admin Baru</h3>
                    <p className="text-xs text-slate-600">Input NIP & Nama Admin untuk akses Portal Admin</p>
                  </div>
                </div>
                <div className="p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      NIP Admin <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newAdmin.nip}
                      onChange={(e) => setNewAdmin({ ...newAdmin, nip: e.target.value })}
                      placeholder="Contoh: 200102"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Nama Lengkap Admin <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newAdmin.name}
                      onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })}
                      placeholder="Contoh: Hendra Kusuma"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Password Admin <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={newAdmin.password}
                        onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })}
                        placeholder="Minimal 4 karakter"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700"
                        title={showAdminPass ? 'Sembunyikan password' : 'Lihat password'}
                      >
                        {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Unit / Bagian</label>
                    <input
                      type="text"
                      value={newAdmin.department}
                      onChange={(e) => setNewAdmin({ ...newAdmin, department: e.target.value })}
                      placeholder="Contoh: Ruang Aset Utama"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingAdmin}
                    className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-sm font-extrabold transition shadow-xs"
                  >
                    {savingAdmin ? 'Menambahkan...' : '+ Tambahkan Admin Baru'}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Daftar Admin Terdaftar</h3>
                    <p className="text-xs text-slate-500">
                      Menghapus Admin akan langsung mencabut akses login di Portal Admin
                    </p>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
                    {admins.length} Admin
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {admins.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-400">
                      Belum ada Admin terdaftar. Tambahkan Admin di form sebelah kiri.
                    </div>
                  ) : (
                    admins.map((adm) => (
                      <div key={adm.id} className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70">
                        <div>
                          <p className="font-bold text-slate-900 text-sm">{adm.name}</p>
                          <p className="font-mono text-xs text-slate-600 mt-0.5">NIP: {adm.nip}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {adm.department || 'Ruang Aset'} • Ditambahkan {formatDateTime(adm.created_at)}
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteAdmin(adm)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold transition"
                        >
                          <Trash2 className="w-4 h-4" />
                          Kurangi / Hapus
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PANTAU USER BIASA */}
          {activeTab === 'users' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Daftar User Biasa (Dikelola Admin)</h3>
                  <p className="text-xs text-slate-500">
                    Pemantauan real-time daftar pegawai yang memiliki akses scan & permintaan barang.
                  </p>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-sky-100 text-sky-800">
                  {regularUsers.length} User Aktif
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                      <th className="py-3 px-4">NIP</th>
                      <th className="py-3 px-4">Nama Pegawai</th>
                      <th className="py-3 px-4">Lab / Unit</th>
                      <th className="py-3 px-4">Terdaftar Sejak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {regularUsers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-10 text-center text-slate-400">
                          Belum ada User Biasa terdaftar.
                        </td>
                      </tr>
                    ) : (
                      regularUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-4 font-mono text-xs font-bold text-slate-700">{u.nip}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900">{u.name}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{u.department || '-'}</td>
                          <td className="py-3 px-4 text-xs text-slate-400">{formatDateTime(u.created_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: LIVE INVENTORY */}
          {activeTab === 'inventory' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="font-bold text-slate-900 text-sm">Live Data Stok Barang Ruang Aset</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                      <th className="py-3 px-4">Kode</th>
                      <th className="py-3 px-4">Nama Barang</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Lokasi</th>
                      <th className="py-3 px-4 text-right">Stok</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {assets.map((a) => {
                      const badge = getStockBadge(a);
                      return (
                        <tr key={a.id}>
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">{a.code}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900">{a.name}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{a.category}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{a.location}</td>
                          <td className="py-3 px-4 text-right font-extrabold text-slate-900">
                            {a.stock} <span className="text-xs font-normal text-slate-400">{a.unit}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${badge.className}`}>
                              {badge.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

      <InstallGuideModal pwa={pwa} />
    </div>
  );
}

export default function OwnerApp() {
  return (
    <I18nProvider>
      <SyncProvider>
        <AuthProvider portal="owner">
          <OwnerDashboard />
        </AuthProvider>
      </SyncProvider>
    </I18nProvider>
  );
}
