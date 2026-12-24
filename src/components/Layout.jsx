import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Globe,
  FlaskConical,
  ScanBarcode,
  Boxes,
  Menu,
  X,
  Wifi,
  WifiOff,
  Wrench,
  RefreshCw,
  LogOut,
  UserCheck,
  User,
  ExternalLink,
} from 'lucide-react';
import { useState } from 'react';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';
import { useI18n, LanguageSelector } from '../i18n';
import {
  usePWAInstall,
  SidebarInstallCard,
  MobileInstallButton,
  InstallGuideModal,
} from './InstallAppButton';

const USER_NAV_ITEMS = [
  {
    to: '/',
    label: 'Katalog Publik',
    subtitle: 'Dilihat semua orang',
    icon: Globe,
    badge: 'Publik',
    badgeClass: 'bg-sky-500/15 text-sky-300',
  },
  {
    to: '/permintaan-lab',
    label: 'Permintaan Barang',
    subtitle: 'Ajukan barang ke Ruang Aset',
    icon: FlaskConical,
    badge: 'User',
    badgeClass: 'bg-violet-500/15 text-violet-300',
  },
  {
    to: '/scan',
    label: 'Scan Barcode / QR',
    subtitle: 'Kamera + Flash / USB',
    icon: ScanBarcode,
    badge: 'Live',
    badgeClass: 'bg-amber-500/15 text-amber-300',
  },
];

export default function Layout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const pwa = usePWAInstall();
  const sync = useSync();
  const { user, isAuthenticated, logout } = useAuth();
  const { t, locale } = useI18n();

  const navItems = [
    {
      to: '/',
      label: t('navPublicCatalog'),
      subtitle: t('navPublicCatalogSub'),
      icon: Globe,
      badge: 'Publik',
      badgeClass: 'bg-sky-500/15 text-sky-300',
    },
    {
      to: '/permintaan-lab',
      label: t('navLabRequests'),
      subtitle: t('navLabRequestsSub'),
      icon: FlaskConical,
      badge: t('roleUser'),
      badgeClass: 'bg-violet-500/15 text-violet-300',
    },
    {
      to: '/scan',
      label: t('navScan'),
      subtitle: t('navScanSub'),
      icon: ScanBarcode,
      badge: 'Live',
      badgeClass: 'bg-amber-500/15 text-amber-300',
    },
  ];

  const currentNav =
    navItems.find((item) => item.to === location.pathname) ||
    (location.pathname === '/login' ? { label: t('loginTitle') } : navItems[0]);

  const statusMeta =
    sync.connectionState === 'maintenance'
      ? {
          label: t('maintenanceMode'),
          dot: 'bg-rose-500 animate-pulse',
          text: 'text-rose-300',
          bg: 'bg-rose-500/10 border-rose-500/25',
          Icon: Wrench,
        }
      : sync.connectionState === 'reconnecting'
      ? {
          label: t('reconnecting'),
          dot: 'bg-amber-400 animate-ping',
          text: 'text-amber-300',
          bg: 'bg-amber-500/10 border-amber-500/25',
          Icon: WifiOff,
        }
      : {
          label: sync.isInstalledApp ? t('appRealtime') : t('autoSync'),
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
      {/* Desktop User Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 bg-slate-900 text-slate-100 fixed inset-y-0 left-0 z-30 border-r border-slate-800">
        <div className="px-6 py-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-sky-500 text-slate-950 flex items-center justify-center shadow-lg shadow-sky-500/20">
              <Boxes className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <h1 className="font-extrabold text-base tracking-tight text-white">{t('appName')}</h1>
              <p className="text-[11px] font-semibold text-sky-300">{t('portalUserTitle')}</p>
            </div>
          </div>

          {isAuthenticated ? (
            <div className="mt-4 rounded-xl bg-sky-500/10 border border-sky-400/30 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-sky-200 truncate">{user.name}</p>
                <p className="font-mono text-[10px] text-sky-300/80 truncate">
                  USER • NIP {user.nip}
                </p>
              </div>
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg bg-slate-900/80 text-rose-300 hover:bg-rose-500/20 transition shrink-0"
                title="Logout User"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="mt-4 rounded-xl bg-slate-800/70 border border-slate-700/60 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-7 w-7 rounded-lg bg-slate-700 text-slate-300 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-200 leading-none">{t('notLoggedIn')}</p>
                  <p className="text-[10px] text-slate-400 mt-1 truncate">{t('loginForAction')}</p>
                </div>
              </div>
              <button
                onClick={() => navigate('/login')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-extrabold transition shrink-0"
              >
                <UserCheck className="w-3.5 h-3.5" />
                {t('signIn')}
              </button>
            </div>
          )}
        </div>

        <div className="px-4 pt-4 pb-2">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('menuUser')}
          </p>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `group flex items-center gap-3 px-3 py-3 rounded-xl transition-all ${
                    isActive
                      ? 'bg-sky-500/15 text-white ring-1 ring-inset ring-sky-400/35'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 transition ${
                        isActive
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-slate-800 text-slate-400 group-hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">{item.label}</span>
                        {item.badge && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${item.badgeClass}`}>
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

          <div className="pt-4 mt-4 border-t border-slate-800 space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              {t('managerPortals')}
            </p>
            <a
              href="/admin"
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-teal-300 transition"
            >
              <span>{t('openAdminPortal')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href="/owner"
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-amber-300 transition"
            >
              <span>{t('openOwnerPortal')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <LanguageSelector variant="dark" />
          <div className={`rounded-xl border px-3 py-2.5 flex items-center gap-2.5 ${statusMeta.bg}`}>
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dot}`} />
            <div className="min-w-0 flex-1">
              <p className={`text-[11px] font-bold flex items-center gap-1.5 ${statusMeta.text}`}>
                <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                {statusMeta.label}
              </p>
              <p className="text-[10px] text-slate-400 truncate mt-0.5">
                {t('syncedAt')}: {sync.lastSyncedAt.toLocaleTimeString(locale)}
              </p>
            </div>
          </div>
          <SidebarInstallCard pwa={pwa} />
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 bg-slate-900 text-white border-b border-slate-800 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-sky-500 text-slate-950 flex items-center justify-center shrink-0">
            <Boxes className="w-4 h-4 stroke-[2.4]" />
          </div>
          <div className="min-w-0">
            <span className="font-bold text-sm block leading-none truncate">RuangAset</span>
            <span className="text-[11px] text-slate-400 truncate block">{currentNav.label}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {!isAuthenticated && (
            <button
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-extrabold"
            >
              Masuk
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
                  <span className="font-bold text-base block">Portal User Biasa</span>
                  {isAuthenticated && (
                    <span className="text-[11px] text-sky-300">
                      {user.name} ({user.nip})
                    </span>
                  )}
                </div>
                <button onClick={() => setMobileOpen(false)} className="p-1.5 text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-3 rounded-xl ${
                        isActive ? 'bg-sky-500/20 text-white' : 'text-slate-300 hover:bg-slate-800'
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

              <div className="pt-3 mt-3 border-t border-slate-800 space-y-1">
                <a
                  href="/admin"
                  className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-teal-300 hover:bg-slate-800"
                >
                  <span>{t('openAdminPortal')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="/owner"
                  className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-amber-300 hover:bg-slate-800"
                >
                  <span>{t('openOwnerPortal')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <div className="pt-2">
                  <LanguageSelector variant="dark" />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-2.5">
              {isAuthenticated ? (
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/30 text-xs font-bold"
                >
                  <LogOut className="w-4 h-4" />
                  Logout User
                </button>
              ) : (
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/login');
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-extrabold"
                >
                  <UserCheck className="w-4 h-4" />
                  Login User (NIP & Nama)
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
            <span>{t('maintBannerReconnecting')}</span>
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
          {sync.maintenance ? (
            <div className="min-h-[65vh] flex items-center justify-center">
              <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center space-y-4">
                <div className="h-16 w-16 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                  <Wrench className="w-8 h-8" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 mb-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    {t('maintBadge')}
                  </span>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-1">
                    {t('maintHeading')}
                  </h2>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    {sync.maintenanceMessage || t('maintDefaultMsg')}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5 text-xs text-slate-500">
                  {t('maintFooterNote')}
                </div>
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
