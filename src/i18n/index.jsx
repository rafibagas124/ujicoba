import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES, TRANSLATIONS } from './translations';

const LANG_STORAGE_KEY = 'ruangaset_lang_pref';

export function detectDeviceLanguage() {
  if (typeof navigator === 'undefined') return 'id';
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language || navigator.userLanguage || 'id'];

  for (const raw of candidates) {
    const lower = String(raw || '').toLowerCase().trim();
    if (!lower) continue;
    const base = lower.split('-')[0];
    if (base === 'id' || base === 'in') return 'id';
    if (base === 'ms' || base === 'zsm') return 'ms';
    if (base === 'en') return 'en';
    if (base === 'de') return 'de';
    if (base === 'ja') return 'ja';
    if (base === 'zh') return 'zh';
  }
  return 'en';
}

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [preference, setPreferenceState] = useState(() => {
    try {
      return localStorage.getItem(LANG_STORAGE_KEY) || 'auto';
    } catch {
      return 'auto';
    }
  });
  const [deviceLang, setDeviceLang] = useState(() => detectDeviceLanguage());

  useEffect(() => {
    const handleLangChange = () => {
      setDeviceLang(detectDeviceLanguage());
    };
    window.addEventListener('languagechange', handleLangChange);
    return () => window.removeEventListener('languagechange', handleLangChange);
  }, []);

  const setPreference = useCallback((nextPref) => {
    const valid = SUPPORTED_LANGUAGES.some((l) => l.code === nextPref) ? nextPref : 'auto';
    setPreferenceState(valid);
    try {
      if (valid === 'auto') localStorage.removeItem(LANG_STORAGE_KEY);
      else localStorage.setItem(LANG_STORAGE_KEY, valid);
    } catch {
      // ignore storage error
    }
  }, []);

  const lang = preference === 'auto' ? deviceLang : preference;
  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === lang) || SUPPORTED_LANGUAGES[1];
  const locale = langMeta.locale || 'id-ID';

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key, fallback) => {
      const dict = TRANSLATIONS[lang] || TRANSLATIONS.id;
      if (key in dict) return dict[key];
      if (key in TRANSLATIONS.id) return TRANSLATIONS.id[key];
      return fallback ?? key;
    },
    [lang]
  );

  const formatDate = useCallback(
    (str) => {
      if (!str) return '-';
      const d = new Date(String(str).replace(' ', 'T'));
      if (Number.isNaN(d.getTime())) return str;
      return new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    },
    [locale]
  );

  const value = useMemo(
    () => ({
      lang,
      deviceLang,
      preference,
      setPreference,
      locale,
      t,
      formatDate,
    }),
    [lang, deviceLang, preference, setPreference, locale, t, formatDate]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n harus digunakan di dalam I18nProvider');
  }
  return ctx;
}

export function LanguageSelector({ variant = 'dark', compact = false }) {
  const { preference, setPreference, deviceLang } = useI18n();
  const activeDeviceMeta = SUPPORTED_LANGUAGES.find((l) => l.code === deviceLang);

  const selectClass =
    variant === 'light'
      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
      : 'bg-slate-900/80 border-white/15 text-slate-200 hover:bg-slate-800';

  return (
    <label className="inline-flex items-center gap-1.5 relative">
      <Globe className={`w-3.5 h-3.5 shrink-0 ${variant === 'light' ? 'text-slate-500' : 'text-teal-300'}`} />
      <select
        value={preference}
        onChange={(e) => setPreference(e.target.value)}
        aria-label="Language"
        className={`text-xs font-semibold rounded-lg border px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer ${selectClass} ${
          compact ? 'max-w-[115px]' : 'w-full'
        }`}
      >
        <option value="auto" className="text-slate-900 bg-white">
          🌐 Auto ({activeDeviceMeta?.native || deviceLang.toUpperCase()})
        </option>
        {SUPPORTED_LANGUAGES.filter((l) => l.code !== 'auto').map((l) => (
          <option key={l.code} value={l.code} className="text-slate-900 bg-white">
            {l.flag} {l.native}
          </option>
        ))}
      </select>
    </label>
  );
}
