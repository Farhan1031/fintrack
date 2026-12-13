# FinTrack - Aplikasi Manajemen Keuangan

Aplikasi web pencatat pemasukan dan pengeluaran dengan tampilan Glassmorphism.
Tugas Pemrograman Web 2 (Milestone 1 sampai 3).

**Penulis:** Farhan Baihaqi (231011401684)

## Link

| | |
|---|---|
| Hosting (mode demo) | https://farhan1031.github.io/fintrack/ |
| Desain Figma | https://www.figma.com/design/vpI9EnLNd8XiYrxAmQEizo |
| Kode sumber (GitHub) | https://github.com/Farhan1031/fintrack |

Versi hosting berjalan di GitHub Pages tanpa server, jadi memakai mode demo: data contoh
disimpan di browser (localStorage) dan tombol Masuk langsung membuka dashboard. Login sungguhan,
aktor Pengamat, dan aktor Admin membutuhkan server Node.js + SQL Server (lihat "Mode SQL Server").

## Fitur

- Registrasi dan login sungguhan (mode SQL Server): kata sandi di-hash dengan scrypt, sesi lewat cookie HttpOnly, setiap akun hanya melihat datanya sendiri
- Ganti kata sandi sendiri lewat tautan di bawah nama akun di sidebar (perangkat lain otomatis dikeluarkan)
- Akun baru otomatis mendapat kategori bawaan dan satu dompet "Dompet tunai"
- Pengamat: Pengguna membuat kode undangan (sekali pakai, 24 jam) agar orang lain bisa melihat keuangannya
  dalam mode "Hanya lihat"; kode bisa dimasukkan saat registrasi atau dari menu Pengamat, dan aksesnya
  bisa dihentikan kapan saja. Satu akun bisa mencatat keuangan sendiri sekaligus mengamati orang lain.
- Admin: ringkasan sistem (jumlah akun dan jumlah transaksi per bulan, tanpa nominal uang), kelola pengguna
  (aktifkan/nonaktifkan akun, reset kata sandi dengan kata sandi sementara), dan kategori bawaan untuk akun baru.
  Admin tidak bisa melihat isi keuangan siapa pun.
- Dashboard: kartu ringkasan, grafik tren 6 bulan, grafik pengeluaran per kategori (Chart.js)
- Daftar transaksi: filter, pencarian, pagination, tambah, edit, hapus dengan modal konfirmasi
- Form transaksi dengan validasi JavaScript
- Data master kategori (tambah, edit, hapus)
- Data master dompet (tambah, edit, hapus), saldo terpisah per dompet, dan total saldo semua dompet
- Daftar transaksi bisa difilter per dompet
- Pindah dana antar dompet (misalnya setor tunai ke bank) dengan pilihan tanpa biaya atau ada biaya admin; biaya dicatat sebagai pengeluaran, jumlah yang dipindahkan tidak dihitung sebagai pemasukan atau pengeluaran
- Laporan per kategori dan per bulan, bisa dicetak
- Responsif: sidebar, drawer di tablet, dan bottom bar di mobile

## Teknologi

HTML5, CSS3, JavaScript (tanpa framework), Chart.js, Node.js, SQL Server.

## Struktur folder

```
├── docs/perancangan.md      Milestone 1: menu, ER-D, wireframe, design system
├── database/
│   ├── fintrack.sql         Membuat database, tabel, dan data contoh
│   ├── migrasi-akun.sql     Menambah tabel akun/sesi ke database lama tanpa menghapus data
│   ├── migrasi-pengamat.sql Menambah tabel kode undangan dan pengamat (jalankan setelah migrasi-akun)
│   ├── migrasi-admin.sql    Menambah akun Admin demo (jalankan setelah migrasi-pengamat)
│   ├── bersihkan-akun-uji.sql  Menghapus akun sisa pengujian bila npm test berhenti di tengah jalan
│   └── login.sql            Akun SQL untuk aplikasi
├── server/                  Backend: app.js (API), repo.js (query SQL), auth.js (kata sandi & sesi), env.js
├── server.js                Titik masuk server
├── tests/                   Pengujian API (npm test): login, pengamat, admin, ganti kata sandi
├── assets/ (css, js, img)
├── pages/                   layout, dashboard, transaksi, form, transfer, data-master, laporan, registrasi, pengamat,
│                            admin-ringkasan, admin-pengguna, admin-kategori
└── index.html               Halaman login
```

## Cara menjalankan

### A. Mode demo (tanpa database)

Buka `index.html` di browser, atau gunakan versi yang sudah di-deploy. Data contoh disimpan
di localStorage. Footer halaman menampilkan "Sumber data: demo lokal".

### B. Mode SQL Server

Prasyarat: Node.js 18 atau lebih baru, SQL Server Express, dan SSMS.

1. Di SSMS, jalankan `database/fintrack.sql`, lalu `database/login.sql` (ganti passwordnya dulu).
   Menjalankan ulang `fintrack.sql` mengembalikan semua data ke data contoh.
   Bila database dibuat dengan versi lama (sebelum ada login), cukup jalankan
   `database/migrasi-akun.sql`, `database/migrasi-pengamat.sql`, lalu `database/migrasi-admin.sql`;
   data yang sudah ada tidak dihapus.
2. Aktifkan mode autentikasi campuran: klik kanan server di SSMS, Properties, Security,
   pilih "SQL Server and Windows Authentication mode", lalu restart server.
3. Aktifkan TCP/IP: buka SQL Server Configuration Manager, SQL Server Network Configuration,
   Protocols for SQLEXPRESS, aktifkan TCP/IP. Pada Properties tab IP Addresses, bagian IPAll,
   kosongkan "TCP Dynamic Ports" dan isi "TCP Port" dengan 1433. Restart service
   "SQL Server (SQLEXPRESS)" di SQL Server Services.
4. Salin `.env.example` menjadi `.env`, lalu isi `DB_PASSWORD` sesuai `login.sql`.
5. Jalankan di terminal pada folder proyek:

   ```
   npm install
   npm start
   ```

6. Buka http://localhost:3000, lalu masuk dengan akun demo atau buat akun baru lewat "Daftar sekarang".
   Footer menampilkan "Sumber data: SQL Server" bila koneksi berhasil.

   Akun demo (khusus pengujian):
   - Pengguna: `farhan@mail.com`, kata sandi `fintrack123`
   - Admin: `admin@mail.com`, kata sandi `admin12345` (langsung masuk ke panel Admin)

Pesan penyebab bila database bermasalah ada di terminal tempat `npm start` dijalankan.

### C. Menjalankan pengujian

Saat server mode SQL Server sedang berjalan, buka terminal kedua di folder proyek lalu jalankan:

```
npm test
```

Ada 95 pengecekan untuk login dan registrasi, aktor Pengamat, aktor Admin, dan ganti kata sandi.
Pengujian membuat akun sementara berakhiran `@example.test` lalu menghapusnya lagi di akhir,
jadi data demo tidak berubah. Bila pengujian berhenti di tengah jalan, jalankan
`database/bersihkan-akun-uji.sql` di SSMS.

## Catatan

- Halaman aplikasi dan semua API data hanya bisa dibuka setelah login. Sesi berlaku 7 hari dan
  berakhir saat menekan Keluar. Setelah 5 kali salah kata sandi, login untuk email itu ditunda 15 menit.
- Server hanya menerima koneksi dari komputer sendiri (127.0.0.1). Cookie sesi dikirim lewat HTTP biasa,
  jadi jangan dibuka ke jaringan lain tanpa HTTPS.
- Mode demo tanpa server (file atau hosting statis) tidak punya login sungguhan; halaman Masuk langsung
  membuka dashboard dengan data localStorage, dan registrasi tidak tersedia.
- File `.env` berisi password dan tidak boleh di-upload ke GitHub (sudah ada di `.gitignore`).
