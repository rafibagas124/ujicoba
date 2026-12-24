import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Globe,
  Database,
  FlaskConical,
  ScanBarcode,
  History,
  Boxes,
  Menu,
  X,
  Wifi,
  WifiOff,
  Wrench,
  RefreshCw,
  ShieldCheck,
  LogOut,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';
import {
  usePWAInstall,
  SidebarInstallCard,
  MobileInstallButton,
  InstallGuideModal,
} from './InstallAppButton';

const ALL_NAV_ITEMS = [
  {
    to: '/',
    label: 'Katalog Publik',
    subtitle: 'Dilihat semua orang',
    icon: Globe,
    badge: 'Publik',
    badgeClass: 'bg-sky-500/15 text-sky-300',
    adminOnly: false,
  },
  {
    to: '/permintaan-lab',
    label: 'Permintaan Lab',
    subtitle: 'Pengajuan barang tiap lab',
    icon: FlaskConical,
    badge: 'Lab',
    badgeClass: 'bg-violet-500/15 text-violet-300',
    adminOnly: false,
  },
  {
    to: '/scan',
    label: 'Scan Barcode / QR',
    subtitle: 'Kurangi stok via scan',
    icon: ScanBarcode,
    badge: 'Live',
    badgeClass: 'bg-amber-500/15 text-amber-300',
    adminOnly: false,
  },
  {
    to: '/ruang-aset',
    label: 'Ruang Aset',
    subtitle: 'Input & kelola database',
    icon: Database,
    badge: 'Admin',
    badgeClass: 'bg-teal-500/15 text-teal-300',
    adminOnly: true,
  },
  {
    to: '/riwayat',
    label: 'Riwayat & Log',
    subtitle: 'Audit masuk & keluar',
    icon: History,
    badge: 'Admin',
    badgeClass: 'bg-teal-500/15 text-teal-300',
    adminOnly: true,
  },
];

export default function Layout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const pwa = usePWAInstall();
  const sync = useSync();
  const { admin, isAdmin, logout } = useAuth();

  const visibleNav = ALL_NAV_ITEMS.filter((item) => (isAdmin ? true : !item.adminOnly));
  const currentNav =
    ALL_NAV_ITEMS.find((item) => item.to === location.pathname) ||
    (location.pathname === '/login-admin'
      ? { label: 'Login Admin / Host' }
      : ALL_NAV_ITEMS[0]);

  const isMaintenanceBypassRoute =
    isAdmin || location.pathname === '/login-admin';

  const statusMeta =
    sync.connectionState === 'maintenance'
      ? {
          label: 'Mode Maintenance',
          dot: 'bg-rose-500 animate-pulse',
          text: 'text-rose-300',
          bg: 'bg-rose-500/10 border-rose-500/25',
          Icon: Wrench,
        }
      : sync.connectionState === 'reconnecting'
      ? {
          label: 'Menyambung Ulang...',
          dot: 'bg-amber-400 animate-ping',
          text: 'text-amber-300',
          bg: 'bg-amber-500/10 border-amber-500/25',
          Icon: WifiOff,
        }
      : {
          label: 'Auto-Sync Real-Time',
          dot: 'bg-emerald-400',
          text: 'text-emerald-300',
          bg: 'bg-slate-800/80 border-slate-700/70',
          Icon: Wifi,
        };
  const StatusIcon = statusMeta.Icon;

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:w-72 fixed inset-y-0 left-0 z-30 border-r ${
          isAdmin
            ? 'bg-slate-950 text-slate-100 border-teal-900/50'
            : 'bg-slate-900 text-slate-100 border-slate-800'
        }`}
      >
        {/* Brand + Role Mode Indicator */}
        <div className="px-6 py-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center shadow-lg ${
                isAdmin
                  ? 'bg-teal-400 text-slate-950 shadow-teal-500/25'
                  : 'bg-sky-500 text-slate-950 shadow-sky-500/20'
              }`}
            >
              {isAdmin ? (
                <ShieldCheck className="w-6 h-6 stroke-[2.2]" />
              ) : (
                <Boxes className="w-6 h-6 stroke-[2.2]" />
              )}
            </div>
            <div>
              <h1 className="font-extrabold text-base tracking-tight text-white">RuangAset</h1>
              <p className="text-[11px] font-semibold text-slate-400">
                {isAdmin ? 'Panel Admin / Host (Akses Penuh)' : 'Tampilan User & Lab'}
              </p>
            </div>
          </div>

          {/* Role Profile / Switch Box */}
          {isAdmin ? (
            <div className="mt-4 rounded-xl bg-teal-500/10 border border-teal-500/30 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-teal-200 truncate">{admin.name}</p>
                <p className="font-mono text-[10px] text-teal-300/80 truncate">
                  {admin.role} • NIP {admin.nip}
                </p>
              </div>
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg bg-slate-900/70 text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 transition shrink-0"
                title="Keluar ke Mode User Biasa"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="mt-4 rounded-xl bg-slate-800/70 border border-slate-700/60 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-7 w-7 rounded-lg bg-sky-500/15 text-sky-300 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-200 leading-none">User Biasa</p>
                  <p className="text-[10px] text-slate-400 mt-1 truncate">Katalog, Minta & Scan</p>
                </div>
              </div>
              <button
                onClick={() => navigate('/login-admin')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-[11px] font-extrabold transition shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </button>
            </div>
          )}
        </div>

        <div className="px-4 pt-4 pb-2">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {isAdmin ? 'Semua Menu (Admin / Host)' : 'Menu User Biasa'}
          </p>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `group flex items-center gap-3 px-3 py-3 rounded-xl transition-all ${
                    isActive
                      ? 'bg-teal-500/15 text-white ring-1 ring-inset ring-teal-400/30'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 transition ${
                        isActive
                          ? 'bg-teal-500 text-slate-950'
                          : 'bg-slate-800 text-slate-400 group-hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${item.badgeClass}`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{item.subtitle}</p>
                    </div>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className={`rounded-xl border px-3 py-2.5 flex items-center gap-2.5 ${statusMeta.bg}`}>
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dot}`} />
            <div className="min-w-0 flex-1">
              <p className={`text-[11px] font-bold flex items-center gap-1.5 ${statusMeta.text}`}>
                <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                {statusMeta.label}
              </p>
              <p className="text-[10px] text-slate-400 truncate mt-0.5">
                Sinkron: {sync.lastSyncedAt.toLocaleTimeString('id-ID')}
              </p>
            </div>
          </div>
          <SidebarInstallCard pwa={pwa} />
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 bg-slate-900 text-white border-b border-slate-800 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
              isAdmin ? 'bg-teal-400 text-slate-950' : 'bg-sky-500 text-slate-950'
            }`}
          >
            {isAdmin ? (
              <ShieldCheck className="w-4 h-4 stroke-[2.4]" />
            ) : (
              <Boxes className="w-4 h-4 stroke-[2.4]" />
            )}
          </div>
          <div className="min-w-0">
            <span className="font-bold text-sm block leading-none truncate">
              RuangAset {isAdmin ? '(Admin)' : ''}
            </span>
            <span className="text-[11px] text-slate-400 truncate block">{currentNav.label}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {!isAdmin && (
            <button
              onClick={() => navigate('/login-admin')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-teal-300 border border-slate-700 text-xs font-bold"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </button>
          )}
          <MobileInstallButton pwa={pwa} />
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-72 bg-slate-900 text-white h-full p-4 flex flex-col justify-between shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <span className="font-bold text-base block">
                    {isAdmin ? 'Mode Admin / Host' : 'Mode User Biasa'}
                  </span>
                  {isAdmin && (
                    <span className="text-[11px] text-teal-300">
                      {admin.name} ({admin.nip})
                    </span>
                  )}
                </div>
                <button onClick={() => setMobileOpen(false)} className="p-1.5 text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-3 rounded-xl ${
                        isActive ? 'bg-teal-500/20 text-white' : 'text-slate-300 hover:bg-slate-800'
                      }`
                    }
                  >
                    <Icon className="w-5 h-5" />
                    <div>
                      <p className="text-sm font-semibold">{item.label}</p>
                      <p className="text-[11px] text-slate-400">{item.subtitle}</p>
                    </div>
                  </NavLink>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-2.5">
              {isAdmin ? (
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/30 text-xs font-bold"
                >
                  <LogOut className="w-4 h-4" />
                  Keluar ke Mode User Biasa
                </button>
              ) : (
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/login-admin');
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-teal-500/15 text-teal-300 border border-teal-500/30 text-xs font-bold"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Login Admin / Host (NIP)
                </button>
              )}
              <SidebarInstallCard pwa={pwa} />
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-72 pt-14 lg:pt-0 min-w-0">
        {sync.connectionState === 'reconnecting' && (
          <div className="bg-amber-500 text-slate-950 px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            <span>
              Server sedang restart atau maintenance — mencoba menyambung & memperbarui data otomatis...
            </span>
          </div>
        )}

        {sync.maintenance && isAdmin && (
          <div className="bg-rose-600 text-white px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2">
            <Wrench className="w-4 h-4 shrink-0" />
            <span>
              Mode Maintenance AKTIF — User biasa sedang melihat layar pemeliharaan. Matikan di Ruang Aset jika selesai.
            </span>
          </div>
        )}

        {sync.syncNotice && (
          <div
            className={`px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2 ${
              sync.syncNotice.tone === 'info'
                ? 'bg-sky-600 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${sync.updatingApp ? 'animate-spin' : ''}`} />
            <span>{sync.syncNotice.text}</span>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {sync.maintenance && !isMaintenanceBypassRoute ? (
            <div className="min-h-[65vh] flex items-center justify-center">
              <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center space-y-4">
                <div className="h-16 w-16 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                  <Wrench className="w-8 h-8" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 mb-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Pemeliharaan Sistem Berlangsung
                  </span>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-1">
                    Aplikasi Sedang Maintenance
                  </h2>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    {sync.maintenanceMessage ||
                      'Sistem sedang dalam pemeliharaan rutin. Data akan diperbarui otomatis setelah selesai.'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5 text-xs text-slate-500">
                  Anda tidak perlu menutup atau refresh halaman ini. Begitu maintenance selesai, seluruh data dan aplikasi akan <strong>diperbarui secara otomatis</strong>.
                </div>
                <button
                  onClick={() => navigate('/login-admin')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-800"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Login Admin / Host
                </button>
              </div>
            </div>
          ) : (
            children
          )}
        </div>
      </main>

      <InstallGuideModal pwa={pwa} />
    </div>
  );
}
