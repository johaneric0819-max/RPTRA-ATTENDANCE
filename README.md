# ABSENSI DIGITAL PJLP RPTRA
**PRESISI · TERINTEGRASI · TRANSPARAN**

Sistem Absensi Digital Pegawai PJLP RPTRA berbasis **Next.js (JavaScript/JSX)**, **PostgreSQL + Prisma ORM**, **QR Code Dinamis**, **Validasi GPS (Haversine Formula)**, **Export Excel (ExcelJS)**, dan **Notifikasi Telegram Bot** secara otomatis.

---

## Struktur Folder Proyek

```text
absensi2/
├── prisma/
│   ├── schema.prisma          # Skema database PostgreSQL (15+ model)
│   └── seed.js                # Seed data awal (Role, RPTRA, User, Jadwal, QR)
├── src/
│   ├── middleware.js          # Proteksi rute Edge (redirect paksa ke /login)
│   ├── lib/
│   │   ├── auth.js            # Manajemen sesi DB, RBAC, rate limiting
│   │   ├── jwt.js             # Verifikasi JWT Edge-compatible (jose)
│   │   ├── crypto.js          # Hash password (bcryptjs), SHA-256, AES-256-GCM
│   │   ├── geo.js             # Haversine Formula & deteksi anomali Fake GPS
│   │   ├── timezone.js        # Utilitas waktu Asia/Jakarta (WIB)
│   │   ├── telegram.js        # Pengiriman & retry Telegram Bot API
│   │   ├── audit.js           # Pencatatan ActivityLog
│   │   ├── constants.js       # Menu sidebar per role & metadata status
│   │   └── prisma.js          # Singleton PrismaClient
│   ├── components/
│   │   ├── AppShell.jsx       # Sidebar responsif, jam WIB real-time, logout
│   │   ├── QrScanner.jsx      # Kamera scanner QR (jsQR) + unggah gambar fallback
│   │   ├── MapPreview.jsx     # Peta lokasi & tautan Google Maps
│   │   └── ToastProvider.jsx  # Notifikasi toast animasi Framer Motion
│   └── app/
│       ├── login/             # Halaman Login (tanpa landing page publik)
│       ├── lupa-password/     # Permintaan reset password
│       ├── reset-password/    # Formulir reset password dengan token
│       ├── (portal)/          # Rute internal terproteksi autentikasi & RBAC
│       │   ├── dashboard/     # Dashboard real-time (auto-refresh & Recharts)
│       │   ├── absensi/       # Halaman scan QR + GPS mobile-first
│       │   ├── pegawai/       # CRUD pegawai PJLP + Import Excel
│       │   ├── monitoring/    # Monitoring absensi + detail GPS + koreksi
│       │   ├── riwayat/       # Kalender & riwayat absensi pribadi
│       │   ├── rptra/         # Manajemen lokasi koordinat & uji radius
│       │   ├── qr-code/       # Generator QR dinamis & mode display cetak
│       │   ├── rekapitulasi/  # Rekap bulanan/tahunan per pegawai
│       │   ├── laporan/       # Pratinjau & export Excel (.xlsx)
│       │   ├── telegram/      # Konfigurasi bot, tes notifikasi & retry log
│       │   ├── pengguna/      # Manajemen akun & pembukaan kunci login
│       │   ├── audit-log/     # Log keamanan & aktivitas sistem
│       │   └── pengaturan/    # Parameter global, jadwal kerja, hari libur
│       └── api/               # Endpoint server-side Next.js App Router
├── ecosystem.config.cjs       # Konfigurasi PM2 produksi
├── nginx.conf.example         # Konfigurasi Nginx reverse proxy + SSL
└── .env.example               # Contoh environment variables
```

---

## Panduan Pembuatan Telegram Bot

1. Buka aplikasi Telegram, cari akun resmi **`@BotFather`**.
2. Kirim perintah `/newbot`, lalu masukkan nama bot (misal: `Absensi PJLP RPTRA Bot`) dan username bot yang berakhiran `bot` (misal: `absensi_pjlp_rptra_bot`).
3. Salin **Bot Token** yang diberikan oleh BotFather, lalu masukkan ke `.env` pada `TELEGRAM_BOT_TOKEN`.
4. Buat grup Telegram admin/monitoring, lalu tambahkan bot tersebut ke dalam grup sebagai anggota/admin.
5. Untuk mendapatkan **Chat ID** grup (biasanya diawali `-100...`), kirim satu pesan di grup lalu buka:
   `https://api.telegram.org/bot<TOKEN_BOT_ANDA>/getUpdates`
   atau gunakan bot `@userinfobot` / `@getidsbot`, kemudian simpan Chat ID ke `TELEGRAM_CHAT_ID` di `.env` atau pada menu **Notifikasi Telegram** / **Lokasi RPTRA**.

---

## Panduan Deployment VPS (Ubuntu 22.04 / 24.04 LTS)

### 1. Instalasi Node.js LTS
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v && npm -v
```

### 2. Instalasi PostgreSQL
```bash
sudo apt-get update
sudo apt-get install -y postgresql postgresql-contrib
sudo systemctl enable --now postgresql
```

### 3. Konfigurasi Database PostgreSQL
```bash
sudo -u postgres psql -c "CREATE USER pjlp_admin WITH PASSWORD 'GANTI_PASSWORD_KUAT';"
sudo -u postgres psql -c "CREATE DATABASE absensi_pjlp OWNER pjlp_admin;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE absensi_pjlp TO pjlp_admin;"
```

### 4. Instalasi Dependency Proyek
```bash
cd /var/www/absensi-pjlp-rptra
npm ci
```

### 5. Konfigurasi `.env`
Salin `.env.example` menjadi `.env` dan isi nilai produksi:
```bash
cp .env.example .env
nano .env
```
Pastikan `AUTH_SECRET` diisi string acak minimal 32 karakter (contoh: `openssl rand -hex 32`), serta `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, dan `NEXT_PUBLIC_APP_URL` menggunakan domain HTTPS agar izin kamera & GPS browser berfungsi penuh.

### 6. Prisma Migration & Seed Awal
```bash
npx prisma generate
npx prisma migrate deploy
# Opsional untuk data awal Role & akun admin pertama:
node prisma/seed.js
```
> **Penting:** Segera ubah password default (`Pjlp2026!`) setelah login pertama kali pada lingkungan produksi.

### 7. Build Aplikasi Next.js
```bash
npm run build
```

### 8. Menjalankan Aplikasi dengan PM2
```bash
sudo npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```
Perintah `pm2 startup` akan memastikan aplikasi otomatis berjalan kembali setelah server restart.

### 9. Konfigurasi Nginx Reverse Proxy
```bash
sudo apt-get install -y nginx
sudo cp nginx.conf.example /etc/nginx/sites-available/absensi-pjlp
sudo sed -i 's/absensi-rptra.domainanda.id/domain-asli-anda.id/g' /etc/nginx/sites-available/absensi-pjlp
sudo ln -s /etc/nginx/sites-available/absensi-pjlp /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 10. Aktivasi HTTPS (SSL Let's Encrypt)
Akses kamera (`getUserMedia`) dan GPS (`Geolocation API`) di smartphone Android/iOS **wajib menggunakan HTTPS**:
```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d domain-asli-anda.id
```

### 11. Backup Database Berkala
Tambahkan cron job harian (`crontab -e`) untuk backup PostgreSQL otomatis:
```cron
0 2 * * * pg_dump -U pjlp_admin -h localhost absensi_pjlp | gzip > /var/backups/absensi_pjlp_$(date +\%F).sql.gz
```

### 12. Monitoring Server
```bash
pm2 status
pm2 logs absensi-pjlp-rptra --lines 100
pm2 monit
```

---

## Panduan Penggunaan Singkat

- **Super Admin (`superadmin`)**: Mengelola seluruh data RPTRA beserta koordinat & radius GPS, membuat/mencetak QR Code dinamis per RPTRA, mengelola akun pegawai & pengelola, mengatur jadwal kerja & hari libur, mengonfigurasi Telegram Bot, melihat Audit Log, dan mengunduh laporan Excel.
- **Admin RPTRA (`admin.kalijodo`)**: Memantau kehadiran pegawai di RPTRA binaan, mencetak QR Code RPTRA, melakukan koreksi absensi beserta alasan wajib, dan mengekspor laporan Excel.
- **Koordinator PJLP (`koordinator.kalijodo`)**: Memantau pegawai yang sudah/belum hadir, keterlambatan, dan rekapitulasi kehadiran.
- **Pegawai PJLP (`ahmad.fauzi`)**: Membuka menu **Absensi Saya** melalui smartphone, memastikan GPS aktif dalam radius RPTRA, memindai QR Code RPTRA untuk Absen Masuk dan Absen Pulang, serta memantau kalender riwayat kehadiran pribadi.
