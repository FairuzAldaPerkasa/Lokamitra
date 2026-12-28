# LokaMitra

LokaMitra adalah aplikasi web **Store / Merchant Locator** dengan **Frontoffice Peta Interaktif** (`/`) dan panel **Kelola Mitra** (`/kelola`, dengan redirect otomatis dari `/backoffice`) yang terintegrasi dengan **Google Sheet API dua arah (Opsi B)**, dukungan **Custom API override**, **Upload Template `.xlsx`/`.csv`**, serta **Safety Double-Check** sebelum meninggalkan halaman.

## Fitur Utama

- **Frontoffice (`/`)**: Peta MapLibre GL JS, pencarian & filter kategori, deteksi lokasi GPS pengguna, opsi pilih titik awal manual di peta, preview rute di dalam aplikasi (OSRM dengan fallback garis lurus), dan tautan langsung navigasi ke **Google Maps**, **Waze**, dan **Apple Maps**.
- **Kelola Mitra (`/kelola`, redirect dari `/backoffice`)**:
  - Login admin berbasis environment variable (`BACKOFFICE_ADMIN_PASSWORD`).
  - Tambah/Edit/Hapus merchant dengan **Mini-Map Pin Picker** untuk menetapkan `latitude` dan `longitude`.
  - **Tambah Kolom Kustom** dinamis yang ikut terdeteksi oleh diff checker dan tersimpan saat ekspor/push.
  - **Dual Data Source**: API Default dari `.env` atau timpa dengan URL API/Google Sheet milik user.
  - **Upload Template (`.xlsx`/`.csv`)** dengan validasi koordinat & kolom sebelum diterapkan.
  - **Safety Double-Check**: peringatan `beforeunload` dan dialog cek ulang berisi opsi **Simpan & Push ke Sheet**, **Unduh Hasil Modifikasi (`.xlsx`/`.csv`)**, atau **Batalkan Perubahan**.
- **5 Bahasa Populer**: Bahasa Indonesia (`ID`), English (`EN`), Mandarin (`ZH`), Jepang (`JA`), dan Korea (`KO`).

## Menjalankan di Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000` untuk peta publik dan `http://localhost:3000/kelola` untuk Kelola Mitra.
Password default lokal di `.env.local`: `lokamitra-admin-2026`.

## Environment Variables (Lokal & Vercel)

Salin `.env.example` ke `.env.local` (atau atur di Vercel Project Settings):

```env
DEFAULT_SHEET_API_URL="https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec"
BACKOFFICE_ADMIN_PASSWORD="password-admin-kuat"
BACKOFFICE_SESSION_SECRET="secret-acak-minimal-32-karakter"
```

Lihat tab **Panduan Sheet API** di dalam `/kelola` untuk menyalin kode Google Apps Script (`Code.gs`) yang siap dipakai.
