import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { X, Printer, Download, Copy, Check, QrCode } from 'lucide-react';

export default function BarcodeModal({ asset, onClose }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const barcodeSvgRef = useRef(null);

  useEffect(() => {
    if (!asset) return;

    QRCode.toDataURL(asset.code, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => {});

    if (barcodeSvgRef.current) {
      try {
        JsBarcode(barcodeSvgRef.current, asset.code, {
          format: 'CODE128',
          width: 2,
          height: 64,
          displayValue: true,
          font: 'JetBrains Mono',
          fontSize: 13,
          margin: 8,
          background: '#ffffff',
          lineColor: '#0f172a',
        });
      } catch {
        // fallback if code has non-ascii
      }
    }
  }, [asset]);

  if (!asset) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(asset.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadQR = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR-${asset.code}.png`;
    link.click();
  };

  const handlePrintLabel = () => {
    const svgHtml = barcodeSvgRef.current ? barcodeSvgRef.current.outerHTML : '';
    const win = window.open('', '_blank', 'width=480,height=640');
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Label Aset - ${asset.code}</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #0f172a; }
            .label-card {
              border: 2px solid #0f172a;
              border-radius: 12px;
              padding: 18px;
              max-width: 340px;
              margin: 0 auto;
              text-align: center;
            }
            .brand { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #475569; font-weight: 700; }
            .title { font-size: 16px; font-weight: 700; margin: 6px 0 4px; }
            .meta { font-size: 12px; color: #475569; margin-bottom: 12px; }
            .qr { width: 168px; height: 168px; margin: 0 auto 8px; display: block; }
            .barcode svg { max-width: 100%; height: auto; }
          </style>
        </head>
        <body>
          <div class="label-card">
            <div class="brand">Ruang Aset Laboratorium</div>
            <div class="title">${asset.name}</div>
            <div class="meta">${asset.category} • ${asset.location}</div>
            <img class="qr" src="${qrDataUrl}" alt="QR ${asset.code}" />
            <div class="barcode">${svgHtml}</div>
          </div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-teal-600/10 text-teal-700 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Label QR & Barcode Aset</h3>
              <p className="text-xs text-slate-500">Siap ditempel & di-scan saat barang keluar</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 text-center space-y-4">
          <div>
            <h4 className="font-bold text-lg text-slate-900 leading-snug">{asset.name}</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              {asset.category} • Lokasi: <span className="font-medium text-slate-700">{asset.location}</span>
            </p>
          </div>

          <div className="inline-flex flex-col items-center p-4 rounded-2xl border-2 border-dashed border-slate-200 bg-white">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR ${asset.code}`}
                className="w-44 h-44 object-contain"
              />
            )}
            <div className="mt-2 pt-2 border-t border-slate-100 w-full flex justify-center">
              <svg ref={barcodeSvgRef} className="max-w-full" />
            </div>
          </div>

          <div className="flex items-center justify-center gap-2">
            <span className="font-mono text-xs px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 font-semibold">
              {asset.code}
            </span>
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Tersalin' : 'Salin Kode'}
            </button>
          </div>
        </div>

        <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex items-center gap-2.5">
          <button
            onClick={handleDownloadQR}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-100 transition"
          >
            <Download className="w-4 h-4" />
            Unduh QR
          </button>
          <button
            onClick={handlePrintLabel}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition shadow-xs"
          >
            <Printer className="w-4 h-4" />
            Cetak Label
          </button>
        </div>
      </div>
    </div>
  );
}
