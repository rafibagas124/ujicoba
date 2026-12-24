import { NavLink, useLocation } from 'react-router-dom';
import {
  Globe,
  Database,
  FlaskConical,
  ScanBarcode,
  History,
  Boxes,
  Menu,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  usePWAInstall,
  SidebarInstallCard,
  MobileInstallButton,
  InstallGuideModal,
} from './InstallAppButton';

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Katalog Publik',
    subtitle: 'Dilihat semua orang',
    icon: Globe,
    badge: 'Publik',
    badgeClass: 'bg-sky-500/15 text-sky-300',
  },
  {
    to: '/ruang-aset',
    label: 'Ruang Aset',
    subtitle: 'Input & kelola database',
    icon: Database,
    badge: 'Admin',
    badgeClass: 'bg-teal-500/15 text-teal-300',
  },
  {
    to: '/permintaan-lab',
    label: 'Permintaan Lab',
    subtitle: 'Pengajuan barang tiap lab',
    icon: FlaskConical,
    badge: 'Lab',
    badgeClass: 'bg-violet-500/15 text-violet-300',
  },
  {
    to: '/scan',
    label: 'Scan Barcode / QR',
    subtitle: 'Kurangi stok via scan',
    icon: ScanBarcode,
    badge: 'Live',
    badgeClass: 'bg-amber-500/15 text-amber-300',
  },
  {
    to: '/riwayat',
    label: 'Riwayat & Log',
    subtitle: 'Audit masuk & keluar',
    icon: History,
    badge: null,
    badgeClass: '',
  },
];

export default function Layout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const pwa = usePWAInstall();

  const currentNav = NAV_ITEMS.find((item) => item.to === location.pathname) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 bg-slate-900 text-slate-100 fixed inset-y-0 left-0 z-30 border-r border-slate-800">
        <div className="px-6 py-5 border-b border-slate-800/80 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-teal-500 text-slate-950 flex items-center justify-center shadow-lg shadow-teal-500/20">
            <Boxes className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="font-extrabold text-base tracking-tight text-white">RuangAset</h1>
            <p className="text-[11px] text-slate-400 font-medium">Inventaris & Permintaan Lab</p>
          </div>
        </div>

        <div className="px-4 pt-5 pb-2">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Tampilan & Modul
          </p>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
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
          <SidebarInstallCard pwa={pwa} />
          <div className="rounded-xl bg-slate-800/70 p-3.5 border border-slate-700/60">
            <p className="text-xs font-semibold text-slate-200">Alur Sistem</p>
            <ol className="mt-2 space-y-1 text-[11px] text-slate-400 leading-relaxed">
              <li>1. Input barang di <span className="text-teal-300 font-medium">Ruang Aset</span></li>
              <li>2. Semua orang pantau di <span className="text-sky-300 font-medium">Katalog Publik</span></li>
              <li>3. Tiap lab ajukan di <span className="text-violet-300 font-medium">Permintaan Lab</span></li>
              <li>4. Barang berkurang via <span className="text-amber-300 font-medium">Scan QR/Barcode</span></li>
            </ol>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 bg-slate-900 text-white border-b border-slate-800 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-teal-500 text-slate-950 flex items-center justify-center">
            <Boxes className="w-4 h-4 stroke-[2.4]" />
          </div>
          <div>
            <span className="font-bold text-sm block leading-none">RuangAset</span>
            <span className="text-[11px] text-slate-400">{currentNav.label}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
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
            className="w-72 bg-slate-900 text-white h-full p-4 space-y-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="font-bold text-base">Pilih Tampilan</span>
              <button onClick={() => setMobileOpen(false)} className="p-1.5 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            {NAV_ITEMS.map((item) => {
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
            <div className="pt-3 border-t border-slate-800">
              <SidebarInstallCard pwa={pwa} />
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-72 pt-14 lg:pt-0 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </div>
      </main>

      <InstallGuideModal pwa={pwa} />
    </div>
  );
}
