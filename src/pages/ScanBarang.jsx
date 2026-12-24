import { useEffect, useState, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  ScanBarcode,
  Camera,
  CameraOff,
  Keyboard,
  Zap,
  CheckCircle2,
  AlertCircle,
  MinusCircle,
  Package,
  Sparkles,
  Volume2,
  VolumeX,
  ArrowRight,
} from 'lucide-react';
import { api, formatDateTime, getStockBadge } from '../api';
import { useSync } from '../context/SyncContext';

function playBeep(success = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = success ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(success ? 1050 : 280, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (success ? 0.14 : 0.28));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.15 : 0.3));
  } catch {
    // ignore audio block
  }
}

export default function ScanBarang() {
  const [searchParams] = useSearchParams();
  const { dataVersion } = useSync();
  const initialRequestId = searchParams.get('request_id') || '';

  const [mode, setMode] = useState('usb'); // 'usb' | 'camera'
  const [autoDeduct, setAutoDeduct] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const [codeInput, setCodeInput] = useState('');
  const [scannedAsset, setScannedAsset] = useState(null);
  const [deductQty, setDeductQty] = useState(1);
  const [selectedLabId, setSelectedLabId] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState(initialRequestId);
  const [actor, setActor] = useState('Petugas Ruang Aset');
  const [note, setNote] = useState('');

  const [assets, setAssets] = useState([]);
  const [labs, setLabs] = useState([]);
  const [approvedRequests, setApprovedRequests] = useState([]);
  const [recentScans, setRecentScans] = useState([]);

  const [feedback, setFeedback] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const usbInputRef = useRef(null);
  const html5QrRef = useRef(null);
  const lastScannedRef = useRef({ code: '', time: 0 });

  const loadReferenceData = useCallback(async () => {
    try {
      const [assetsData, labsData, reqData, logsData] = await Promise.all([
        api.getAssets(),
        api.getLabs(),
        api.getRequests({ status: 'Disetujui' }),
        api.getLogs({ type: 'KELUAR_SCAN' }),
      ]);
      setAssets(assetsData);
      setLabs(labsData);
      setApprovedRequests(reqData);
      setRecentScans(logsData.slice(0, 12));

      if (initialRequestId) {
        const matched = reqData.find((r) => String(r.id) === String(initialRequestId));
        if (matched) {
          setSelectedRequestId(String(matched.id));
          setSelectedLabId(String(matched.lab_id));
          const rem = Math.max(1, matched.quantity - matched.fulfilled_qty);
          setDeductQty(rem);
          const asset = assetsData.find((a) => a.id === matched.asset_id);
          if (asset) {
            setScannedAsset(asset);
            setCodeInput(asset.code);
          }
        }
      }
    } catch (err) {
      console.error(err);
    }
  }, [initialRequestId]);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData, dataVersion]);

  // Auto-focus USB scanner input
  useEffect(() => {
    if (mode === 'usb' && usbInputRef.current) {
      usbInputRef.current.focus();
    }
  }, [mode]);

  const stopCamera = useCallback(async () => {
    if (html5QrRef.current) {
      try {
        if (html5QrRef.current.isScanning) {
          await html5QrRef.current.stop();
        }
        html5QrRef.current.clear();
      } catch {
        // ignore stop error
      }
      html5QrRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const executeDeduct = useCallback(
    async ({ code, qty, method, labId, reqId, actorName, noteText }) => {
      setProcessing(true);
      setFeedback(null);
      try {
        const result = await api.scanDeduct({
          code,
          quantity: qty,
          lab_id: labId || null,
          request_id: reqId || null,
          scan_method: method,
          actor: actorName,
          note: noteText,
        });
        if (soundOn) playBeep(true);
        setFeedback({
          type: 'success',
          title: 'Stok Berhasil Dikurangi via Scan!',
          message: result.message,
          request: result.request,
        });
        setScannedAsset(result.asset);
        setCodeInput('');
        setNote('');
        if (result.request?.status === 'Selesai') {
          setSelectedRequestId('');
        }
        await loadReferenceData();
        if (mode === 'usb' && usbInputRef.current) {
          usbInputRef.current.focus();
        }
      } catch (err) {
        if (soundOn) playBeep(false);
        setFeedback({
          type: 'error',
          title: 'Gagal Mengurangi Stok',
          message: err.message,
        });
      } finally {
        setProcessing(false);
      }
    },
    [loadReferenceData, mode, soundOn]
  );

  const handleCodeDetected = useCallback(
    async (rawCode, scanMethod) => {
      const cleanCode = rawCode.trim().toUpperCase();
      if (!cleanCode) return;

      // Debounce rapid camera re-reads (2 seconds)
      const now = Date.now();
      if (
        scanMethod === 'KAMERA_QR' &&
        lastScannedRef.current.code === cleanCode &&
        now - lastScannedRef.current.time < 2200
      ) {
        return;
      }
      lastScannedRef.current = { code: cleanCode, time: now };

      setCodeInput(cleanCode);
      setFeedback(null);

      if (autoDeduct) {
        await executeDeduct({
          code: cleanCode,
          qty: 1,
          method: scanMethod,
          labId: selectedLabId,
          reqId: selectedRequestId,
          actorName: actor,
          noteText: note,
        });
        return;
      }

      // Lookup item first so operator can confirm qty & lab
      try {
        const found = await api.getAssetByCode(cleanCode);
        if (soundOn) playBeep(true);
        setScannedAsset(found);
        setDeductQty(1);
        setFeedback({
          type: 'info',
          title: `Terdeteksi: ${found.name}`,
          message: `Stok saat ini ${found.stock} ${found.unit} di ${found.location}. Silakan konfirmasi jumlah pengurangan di bawah.`,
        });
      } catch (err) {
        if (soundOn) playBeep(false);
        setScannedAsset(null);
        setFeedback({
          type: 'error',
          title: 'Kode Tidak Ditemukan',
          message: err.message,
        });
      }
    },
    [autoDeduct, executeDeduct, selectedLabId, selectedRequestId, actor, note, soundOn]
  );

  const startCamera = async () => {
    setCameraError('');
    try {
      await stopCamera();
      const scanner = new Html5Qrcode('qr-reader');
      html5QrRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.33,
        },
        (decodedText) => {
          handleCodeDetected(decodedText, 'KAMERA_QR');
        },
        () => {
          // ignore per-frame scan miss
        }
      );
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        'Kamera tidak dapat diakses. Pastikan izin kamera aktif di browser atau gunakan mode Scanner USB / Simulasi.'
      );
      console.error(err);
    }
  };

  const handleUsbSubmit = (e) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    handleCodeDetected(codeInput, 'SCANNER_BARCODE');
  };

  const handleRequestSelect = (reqId) => {
    setSelectedRequestId(reqId);
    if (!reqId) return;
    const reqObj = approvedRequests.find((r) => String(r.id) === String(reqId));
    if (reqObj) {
      setSelectedLabId(String(reqObj.lab_id));
      setDeductQty(Math.max(1, reqObj.quantity - reqObj.fulfilled_qty));
      const matchedAsset = assets.find((a) => a.id === reqObj.asset_id);
      if (matchedAsset) {
        setScannedAsset(matchedAsset);
        setCodeInput(matchedAsset.code);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 mb-2">
            Tampilan 4 • Scan Barcode & QR Pengurangan Stok
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Scan Barang Keluar (Barcode / QR)
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Setiap barang yang berkurang atau diambil oleh lab cukup di-scan menggunakan Kamera HP/Laptop atau USB Barcode Scanner.
          </p>
        </div>

        {/* Sound & Auto-Deduct Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSoundOn(!soundOn)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
              soundOn
                ? 'bg-white border-slate-200 text-slate-700'
                : 'bg-slate-100 border-slate-200 text-slate-400'
            }`}
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-teal-600" /> : <VolumeX className="w-4 h-4" />}
            Suara Beep
          </button>

          <button
            onClick={() => setAutoDeduct(!autoDeduct)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
              autoDeduct
                ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-xs'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Zap className="w-4 h-4" />
            Mode Auto Kurangi (-1 Langsung): {autoDeduct ? 'AKTIF' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-2xl p-4 border flex items-start gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : feedback.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          ) : (
            <ScanBarcode className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
          )}
          <div className="text-sm">
            <p className="font-bold">{feedback.title}</p>
            <p className="text-xs opacity-90 mt-0.5">{feedback.message}</p>
            {feedback.request && (
              <p className="text-xs font-semibold mt-1 text-emerald-700">
                Permintaan {feedback.request.request_code}: terpenuhi {feedback.request.fulfilled_qty}/
                {feedback.request.quantity} ({feedback.request.status})
              </p>
            )}
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Scanner Area & Confirmation */}
        <div className="lg:col-span-7 space-y-5">
          {/* Mode Tabs */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/80 p-1.5 gap-1.5">
              <button
                onClick={async () => {
                  await stopCamera();
                  setMode('usb');
                }}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
                  mode === 'usb'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Keyboard className="w-4 h-4 text-teal-600" />
                Scanner USB / Input Kode
              </button>
              <button
                onClick={() => setMode('camera')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
                  mode === 'camera'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Camera className="w-4 h-4 text-amber-600" />
                Kamera QR & Barcode
              </button>
            </div>

            <div className="p-5">
              {mode === 'usb' ? (
                <form onSubmit={handleUsbSubmit} className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-600">
                    Arahkan Scanner Barcode USB ke label barang (otomatis terisi + Enter) atau ketik kode:
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <ScanBarcode className="w-5 h-5 text-teal-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        ref={usbInputRef}
                        type="text"
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value)}
                        placeholder="Scan barcode atau ketik misal AST-2026-0001..."
                        className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-teal-500/40 font-mono text-sm font-semibold focus:outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-500/15"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={processing || !codeInput.trim()}
                      className="px-5 py-3.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-40 transition"
                    >
                      {autoDeduct ? 'Scan -1' : 'Cari'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="relative rounded-2xl bg-slate-950 overflow-hidden min-h-[260px] flex items-center justify-center">
                    <div id="qr-reader" className="w-full" />
                    {!cameraActive && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 text-slate-300">
                        <Camera className="w-10 h-10 text-amber-400 mb-3" />
                        <p className="font-semibold text-sm text-white">Kamera Siap Memindai QR & Barcode</p>
                        <p className="text-xs text-slate-400 mt-1 max-w-xs">
                          Klik tombol di bawah untuk menyalakan kamera dan arahkan ke label QR/Barcode barang.
                        </p>
                      </div>
                    )}
                  </div>

                  {cameraError && (
                    <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                      {cameraError}
                    </p>
                  )}

                  <div className="flex justify-center">
                    {!cameraActive ? (
                      <button
                        type="button"
                        onClick={startCamera}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition"
                      >
                        <Camera className="w-4 h-4" />
                        Aktifkan Kamera Scanner
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 transition"
                      >
                        <CameraOff className="w-4 h-4" />
                        Matikan Kamera
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Quick Scan Test Simulator */}
              <div className="mt-5 pt-4 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Simulasi Scan Cepat (Klik untuk uji scan langsung tanpa kamera/scanner)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {assets.slice(0, 6).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => handleCodeDetected(a.code, 'SCANNER_BARCODE')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-xs font-medium text-slate-700 transition border border-transparent hover:border-teal-200"
                    >
                      <span className="font-mono font-bold text-[11px]">{a.code}</span>
                      <span className="truncate max-w-[130px]">{a.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-slate-500 font-bold">
                        {a.stock}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Target Lab / Approved Request Linkage + Deduction Confirmation */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <MinusCircle className="w-4 h-4 text-rose-600" />
              Detail Pengurangan Stok Barang
            </h3>

            {/* Optional Link to Approved Lab Request */}
            {approvedRequests.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tautkan ke Permintaan Lab yang Disetujui <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <select
                  value={selectedRequestId}
                  onChange={(e) => handleRequestSelect(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-sky-50/40 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                >
                  <option value="">-- Tidak ditautkan (Pengambilan Langsung) --</option>
                  {approvedRequests.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.request_code} • {r.lab_name} — {r.asset_name} (Sisa {r.quantity - r.fulfilled_qty} {r.asset_unit})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Scanned Item Preview Card */}
            {scannedAsset ? (
              <div className="rounded-xl border-2 border-teal-500/30 bg-teal-50/40 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs font-bold text-teal-800 bg-teal-100 px-2 py-0.5 rounded-md">
                      {scannedAsset.code}
                    </span>
                    <h4 className="font-extrabold text-slate-900 text-base mt-1.5">{scannedAsset.name}</h4>
                    <p className="text-xs text-slate-600">
                      {scannedAsset.category} • Lokasi: {scannedAsset.location}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-500 block">Stok Saat Ini</span>
                    <span className="text-2xl font-extrabold text-slate-900">
                      {scannedAsset.stock}{' '}
                      <span className="text-xs font-semibold text-slate-500">{scannedAsset.unit}</span>
                    </span>
                    <div className="mt-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          getStockBadge(scannedAsset).className
                        }`}
                      >
                        {getStockBadge(scannedAsset).label}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-400 text-xs">
                <Package className="w-8 h-8 mx-auto mb-2 opacity-40" />
                Scan barcode/QR barang di atas untuk menampilkan detail barang yang akan dikurangi.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Jumlah Keluar</label>
                <input
                  type="number"
                  min={1}
                  max={scannedAsset ? Math.max(1, scannedAsset.stock) : 999}
                  value={deductQty}
                  onChange={(e) => setDeductQty(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-extrabold text-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tujuan Lab</label>
                <select
                  value={selectedLabId}
                  onChange={(e) => setSelectedLabId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                >
                  <option value="">Umum / Non-Lab</option>
                  {labs.map((lab) => (
                    <option key={lab.id} value={lab.id}>
                      {lab.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Petugas / Penerima</label>
                <input
                  type="text"
                  value={actor}
                  onChange={(e) => setActor(e.target.value)}
                  placeholder="Nama petugas"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Catatan Tambahan</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Diambil untuk praktikum sesi siang"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>

            <button
              type="button"
              disabled={processing || !scannedAsset || scannedAsset.stock < 1}
              onClick={() =>
                executeDeduct({
                  code: scannedAsset.code,
                  qty: deductQty,
                  method: mode === 'camera' ? 'KAMERA_QR' : 'SCANNER_BARCODE',
                  labId: selectedLabId,
                  reqId: selectedRequestId,
                  actorName: actor,
                  noteText: note,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
            >
              <MinusCircle className="w-5 h-5" />
              {processing
                ? 'Memproses Pengurangan Stok...'
                : scannedAsset
                ? `Konfirmasi Kurangi ${deductQty} ${scannedAsset.unit} (${scannedAsset.stock} → ${Math.max(
                    0,
                    scannedAsset.stock - (parseInt(deductQty, 10) || 0)
                  )})`
                : 'Scan Barang Terlebih Dahulu'}
            </button>
          </div>
        </div>

        {/* Right: Live Recent Scan Log */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Log Scan Keluar Terbaru</h3>
              <p className="text-xs text-slate-500">Pembaruan data otomatis hasil scan</p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Real-time
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {recentScans.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                Belum ada riwayat pengurangan via scan hari ini. Coba klik salah satu tombol simulasi scan atau arahkan scanner!
              </div>
            ) : (
              recentScans.map((log) => (
                <div key={log.id} className="p-4 hover:bg-slate-50/60 transition">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                        {log.asset_code}
                      </span>
                      <p className="font-bold text-slate-900 text-sm mt-1">{log.asset_name}</p>
                    </div>
                    <span className="font-mono text-sm font-extrabold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-lg">
                      {log.quantity_change}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                    <span>
                      Stok: <strong className="text-slate-700">{log.stock_before}</strong>
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-400" />
                    <strong className="text-slate-900">{log.stock_after}</strong>
                    {log.lab_name && (
                      <>
                        <span>•</span>
                        <span className="text-violet-700 font-semibold">{log.lab_name}</span>
                      </>
                    )}
                    {log.request_code && (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold">
                        {log.request_code}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {log.scan_method === 'KAMERA_QR' ? 'Kamera QR/Barcode' : 'Scanner Barcode'} • {log.actor}
                    </span>
                    <span>{formatDateTime(log.created_at)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
