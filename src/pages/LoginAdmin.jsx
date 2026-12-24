import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  AlertTriangle,
  Clock,
  KeyRound,
  UserCheck,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function LoginAdmin() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin, login } = useAuth();

  const redirectTo = location.state?.from || '/ruang-aset';

  const [nip, setNip] = useState('');
  const [name, setName] = useState('');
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
        setErrorMsg((prev) =>
          prev.includes('diblokir') ? '' : prev
        );
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      navigate(redirectTo, { replace: true });
      return;
    }
    syncLockoutStatus();
  }, [isAdmin, navigate, redirectTo, syncLockoutStatus]);

  // Real-time 1-second countdown when locked out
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
        setLockState((prev) => ({
          ...prev,
          remaining_seconds: remaining,
        }));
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
      await login({ nip, name });
      navigate(redirectTo, { replace: true });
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
    <div className="min-h-[75vh] flex items-center justify-center py-6">
      <div className="w-full max-w-md space-y-4">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Tampilan User Biasa
        </button>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
          {/* Header */}
          <div className="bg-slate-900 text-white px-6 py-6">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-teal-500 text-slate-950 flex items-center justify-center shadow-lg shadow-teal-500/20">
                <ShieldCheck className="w-7 h-7 stroke-[2.2]" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-teal-500/20 text-teal-300">
                  Akses Khusus Host / Admin
                </span>
                <h2 className="text-xl font-extrabold mt-1">Login Admin / Host</h2>
              </div>
            </div>
            <p className="text-xs text-slate-300 mt-3 leading-relaxed">
              Masukkan <strong>NIP</strong> dan <strong>Nama</strong> resmi untuk membuka akses penuh: Ruang Aset, Persetujuan Lab, Riwayat Audit, Mode Maintenance, & Kelola Admin.
            </p>
          </div>

          <div className="p-6 space-y-5">
            {/* Active Lockout Banner */}
            {lockState.locked ? (
              <div className="rounded-2xl bg-rose-50 border-2 border-rose-200 p-5 text-center space-y-3">
                <div className="h-12 w-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-rose-900 text-base">
                    Akses Login Diblokir Sementara
                  </h3>
                  <p className="text-xs text-rose-700 mt-1 leading-relaxed">
                    Terjadi <strong>{lockState.failed_attempts}x kesalahan</strong> NIP/Nama. Sistem mengunci login selama{' '}
                    <strong>{lockState.lock_minutes} menit</strong>.
                  </p>
                </div>

                <div className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-rose-600 text-white font-mono text-2xl font-extrabold shadow-md">
                  <Clock className="w-6 h-6" />
                  {formatCountdown(lockState.remaining_seconds)}
                </div>

                <p className="text-[11px] text-rose-600">
                  Setelah waktu selesai, kolom NIP & Nama akan terbuka otomatis sehingga Anda bisa mencoba kembali.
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

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  NIP (Nomor Induk Pegawai)
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    disabled={lockState.locked || submitting}
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    placeholder="Contoh: 199505052022031002"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 font-mono text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nama Lengkap Admin / Host
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    disabled={lockState.locked || submitting}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Rafi Bagas"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={lockState.locked || submitting}
                className="w-full py-3.5 rounded-xl bg-teal-600 text-white text-sm font-bold hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-5 h-5" />
                {lockState.locked
                  ? `Terkunci (${formatCountdown(lockState.remaining_seconds)})`
                  : submitting
                  ? 'Memverifikasi NIP & Nama...'
                  : 'Masuk sebagai Admin / Host'}
              </button>
            </form>

            {/* Security Policy Info */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5 text-[11px] text-slate-600">
              <p className="font-bold text-slate-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                Sistem Pengaman Aktif:
              </p>
              <ul className="space-y-1 list-disc list-inside">
                <li>
                  Salah NIP/Nama <strong>3 kali</strong> → pemblokiran otomatis <strong>15 menit</strong>.
                </li>
                <li>
                  Salah NIP/Nama <strong>6 kali</strong> → pemblokiran otomatis <strong>20 menit</strong>.
                </li>
                <li>Setelah waktu pemblokiran habis, input NIP & Nama terbuka kembali otomatis.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
