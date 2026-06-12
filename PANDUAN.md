# Uang Saya — Panduan Deploy dari HP (versi tanpa folder)

Semua file di sini sengaja diletakkan rata tanpa folder, supaya mudah diunggah dari HP.

## BAGIAN 1 — Unggah ke GitHub
1. Buka repo "Uang-saya" Anda di github.com.
2. Add file -> Upload files (atau link "uploading an existing file").
3. Pilih SEMUA file di paket ini (11 file): App.jsx, main.jsx, storage.js, index.css,
   index.html, vite.config.js, tailwind.config.js, postcss.config.js, package.json,
   icon-192.png, icon-512.png.
   - JANGAN unggah file .zip apa pun.
   - Tidak perlu folder. Semua file rata.
4. Kalau repo sebelumnya sudah ada file lama yang salah susunan, hapus dulu repo lama
   atau timpa — yang penting akhirnya isi repo = 11 file di atas (boleh + PANDUAN.md & .gitignore).
5. Commit changes.

## BAGIAN 2 — Deploy ke Vercel
1. vercel.com -> Sign Up -> Continue with GitHub.
2. Add New -> Project -> Import repo "Uang-saya".
3. Biarkan default (Framework: Vite terdeteksi otomatis). Tap Deploy.
4. Tunggu 1-2 menit -> Visit. Alamat: uang-saya.vercel.app

## BAGIAN 3 — Pasang ke layar HP
- Android (Chrome): titik tiga -> Add to Home screen.
- iPhone (Safari): Share -> Add to Home Screen.

## Catatan
- Data tersimpan di browser HP ini. Backup lewat tab Anggaran -> Cadangan Data -> Ekspor.
- Saldo awal sudah terisi: GoPay 53.058; Bank Jago (Utama 40.388, Cicilan Motor 1.118,
  Sewa Baterai 50.024); BRI 0; OVO 0.
