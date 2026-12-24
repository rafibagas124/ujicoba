# RuangAset — Sistem Manajemen Ruang Aset, Permintaan Lab & Scan Barcode/QR

Aplikasi web full-stack (React + Vite + Tailwind CSS + Express + SQLite bawaan Node.js) untuk mengelola database barang di Ruang Aset, pengajuan permintaan barang dari tiap laboratorium, serta pengurangan stok otomatis melalui scan Barcode / QR Code.

## Fitur & 5 Tampilan Terpisah

1. **Katalog Publik (`/`)** — Dapat dilihat oleh semua orang secara real-time: pencarian barang, filter kategori & status stok (Tersedia, Menipis, Habis), tampilan kartu/tabel, preview QR/Barcode, dan pintasan permintaan barang.
2. **Ruang Aset (`/ruang-aset`)** — Input barang baru ke database (kode Barcode/QR otomatis atau kustom), edit & hapus barang, tambah stok masuk (`+Stok`), cetak label QR/Barcode satuan maupun cetak massal semua QR.
3. **Permintaan Lab (`/permintaan-lab`)** — Setiap laboratorium dapat mengajukan permintaan barang ke Ruang Aset, mendaftarkan lab baru, menyetujui/menolak permintaan, serta menautkan langsung ke halaman Scan untuk serah-terima barang.
4. **Scan Barcode / QR (`/scan`)** — Pengurangan stok barang melalui:
   - **Scanner Barcode USB / Input Cepat** (auto-focus + Enter)
   - **Kamera Live HP / Laptop** (mendukung QR Code, Code128, EAN, UPC via `html5-qrcode`)
   - **Simulasi Scan Cepat** untuk uji coba instan
   - Tersedia **Mode Auto Kurangi (-1 Langsung)** dengan suara beep, dan tautan otomatis ke permintaan lab yang disetujui.
5. **Riwayat & Log Transaksi (`/riwayat`)** — Audit lengkap seluruh mutasi stok masuk/keluar via scan lengkap dengan filter dan fitur **Ekspor CSV**.

## Cara Menjalankan

```bash
# Install dependensi (cukup sekali)
npm install

# Mode pengembangan (API + Vite HMR)
npm run dev

# Atau build & jalankan satu server produksi di http://localhost:3001
npm run build
npm start
```

> Database SQLite tersimpan otomatis pada file `ruang_aset.db` di folder proyek dan sudah dilengkapi data contoh awal (5 laboratorium, 8 barang aset, dan 3 permintaan lab).
