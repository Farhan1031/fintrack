# FinTrack - Aplikasi Manajemen Keuangan

Aplikasi web pencatat pemasukan dan pengeluaran dengan tampilan Glassmorphism.
Tugas Pemrograman Web 2 (Milestone 1 sampai 3).

**Penulis:** Farhan Baihaqi (231011401684)

## Link

| | |
|---|---|
| Hosting | https://farhanbaihaqi.alwaysdata.net |
| Hosting mode demo (tanpa database) | https://farhan1031.github.io/fintrack/ |
| Desain Figma | https://www.figma.com/design/vpI9EnLNd8XiYrxAmQEizo |
| Kode sumber (GitHub) | https://github.com/Farhan1031/fintrack |

Versi hosting di alwaysdata adalah aplikasi lengkap: server Node.js dan database MySQL, dengan login
sungguhan serta aktor Pengguna, Pengamat, dan Admin. Versi GitHub Pages hanya tampilan (mode demo):
data contoh disimpan di browser (localStorage) dan tombol Masuk langsung membuka dashboard.

## Fitur

- Registrasi dan login sungguhan (mode database): kata sandi di-hash dengan scrypt, sesi lewat cookie HttpOnly, setiap akun hanya melihat datanya sendiri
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

HTML5, CSS3, JavaScript (tanpa framework), Chart.js, Node.js, MySQL / MariaDB (driver mysql2).

## Struktur folder

```
├── docs/perancangan.md      Milestone 1: menu, ER-D, wireframe, design system
├── Databases/
│   ├── fintrack.sql         Membuat database, semua tabel, akun demo (Pengguna dan Admin), dan data contoh
│   ├── login.sql            Akun database untuk aplikasi (khusus lokal)
│   ├── data-dummy.sql       (Opsional) Menambah 43 transaksi, 2 dompet, dan 3 kategori ke akun demo
│   └── bersihkan-akun-uji.sql  Menghapus akun sisa pengujian bila npm test berhenti di tengah jalan
├── Server/                  Backend: app.js (API), repo.js (query SQL), auth.js (kata sandi & sesi), env.js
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

### B. Mode database (MySQL / MariaDB)

Prasyarat: Node.js 18 atau lebih baru dan MariaDB (atau MySQL 8). Di Windows, MariaDB bisa dipasang
dengan `winget install MariaDB.Server`; perintah `mariadb` ada di folder `C:\Program Files\MariaDB <versi>\bin`.

1. Buat database lalu isi tabel dan data contohnya:

   ```
   mariadb -u root -e "CREATE DATABASE fintrack CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
   mariadb -u root fintrack < Databases/fintrack.sql
   mariadb -u root < Databases/login.sql
   ```

   Ganti dulu password di `login.sql`. Menjalankan ulang `fintrack.sql` menghapus semua data dan
   mengembalikannya ke data contoh. Bila ingin data contoh yang lebih banyak, jalankan juga
   `mariadb -u root fintrack < Databases/data-dummy.sql`.
2. Salin `.env.example` menjadi `.env`, lalu isi `DB_PASSWORD` sesuai `login.sql`.
3. Jalankan di terminal pada folder proyek:

   ```
   npm install
   npm start
   ```

4. Buka http://localhost:3000, lalu masuk dengan akun demo atau buat akun baru lewat "Daftar sekarang".
   Footer menampilkan "Sumber data: database MySQL" bila koneksi berhasil.

   Akun demo (khusus pengujian):
   - Pengguna: `farhan@mail.com`, kata sandi `fintrack123`
   - Admin: `admin@mail.com`, kata sandi `admin12345` (langsung masuk ke panel Admin)

Pesan penyebab bila database bermasalah ada di terminal tempat `npm start` dijalankan.

### C. Menjalankan pengujian

Saat server mode database sedang berjalan, buka terminal kedua di folder proyek lalu jalankan:

```
npm test
```

Ada 95 pengecekan untuk login dan registrasi, aktor Pengamat, aktor Admin, dan ganti kata sandi.
Pengujian membuat akun sementara berakhiran `@example.test` lalu menghapusnya lagi di akhir,
jadi data demo tidak berubah. Bila pengujian berhenti di tengah jalan, jalankan
`mariadb -u root fintrack < Databases/bersihkan-akun-uji.sql`.

### D. Hosting di alwaysdata (gratis)

1. Di panel alwaysdata, menu **Databases > MySQL**: buat database (misalnya `namaakun_fintrack`) dan
   user databasenya.
2. Buka phpMyAdmin dari panel, pilih database tadi, tab **Import**, lalu impor `Databases/fintrack.sql`.
3. Menu **Remote access > SSH**: aktifkan login SSH, lalu buka SSH dan ambil kode dari GitHub:

   ```
   git clone https://github.com/Farhan1031/fintrack.git
   cd fintrack && npm install --omit=dev
   ```

4. Menu **Web > Sites**: ubah situs bawaan menjadi tipe **Node.js**, isi *Command* `node server.js`
   dan *Working directory* `fintrack`. Pada *Environment*, isi:

   ```
   DB_HOST=mysql-namaakun.alwaysdata.net
   DB_NAME=namaakun_fintrack
   DB_USER=namaakun_fintrack
   DB_PASSWORD=(password user database)
   COOKIE_SECURE=true
   ```

   alwaysdata sendiri mengisi `IP` dan `PORT`, dan server memakainya secara otomatis.
5. Menu **Web > SSL**: pastikan *Force HTTPS* aktif.
6. Untuk memperbarui versi hosting setelah ada perubahan di GitHub: `cd fintrack && git pull`,
   lalu restart situs dari panel.

## Catatan

- Halaman aplikasi dan semua API data hanya bisa dibuka setelah login. Sesi berlaku 7 hari dan
  berakhir saat menekan Keluar. Setelah 5 kali salah kata sandi, login untuk email itu ditunda 15 menit.
- Di komputer sendiri, server hanya menerima koneksi dari 127.0.0.1. Di hosting, alamatnya diambil dari
  variabel `IP`/`HOST`, dan `COOKIE_SECURE=true` membuat cookie sesi hanya dikirim lewat HTTPS.
- Mode demo tanpa server (file atau hosting statis) tidak punya login sungguhan; halaman Masuk langsung
  membuka dashboard dengan data localStorage, dan registrasi tidak tersedia.
- File `.env` berisi password dan tidak boleh di-upload ke GitHub (sudah ada di `.gitignore`).
