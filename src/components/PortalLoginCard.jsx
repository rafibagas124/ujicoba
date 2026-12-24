import { useEffect, useState, useCallback } from 'react';
import {
  Crown,
  ShieldCheck,
  UserCheck,
  Boxes,
  Lock,
  AlertTriangle,
  Clock,
  KeyRound,
  CheckCircle2,
  Globe,
  Download,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useI18n, LanguageSelector } from '../i18n';
import { usePWAInstall, InstallGuideModal } from './InstallAppButton';

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const PORTAL_THEMES = {
  auto: {
    badge: 'Gerbang Masuk Terpadu • RuangAset',
    title: 'Login RuangAset',
    subtitle:
      'Masukkan NIP / Nama beserta Password Anda. Sistem otomatis mengarahkan ke tampilan Owner, Admin, atau User.',
    headerBg: 'bg-slate-950',
    iconBg: 'bg-teal-400 text-slate-950 shadow-teal-500/25',
    badgeClass: 'bg-teal-400/20 text-teal-300',
    buttonClass: 'bg-teal-600 hover:bg-teal-700 text-white',
    placeholderId: 'Masukkan NIP atau Nama Anda',
    Icon: Boxes,
  },
  owner: {
    badge: 'Portal Khusus Owner',
    title: 'Login Owner',
    subtitle:
      'Masuk dengan NIP / Nama dan Password Owner untuk mengelola daftar Admin dan memantau seluruh data secara real-time.',
    headerBg: 'bg-stone-950',
    iconBg: 'bg-amber-400 text-stone-950 shadow-amber-500/25',
    badgeClass: 'bg-amber-400/20 text-amber-300',
    buttonClass: 'bg-amber-500 hover:bg-amber-400 text-stone-950',
    placeholderId: 'Masukkan NIP atau Nama Owner',
    Icon: Crown,
  },
  admin: {
    badge: 'Portal Khusus Admin',
    title: 'Login Admin Ruang Aset',
    subtitle:
      'Masuk dengan NIP / Nama dan Password Admin untuk mengelola User (rotasi pegawai), Ruang Aset, & Persetujuan Lab.',
    headerBg: 'bg-slate-900',
    iconBg: 'bg-teal-400 text-slate-950 shadow-teal-500/25',
    badgeClass: 'bg-teal-500/20 text-teal-300',
    buttonClass: 'bg-teal-600 hover:bg-teal-700 text-white',
    placeholderId: 'Masukkan NIP atau Nama Admin',
    Icon: ShieldCheck,
  },
  user: {
    badge: 'Portal User',
    title: 'Login User / Pegawai Lab',
    subtitle:
      'Masukkan NIP / Nama dan Password yang didaftarkan oleh Admin untuk mengajukan barang dan scan Barcode/QR.',
    headerBg: 'bg-slate-900',
    iconBg: 'bg-sky-400 text-slate-950 shadow-sky-500/25',
    badgeClass: 'bg-sky-500/20 text-sky-300',
    buttonClass: 'bg-sky-600 hover:bg-sky-700 text-white',
    placeholderId: 'Masukkan NIP atau Nama Pegawai',
    Icon: UserCheck,
  },
};

export default function PortalLoginCard({ portal = 'auto', onSuccess, showPublicCatalogLink = false }) {
  const { login, revokedNotice } = useAuth();
  const { t } = useI18n();
  const pwa = usePWAInstall();
  const baseTheme = PORTAL_THEMES[portal] || PORTAL_THEMES.auto;
  const theme = {
    ...baseTheme,
    badge:
      portal === 'owner'
        ? t('ownerBadge')
        : portal === 'admin'
        ? t('adminBadge')
        : portal === 'user'
        ? t('userBadge')
        : t('loginGatewayBadge'),
    title:
      portal === 'owner'
        ? t('ownerLoginTitle')
        : portal === 'admin'
        ? t('adminLoginTitle')
        : portal === 'user'
        ? t('userLoginTitle')
        : t('loginTitle'),
    subtitle:
      portal === 'owner'
        ? t('ownerLoginSubtitle')
        : portal === 'admin'
        ? t('adminLoginSubtitle')
        : portal === 'user'
        ? t('userLoginSubtitle')
        : t('loginSubtitle'),
    placeholderId: t('placeholderNipOrName'),
  };
  const Icon = theme.Icon;

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockState, setLockState] = useState({
    locked: false,
    failed_attempts: 0,
    locked_until: 0,
    remaining_seconds: 0,
    lock_minutes: 0,
  });

  const syncLockoutStatus = useCallback(async () => {
    try {
      const data = await api.getLockoutStatus();
      setLockState(data);
      if (!data.locked && data.remaining_seconds === 0) {
        setErrorMsg((prev) => (prev.includes('diblokir') ? '' : prev));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    syncLockoutStatus();
  }, [syncLockoutStatus]);

  useEffect(() => {
    if (!lockState.locked || !lockState.locked_until) return;
    const timer = setInterval(() => {
      const remaining = Math.ceil((lockState.locked_until - Date.now()) / 1000);
      if (remaining <= 0) {
        clearInterval(timer);
        setLockState((prev) => ({
          ...prev,
          locked: false,
          locked_until: 0,
          remaining_seconds: 0,
        }));
        setErrorMsg('');
        syncLockoutStatus();
      } else {
        setLockState((prev) => ({ ...prev, remaining_seconds: remaining }));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockState.locked, lockState.locked_until, syncLockoutStatus]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (lockState.locked) return;
    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await login({ identifier, password, portalOverride: portal });
      if (portal === 'auto' && res?.user) {
        if (res.user.role === 'owner') {
          window.location.href = '/owner.html';
          return;
        }
        if (res.user.role === 'admin') {
          window.location.href = '/admin.html';
          return;
        }
      }
      onSuccess?.(res);
    } catch (err) {
      setErrorMsg(err.message);
      if (err.data) {
        setLockState({
          locked: Boolean(err.data.locked),
          failed_attempts: err.data.failed_attempts ?? lockState.failed_attempts,
          locked_until: err.data.locked_until ?? 0,
          remaining_seconds: err.data.remaining_seconds ?? 0,
          lock_minutes: err.data.lock_minutes ?? 0,
        });
      } else {
        syncLockoutStatus();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className={`${theme.headerBg} text-white px-6 py-6`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className={`h-12 w-12 rounded-2xl flex items-center justify-center shadow-lg ${theme.iconBg}`}>
                <Icon className="w-7 h-7 stroke-[2.2]" />
              </div>
              <div>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${theme.badgeClass}`}>
                  {theme.badge}
                </span>
                <h2 className="text-xl font-extrabold mt-1">{theme.title}</h2>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <LanguageSelector variant="dark" compact />
              {!pwa.isInstalled && (
                <button
                  type="button"
                  onClick={pwa.triggerInstall}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 transition shrink-0"
                  title={t('installApp')}
                >
                  <Download className="w-3.5 h-3.5" />
                  {t('install')}
                </button>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-300 mt-3 leading-relaxed">{theme.subtitle}</p>

          {portal === 'auto' && (
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <a
                href="/owner"
                className="rounded-xl bg-amber-400/10 border border-amber-400/25 px-2 py-2.5 hover:bg-amber-400/20 transition"
              >
                <Crown className="w-4 h-4 text-amber-300 mx-auto" />
                <span className="block text-xs font-bold text-amber-200 mt-1.5">{t('roleOwner')}</span>
              </a>
              <a
                href="/admin"
                className="rounded-xl bg-teal-400/10 border border-teal-400/25 px-2 py-2.5 hover:bg-teal-400/20 transition"
              >
                <ShieldCheck className="w-4 h-4 text-teal-300 mx-auto" />
                <span className="block text-xs font-bold text-teal-200 mt-1.5">{t('roleAdmin')}</span>
              </a>
              <div className="rounded-xl bg-sky-400/10 border border-sky-400/25 px-2 py-2.5">
                <UserCheck className="w-4 h-4 text-sky-300 mx-auto" />
                <span className="block text-xs font-bold text-sky-200 mt-1.5">{t('roleUser')}</span>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 space-y-5">
          {revokedNotice && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-semibold leading-relaxed">{revokedNotice}</span>
            </div>
          )}

          {lockState.locked ? (
            <div className="rounded-2xl bg-rose-50 border-2 border-rose-200 p-5 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-rose-900 text-base">
                  {t('lockoutTitle')}
                </h3>
                <p className="text-xs text-rose-700 mt-1 leading-relaxed">
                  <strong>{lockState.failed_attempts}x</strong> • <strong>{lockState.lock_minutes} min</strong>
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-rose-600 text-white font-mono text-2xl font-extrabold shadow-md">
                <Clock className="w-6 h-6" />
                {formatCountdown(lockState.remaining_seconds)}
              </div>
              <p className="text-[11px] text-rose-600">
                {t('lockoutHint')}
              </p>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="font-medium leading-relaxed">{errorMsg}</span>
                </div>
              )}

              {lockState.failed_attempts > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center justify-between text-xs text-amber-900">
                  <span className="font-semibold">
                    Percobaan gagal tercatat: {lockState.failed_attempts}x
                  </span>
                  <span className="font-bold text-amber-700">
                    {lockState.failed_attempts < 3
                      ? `${3 - lockState.failed_attempts}x lagi → blokir 15 mnt`
                      : `${6 - lockState.failed_attempts}x lagi → blokir 20 mnt`}
                  </span>
                </div>
              )}
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t('fieldNipOrName')}
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  disabled={lockState.locked || submitting}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={theme.placeholderId}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">{t('fieldPassword')}</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  disabled={lockState.locked || submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('placeholderPassword')}
                  className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30 disabled:bg-slate-100 disabled:text-slate-400"
                />
                <button
                  type="button"
                  disabled={lockState.locked || submitting}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition disabled:opacity-40"
                  aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                  title={showPassword ? t('hidePassword') : t('showPassword')}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={lockState.locked || submitting}
              className={`w-full py-3.5 rounded-xl text-sm font-extrabold disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm flex items-center justify-center gap-2 ${theme.buttonClass}`}
            >
              <Icon className="w-5 h-5" />
              {lockState.locked
                ? `${t('lockedBtn')} (${formatCountdown(lockState.remaining_seconds)})`
                : submitting
                ? t('verifying')
                : t('loginBtn')}
            </button>
          </form>

          {showPublicCatalogLink && (
            <a
              href="/katalog-publik"
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 transition"
            >
              <Globe className="w-4 h-4 text-sky-600" />
              {t('viewPublicCatalog')}
            </a>
          )}

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5 text-[11px] text-slate-600">
            <p className="font-bold text-slate-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
              {t('securityTitle')}
            </p>
            <ul className="space-y-1 list-disc list-inside">
              <li>{t('securityRule1')}</li>
              <li>{t('securityRule2')}</li>
              <li>{t('securityRule3')}</li>
            </ul>
          </div>

          {portal !== 'auto' && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-4 text-xs font-semibold text-slate-500">
              <a href="/" className="hover:text-teal-600 transition">
                {t('mainLoginLink')}
              </a>
              {portal !== 'admin' && (
                <a href="/admin" className="hover:text-teal-600 transition">
                  {t('openAdminPortal')}
                </a>
              )}
              {portal !== 'owner' && (
                <a href="/owner" className="hover:text-amber-600 transition">
                  {t('openOwnerPortal')}
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      <InstallGuideModal pwa={pwa} />
    </div>
  );
}
