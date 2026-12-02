# FinTrack - Aplikasi Manajemen Keuangan

Aplikasi web pencatat pemasukan dan pengeluaran dengan tampilan Glassmorphism.
Tugas Pemrograman Web 2 (Milestone 1 sampai 3).

**Penulis:** Farhan Baihaqi (231011401684)

## Fitur

- Login dengan validasi form (versi demo)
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
│   ├── data-dummy.sql       Data dummy tambahan (opsional)
│   └── login.sql            Akun SQL untuk aplikasi
├── server/                  Backend: app.js (API), repo.js (query SQL), env.js
├── server.js                Titik masuk server
├── assets/ (css, js, img)
├── pages/                   layout, dashboard, transaksi, form, transfer, data-master, laporan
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
   Opsional: jalankan `database/data-dummy.sql` untuk menambah data dummy (transaksi sampai November 2026, dompet dan kategori tambahan, pindah dana). Skrip ini tidak menghapus data yang ada.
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

6. Buka http://localhost:3000. Footer menampilkan "Sumber data: SQL Server" bila koneksi berhasil.

Jika database tidak terhubung, aplikasi tetap berjalan dengan data demo dan footer menampilkan
peringatan. Pesan penyebabnya ada di terminal tempat `npm start` dijalankan.

## Catatan

- Aplikasi belum memiliki autentikasi sungguhan; server hanya menerima koneksi dari komputer sendiri
  (127.0.0.1) dan memakai satu pengguna demo.
- File `.env` berisi password dan tidak boleh di-upload ke GitHub (sudah ada di `.gitignore`).
