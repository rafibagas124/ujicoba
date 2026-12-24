import { useState } from 'react';
import { HashRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  Database,
  Users,
  FlaskConical,
  ScanBarcode,
  History,
  LogOut,
  Wifi,
  WifiOff,
  Wrench,
  RefreshCw,
  Menu,
  X,
  ExternalLink,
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
import RuangAset from './pages/RuangAset';
import KelolaUserBiasa from './pages/KelolaUserBiasa';
import PermintaanLab from './pages/PermintaanLab';
import ScanBarang from './pages/ScanBarang';
import RiwayatTransaksi from './pages/RiwayatTransaksi';

const ADMIN_NAV = [
  {
    to: '/ruang-aset',
    label: 'Ruang Aset',
    subtitle: 'Input & kelola stok barang',
    icon: Database,
    badge: 'Live',
  },
  {
    to: '/kelola-user',
    label: 'Kelola User Biasa',
    subtitle: 'Tambah NIP & rotasi pegawai',
    icon: Users,
    badge: 'Pegawai',
  },
  {
    to: '/permintaan-lab',
    label: 'Permintaan Lab',
    subtitle: 'Setujui / tolak & tambah lab',
    icon: FlaskConical,
    badge: null,
  },
  {
    to: '/scan',
    label: 'Scan Barcode / QR',
    subtitle: 'Kamera + Flash / Scanner USB',
    icon: ScanBarcode,
    badge: null,
  },
  {
    to: '/riwayat',
    label: 'Riwayat & Log',
    subtitle: 'Audit real-time & Ekspor CSV',
    icon: History,
    badge: null,
  },
];

function AdminShell() {
  const { user, loading, logout } = useAuth();
  const { t, locale } = useI18n();
  const sync = useSync();
  const pwa = usePWAInstall();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const adminNav = [
    { to: '/ruang-aset', label: t('navAssetRoom'), subtitle: t('navAssetRoomSub'), icon: Database, badge: 'Live' },
    { to: '/kelola-user', label: t('navManageUsers'), subtitle: t('navManageUsersSub'), icon: Users, badge: t('roleUser') },
    { to: '/permintaan-lab', label: t('navLabRequests'), subtitle: t('navLabRequestsSub'), icon: FlaskConical, badge: null },
    { to: '/scan', label: t('navScan'), subtitle: t('navScanSub'), icon: ScanBarcode, badge: null },
    { to: '/riwayat', label: t('navHistory'), subtitle: t('navHistorySub'), icon: History, badge: null },
  ];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Memuat Portal Admin...
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 flex items-center justify-center p-4">
        <PortalLoginCard portal="admin" />
      </div>
    );
  }

  const currentNav = adminNav.find((i) => i.to === location.pathname) || adminNav[0];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Admin Sidebar (Slate Navy + Teal Theme) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 bg-slate-950 text-slate-100 fixed inset-y-0 left-0 z-30 border-r border-teal-500/20">
        <div className="px-6 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-teal-400 text-slate-950 flex items-center justify-center shadow-lg shadow-teal-500/25">
              <ShieldCheck className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <h1 className="font-extrabold text-base text-white tracking-tight">{t('panelAdminTitle')}</h1>
              <p className="text-[11px] text-teal-300 font-semibold">{t('adminBadge')}</p>
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-teal-500/10 border border-teal-400/25 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-teal-200 truncate">{user.name}</p>
              <p className="font-mono text-[10px] text-teal-300/80 truncate">
                ADMIN • NIP {user.nip}
              </p>
            </div>
            <button
              onClick={async () => {
                await logout();
                window.location.href = '/';
              }}
              className="p-2 rounded-lg bg-slate-900 text-rose-300 hover:bg-rose-500/20 transition"
              title="Logout Admin"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {adminNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `group flex items-center gap-3 px-3 py-3 rounded-xl transition-all ${
                    isActive
                      ? 'bg-teal-500/15 text-white ring-1 ring-inset ring-teal-400/35'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-teal-400 text-slate-950' : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">{item.label}</span>
                        {item.badge && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">{item.subtitle}</p>
                    </div>
                  </>
                )}
              </NavLink>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-800 space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              {t('otherPortals')}
            </p>
            <a
              href="/"
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-900 hover:text-sky-300 transition"
            >
              <span>{t('openUserPortal')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href="/owner"
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-900 hover:text-amber-300 transition"
            >
              <span>{t('openOwnerPortal')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <LanguageSelector variant="dark" />
          <div className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2.5 flex items-center gap-2.5">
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
                {sync.connectionState === 'reconnecting' ? t('reconnecting') : t('autoSync')}
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                {t('syncedAt')}: {sync.lastSyncedAt.toLocaleTimeString(locale)}
              </p>
            </div>
          </div>
          <SidebarInstallCard pwa={pwa} />
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 bg-slate-950 text-white border-b border-teal-500/20 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-teal-400 text-slate-950 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4 stroke-[2.4]" />
          </div>
          <div>
            <span className="font-bold text-sm block leading-none">Panel Admin</span>
            <span className="text-[11px] text-teal-300">{currentNav.label}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <MobileInstallButton pwa={pwa} />
          <button onClick={() => setMobileOpen(!mobileOpen)} className="p-2 text-slate-300">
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
            className="w-72 bg-slate-950 text-white h-full p-4 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <span className="font-bold text-teal-300 block">Panel Admin</span>
                  <span className="text-[11px] text-slate-400">{user.name}</span>
                </div>
                <button onClick={() => setMobileOpen(false)}><X className="w-5 h-5" /></button>
              </div>
              {adminNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-3 rounded-xl ${
                        isActive ? 'bg-teal-500/20 text-white' : 'text-slate-300'
                      }`
                    }
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-sm font-semibold">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
            <div className="space-y-2 pt-3 border-t border-slate-800">
              <button
                onClick={async () => {
                  await logout();
                  window.location.href = '/';
                }}
                className="w-full py-2.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-bold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Logout Admin
              </button>
              <SidebarInstallCard pwa={pwa} />
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-72 pt-14 lg:pt-0 min-w-0">
        {sync.connectionState === 'reconnecting' && (
          <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-bold flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            Menyambung ulang & memperbarui data otomatis...
          </div>
        )}
        {sync.maintenance && (
          <div className="bg-rose-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2">
            <Wrench className="w-4 h-4" />
            Mode Maintenance AKTIF — User biasa sedang menunggu pemeliharaan selesai.
          </div>
        )}
        {sync.syncNotice && (
          <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-bold text-center">
            {sync.syncNotice.text}
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <Routes>
            <Route path="/ruang-aset" element={<RuangAset />} />
            <Route path="/kelola-user" element={<KelolaUserBiasa />} />
            <Route path="/permintaan-lab" element={<PermintaanLab />} />
            <Route path="/scan" element={<ScanBarang />} />
            <Route path="/riwayat" element={<RiwayatTransaksi />} />
            <Route path="*" element={<Navigate to="/ruang-aset" replace />} />
          </Routes>
        </div>
      </main>

      <InstallGuideModal pwa={pwa} />
    </div>
  );
}

export default function AdminApp() {
  return (
    <I18nProvider>
      <SyncProvider>
        <AuthProvider portal="admin">
          <HashRouter>
            <AdminShell />
          </HashRouter>
        </AuthProvider>
      </SyncProvider>
    </I18nProvider>
  );
}
