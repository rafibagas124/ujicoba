import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import {
  Download,
  CheckCircle2,
  Smartphone,
  Laptop,
  Share,
  MoreVertical,
  PlusSquare,
  X,
  Info,
} from 'lucide-react';

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [installing, setInstalling] = useState(false);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS = /iphone|ipad|ipod/i.test(ua);
  const isAndroid = /android/i.test(ua);
  const isSecureContext = typeof window !== 'undefined' ? window.isSecureContext : true;

  useEffect(() => {
    const checkInstalled = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
      setIsInstalled(standalone);
    };

    checkInstalled();

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuideModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    mediaQuery.addEventListener?.('change', checkInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery.removeEventListener?.('change', checkInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (isInstalled) return;

    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
        }
        setDeferredPrompt(null);
      } catch {
        setShowGuideModal(true);
      } finally {
        setInstalling(false);
      }
    } else {
      setShowGuideModal(true);
    }
  };

  return {
    canNativeInstall: Boolean(deferredPrompt),
    isInstalled,
    installing,
    isIOS,
    isAndroid,
    isSecureContext,
    showGuideModal,
    setShowGuideModal,
    triggerInstall,
  };
}

export function InstallGuideModal({ pwa }) {
  if (!pwa.showGuideModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={() => pwa.setShowGuideModal(false)}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="RuangAset"
              className="w-10 h-10 rounded-xl shadow-md"
            />
            <div>
              <h3 className="font-bold text-base">Install Aplikasi RuangAset</h3>
              <p className="text-xs text-slate-300">
                Bisa dipakai seperti aplikasi native di HP & Laptop
              </p>
            </div>
          </div>
          <button
            onClick={() => pwa.setShowGuideModal(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {!pwa.isSecureContext && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex gap-2.5 text-xs text-amber-900">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Catatan untuk Install 1-Klik di HP:</p>
                <p className="mt-0.5 leading-relaxed">
                  Browser membutuhkan koneksi <strong>HTTPS</strong> atau <strong>localhost</strong> agar tombol install otomatis muncul. Jika membuka dari alamat IP lokal (HTTP), Anda tetap bisa menambahkannya ke layar utama lewat menu browser di bawah ini.
                </p>
              </div>
            </div>
          )}

          {/* Laptop Guide */}
          <div
            className={`rounded-xl border p-4 ${
              !pwa.isIOS && !pwa.isAndroid
                ? 'border-teal-500/40 bg-teal-50/40'
                : 'border-slate-200 bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 mb-2">
              <Laptop className="w-4 h-4 text-teal-600" />
              Laptop / PC (Chrome & Microsoft Edge)
              {!pwa.isIOS && !pwa.isAndroid && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-600 text-white">
                  Perangkat Anda
                </span>
              )}
            </div>
            <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Pastikan halaman dibuka di <strong>Chrome</strong> atau <strong>Edge</strong> lewat{' '}
                <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono">
                  http://localhost:3001
                </code>{' '}
                atau URL HTTPS.
              </li>
              <li>
                Klik ikon <strong>Install (komputer dengan panah bawah)</strong> di sisi kanan address bar, atau klik menu{' '}
                <strong>⋮ → Cast, save, and share → Install page as app...</strong>
              </li>
              <li>
                Klik <strong>Install</strong> — ikon <strong>RuangAset</strong> akan muncul di Desktop & Start Menu / Launchpad!
              </li>
            </ol>
          </div>

          {/* Android Guide */}
          <div
            className={`rounded-xl border p-4 ${
              pwa.isAndroid ? 'border-teal-500/40 bg-teal-50/40' : 'border-slate-200 bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 mb-2">
              <Smartphone className="w-4 h-4 text-emerald-600" />
              HP Android (Google Chrome)
              {pwa.isAndroid && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-600 text-white">
                  Perangkat Anda
                </span>
              )}
            </div>
            <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Ketuk ikon menu titik tiga <MoreVertical className="w-3.5 h-3.5 inline text-slate-800" /> di pojok kanan atas Chrome.
              </li>
              <li>
                Pilih <strong>&ldquo;Install app&rdquo;</strong> atau <strong>&ldquo;Tambahkan ke layar utama&rdquo;</strong>.
              </li>
              <li>
                Ketuk <strong>Install</strong> — aplikasi RuangAset siap dibuka full-screen seperti aplikasi Android biasa!
              </li>
            </ol>
          </div>

          {/* iPhone / iPad Guide */}
          <div
            className={`rounded-xl border p-4 ${
              pwa.isIOS ? 'border-teal-500/40 bg-teal-50/40' : 'border-slate-200 bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 mb-2">
              <Smartphone className="w-4 h-4 text-sky-600" />
              iPhone / iPad (Safari)
              {pwa.isIOS && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-600 text-white">
                  Perangkat Anda
                </span>
              )}
            </div>
            <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Buka aplikasi ini di browser <strong>Safari</strong>.
              </li>
              <li>
                Ketuk tombol <strong>Share</strong>{' '}
                <Share className="w-3.5 h-3.5 inline text-sky-600" /> di bagian bawah layar.
              </li>
              <li>
                Gulir ke bawah lalu pilih{' '}
                <PlusSquare className="w-3.5 h-3.5 inline text-slate-800" />{' '}
                <strong>&ldquo;Add to Home Screen&rdquo; / &ldquo;Tambahkan ke Layar Utama&rdquo;</strong>, lalu ketuk <strong>Add</strong>.
              </li>
            </ol>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            onClick={() => pwa.setShowGuideModal(false)}
            className="px-5 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}

export function SidebarInstallCard({ pwa }) {
  const { t } = useI18n();
  if (pwa.isInstalled) {
    return (
      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 flex items-center gap-2.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-emerald-300">{t('installedApp')}</p>
          <p className="text-[10px] text-slate-400 truncate">{t('installedSub')}</p>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={pwa.triggerInstall}
      disabled={pwa.installing}
      className="w-full group rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 p-3 flex items-center gap-3 transition shadow-lg shadow-teal-500/15 cursor-pointer text-left"
    >
      <div className="h-9 w-9 rounded-lg bg-slate-950/15 flex items-center justify-center shrink-0">
        <Download className="w-5 h-5 stroke-[2.4]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-extrabold leading-tight">
          {pwa.installing ? t('installing') : t('installApp')}
        </p>
        <p className="text-[11px] font-medium text-slate-900/80 truncate mt-0.5">
          {pwa.canNativeInstall ? t('installOneClick') : t('installMobileDesktop')}
        </p>
      </div>
    </button>
  );
}

export function MobileInstallButton({ pwa }) {
  const { t } = useI18n();
  if (pwa.isInstalled) return null;

  return (
    <button
      onClick={pwa.triggerInstall}
      disabled={pwa.installing}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-extrabold transition shadow-xs"
    >
      <Download className="w-3.5 h-3.5 stroke-[2.5]" />
      {t('install')}
    </button>
  );
}
