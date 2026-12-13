# Perancangan Aplikasi Manajemen Keuangan (Finance Tracking)

**Milestone 1 – Perencanaan Menu & UI Wireframing**

| | |
|---|---|
| Nama | Farhan Baihaqi |
| NIM | 231011401684 |
| Mata Kuliah | Pemrograman Web 2 |
| Tema Desain | Glassmorphism |

---

## 1. Deskripsi Singkat

Aplikasi web untuk mencatat pemasukan dan pengeluaran, mengelompokkannya per kategori dan dompet, menetapkan anggaran bulanan, serta melihat ringkasan keuangan dalam bentuk grafik. Tampilan memakai gaya **Glassmorphism**: kartu semi-transparan dengan efek blur, border tipis putih transparan, dan latar gradien.

Aplikasi memiliki tiga aktor: **Admin**, **Pengguna**, dan **Pengamat** (lihat bagian 2). Setiap Pengguna mengelola keuangan pribadinya sendiri, dan dapat mengizinkan orang lain (Pengamat) untuk melihat keuangannya tanpa bisa mengubahnya.

---

## 2. Aktor dan Use Case

### 2.1 Daftar Aktor

| Aktor | Deskripsi | Contoh |
|---|---|---|
| **Admin** | Pengelola aplikasi. Mengatur akun dan data bawaan, tetapi **tidak dapat melihat isi keuangan** pengguna mana pun. | Pengembang / pengelola sistem |
| **Pengguna** | Pemilik data keuangan. Mencatat dompet, kategori, transaksi, dan pindah dana miliknya sendiri, serta mengundang Pengamat. | Mahasiswa, karyawan, anak yang belajar mengatur uang |
| **Pengamat** | Orang yang diberi akses oleh Pengguna untuk **melihat** dashboard dan laporannya (hanya lihat). | Orang tua, pasangan, konsultan keuangan |

**Satu akun, dua peran.** Aktor adalah *peran*, bukan orang. Setiap akun non-admin (`role = 'member'`) otomatis dapat berperan sebagai **Pengguna** (punya keuangan sendiri) dan sekaligus sebagai **Pengamat** bila ia memasukkan kode undangan dari Pengguna lain. Contoh: seorang ayah mencatat keuangannya sendiri, sekaligus mengamati keuangan anaknya. Orang yang hanya ingin mengamati cukup mendaftar biasa; data keuangannya sendiri akan kosong.

Hak sebagai Pengamat tidak ditentukan oleh kolom `role`, melainkan oleh **relasi** di tabel `observers` (siapa mengamati siapa).

### 2.2 Diagram Use Case

```mermaid
flowchart LR
    Admin(["👤 Admin"])
    Pengguna(["👤 Pengguna"])
    Pengamat(["👤 Pengamat"])

    subgraph FinTrack
        UC01([Login / Logout])
        UC02([Registrasi akun])
        UC04([Kelola dompet])
        UC05([Kelola kategori])
        UC06([Kelola transaksi])
        UC07([Pindah dana])
        UC08([Lihat dashboard & laporan sendiri])
        UC09([Buat kode undangan])
        UC10([Kelola daftar pengamat / hentikan akses])
        UC11([Masukkan kode undangan])
        UC12([Pilih keuangan yang diamati])
        UC13([Lihat dashboard & laporan yang diamati])
        UC14([Berhenti mengamati])
        UC15([Lihat ringkasan sistem])
        UC16([Kelola akun pengguna])
        UC17([Kelola kategori bawaan])
    end

    Pengguna --- UC01
    Pengguna --- UC02
    Pengguna --- UC04
    Pengguna --- UC05
    Pengguna --- UC06
    Pengguna --- UC07
    Pengguna --- UC08
    Pengguna --- UC09
    Pengguna --- UC10

    Pengamat --- UC01
    Pengamat --- UC02
    Pengamat --- UC11
    Pengamat --- UC12
    Pengamat --- UC13
    Pengamat --- UC14

    UC15 --- Admin
    UC16 --- Admin
    UC17 --- Admin
    UC01 --- Admin
```

### 2.3 Daftar Use Case

| ID | Use Case | Aktor | Keterangan |
|---|---|---|---|
| UC-01 | Login / Logout | Semua | Masuk dengan email dan kata sandi; akun yang dinonaktifkan Admin tidak bisa masuk |
| UC-02 | Registrasi akun | Pengguna, Pengamat | Isi nama, email, kata sandi. Kolom **kode undangan bersifat opsional**; bila diisi dan valid, akun langsung terhubung sebagai Pengamat |
| UC-04 | Kelola dompet | Pengguna | Tambah, edit, hapus dompet beserta saldo awal |
| UC-05 | Kelola kategori | Pengguna | Tambah, edit, hapus kategori pemasukan/pengeluaran |
| UC-06 | Kelola transaksi | Pengguna | Tambah, edit, hapus, dan filter transaksi |
| UC-07 | Pindah dana | Pengguna | Memindahkan uang antar dompet, dengan atau tanpa biaya admin |
| UC-08 | Lihat dashboard & laporan sendiri | Pengguna | Ringkasan saldo, grafik, rekap per kategori/bulan, cetak |
| UC-09 | Buat kode undangan | Pengguna | Sistem membuat kode acak sekali pakai yang berlaku 24 jam |
| UC-10 | Kelola daftar pengamat | Pengguna | Melihat siapa saja yang mengamati, lalu **hentikan akses** kapan saja |
| UC-11 | Masukkan kode undangan | Pengamat | Untuk akun yang sudah terdaftar, lewat menu "Undangan" |
| UC-12 | Pilih keuangan yang diamati | Pengamat | Lewat pemilih di navbar: "Keuangan saya" atau nama pemilik di bawah "Yang saya amati" |
| UC-13 | Lihat dashboard & laporan yang diamati | Pengamat | Mode **Hanya lihat**: tombol tambah/edit/hapus disembunyikan dan ditolak server |
| UC-14 | Berhenti mengamati | Pengamat | Pengamat memutus sendiri hubungannya dengan Pengguna |
| UC-15 | Lihat ringkasan sistem | Admin | Jumlah akun, akun aktif, jumlah transaksi per bulan (angka agregat, tanpa detail keuangan) |
| UC-16 | Kelola akun pengguna | Admin | Melihat daftar akun, menonaktifkan/mengaktifkan, mereset kata sandi |
| UC-17 | Kelola kategori bawaan | Admin | Daftar kategori yang otomatis disalin ke setiap akun baru saat registrasi |

> UC-03 sengaja digabung ke UC-01 (Login / Logout).

### 2.4 Matriks Hak Akses

| Data / Aksi | Admin | Pengguna (data sendiri) | Pengamat (data yang diamati) | Akun lain tanpa hubungan |
|---|---|---|---|---|
| Lihat dashboard & laporan | ✗ | ✓ | ✓ | ✗ |
| Lihat daftar transaksi, dompet, kategori | ✗ | ✓ | ✓ | ✗ |
| Tambah / edit / hapus data keuangan | ✗ | ✓ | ✗ | ✗ |
| Buat kode undangan & hentikan akses pengamat | ✗ | ✓ | ✗ | ✗ |
| Kelola akun pengguna | ✓ | ✗ | ✗ | ✗ |
| Kelola kategori bawaan | ✓ | ✗ | ✗ | ✗ |
| Lihat ringkasan sistem (agregat) | ✓ | ✗ | ✗ | ✗ |

### 2.5 Alur Kode Undangan

```mermaid
sequenceDiagram
    actor P as Pengguna (Budi)
    participant S as Server FinTrack
    actor A as Pengamat (Ayah)

    P->>S: Buat kode undangan
    S-->>P: Kode FT-7K2M9Q (berlaku 24 jam, sekali pakai)
    P-->>A: Kirim kode (WA / lisan)
    alt Belum punya akun
        A->>S: Registrasi + isi kode undangan
    else Sudah punya akun
        A->>S: Menu Undangan → masukkan kode
    end
    S->>S: Cek kode ada, belum kedaluwarsa, belum dipakai, bukan kode milik sendiri
    S->>S: Simpan observers(observer = Ayah, owner = Budi), tandai kode terpakai
    S-->>A: "Sekarang Anda dapat melihat keuangan Budi"
    A->>S: Pilih "Budi" di navbar → buka laporan
    S-->>A: Data Budi (hanya lihat)
    P->>S: Hentikan akses Ayah
    S->>S: Hapus baris observers
```

**Aturan validasi kode undangan**

- Kode 8 karakter acak (huruf besar dan angka, tanpa karakter yang mirip: `0/O` dan `1/I/L`), disimpan unik, ditampilkan dalam bentuk `K7M2-QX9P`. Membuat kode baru otomatis membatalkan kode lama yang belum terpakai.
- Ditolak bila: tidak ditemukan, sudah lewat 24 jam, sudah dipakai, milik akun itu sendiri, atau hubungan yang sama sudah ada.
- Satu Pengguna boleh punya banyak Pengamat, dan satu Pengamat boleh mengamati banyak Pengguna.

**Aturan keamanan di server**

- Identitas akun yang login selalu diambil dari **sesi di server**, tidak pernah dari data yang dikirim browser.
- Data orang lain hanya bisa dibaca lewat `GET /api/bootstrap?owner=5`. Server memeriksa bahwa baris `observers (observer_id = saya, owner_id = 5)` memang ada dan pemiliknya aktif. Bila tidak, permintaan ditolak (`403`).
- Semua permintaan pengubah data (`POST`, `PUT`, `DELETE`) **selalu** berlaku untuk data milik akun yang login, sehingga Pengamat tidak punya jalan untuk mengubah data orang yang diamati. Tampilan juga menyembunyikan tombol ubah dan menolak penyimpanan di mode Hanya lihat.
- Percobaan kode undangan yang salah dibatasi 10 kali per 15 menit.
- Kata sandi disimpan sebagai hash, tidak pernah dalam bentuk teks asli.

---

## 3. Hirarki Menu (Sidebar)

```
Halaman awal (tanpa login)
├── Login
└── Registrasi (kode undangan opsional)

Sidebar – akun member (Pengguna / Pengamat)
├── [Navbar] Pemilih konteks: Keuangan saya ▾ / Yang saya amati: Budi, Sari
├── Dashboard
├── Transaksi
│   ├── Daftar Transaksi
│   ├── Tambah Transaksi        (disembunyikan saat mode Hanya lihat)
│   └── Pindah Dana             (disembunyikan saat mode Hanya lihat)
├── Laporan (tab: Per Kategori, Per Bulan)
├── Data Master (tab Kategori dan tab Dompet)
├── Pengamat
│   ├── Undang pengamat         (buat kode, daftar pengamat, hentikan akses)
│   └── Yang saya amati         (masukkan kode undangan, berhenti mengamati)
└── Keluar

Sidebar – akun Admin
├── Ringkasan Sistem
├── Kelola Pengguna
├── Kategori Bawaan
└── Keluar
```

| Menu | Aktor | Jenis Halaman | Fungsi Utama |
|---|---|---|---|
| Login | Semua | Form | Masuk dengan email dan kata sandi |
| Registrasi | Pengguna, Pengamat | Form | Membuat akun baru, dengan kolom kode undangan opsional |
| Dashboard | Pengguna, Pengamat | Ringkasan | Saldo total, pemasukan vs pengeluaran, grafik tren, transaksi terbaru |
| Daftar Transaksi | Pengguna, Pengamat | Tabel | Melihat dan memfilter transaksi; edit dan hapus hanya untuk data sendiri |
| Tambah Transaksi | Pengguna | Form | Input dan edit transaksi dengan validasi |
| Pindah Dana | Pengguna | Form + tabel | Memindahkan uang antar dompet dengan pilihan biaya admin, disertai riwayat dan hapus |
| Laporan | Pengguna, Pengamat | Detail / cetak | Rekap per kategori dan per bulan, bisa dicetak |
| Data Master: Kategori | Pengguna, Pengamat | Tabel + modal | CRUD kategori pemasukan/pengeluaran (Pengamat hanya lihat) |
| Data Master: Dompet | Pengguna, Pengamat | Tabel + modal | CRUD dompet dengan saldo awal dan saldo saat ini (Pengamat hanya lihat) |
| Pengamat: Undang pengamat | Pengguna | Kartu + tabel | Buat kode undangan, lihat daftar pengamat, tombol "Hentikan akses" |
| Pengamat: Yang saya amati | Pengamat | Form + tabel | Masukkan kode undangan, daftar orang yang diamati, tombol "Berhenti mengamati" |
| Ringkasan Sistem | Admin | Ringkasan | Jumlah akun, akun aktif, jumlah transaksi per bulan |
| Kelola Pengguna | Admin | Tabel + modal | Daftar akun, aktifkan/nonaktifkan, reset kata sandi |
| Kategori Bawaan | Admin | Tabel + modal | CRUD kategori yang disalin ke akun baru |
| Keluar | Semua | Aksi | Mengakhiri sesi dan kembali ke halaman login |

**Mode Hanya lihat:** saat pemilih konteks berisi nama orang lain, tampil label **"Hanya lihat – keuangan Budi"** di bagian atas halaman, dan semua tombol tambah/edit/hapus disembunyikan.

**Navigasi responsif:** sidebar tetap di desktop, berubah menjadi drawer (toggle) di tablet, dan bottom bar di mobile.

> Catatan: rancangan awal juga memuat menu Anggaran dan Pengaturan. Keduanya ditunda agar cakupan sesuai waktu pengerjaan, dan bisa ditambahkan pada pengembangan berikutnya.

---

## 4. ER-D (Entity Relationship Diagram)

```mermaid
erDiagram
    USER ||--o{ WALLET : memiliki
    USER ||--o{ CATEGORY : membuat
    USER ||--o{ TRANSACTION : mencatat
    USER ||--o{ BUDGET : menetapkan
    USER ||--o{ TRANSFER : memindahkan
    USER ||--o{ INVITATION : "membuat kode"
    USER |o--o{ INVITATION : "memakai kode"
    USER ||--o{ OBSERVER : "diamati (owner)"
    USER ||--o{ OBSERVER : "mengamati (observer)"
    WALLET ||--o{ TRANSFER : "dana keluar"
    WALLET ||--o{ TRANSFER : "dana masuk"
    TRANSFER ||--o| TRANSACTION : "biaya admin"
    WALLET ||--o{ TRANSACTION : "tempat transaksi"
    CATEGORY ||--o{ TRANSACTION : mengelompokkan
    CATEGORY ||--o{ BUDGET : dibatasi

    USER {
        int id PK
        string name
        string email
        string password_hash
        string role "admin / member"
        bool is_active
        datetime created_at
    }
    INVITATION {
        int id PK
        int owner_id FK "Pengguna pembuat kode"
        string code "unik, 8 karakter"
        datetime expires_at
        int used_by FK "Pengamat pemakai, null bila belum dipakai"
        datetime used_at
    }
    OBSERVER {
        int observer_id PK, FK "akun yang mengamati"
        int owner_id PK, FK "akun yang diamati"
        datetime created_at
    }
    DEFAULT_CATEGORY {
        int id PK
        string name
        string type "income / expense"
        string color
        bool is_locked
    }
    WALLET {
        int id PK
        int user_id FK
        string name
        decimal opening_balance
    }
    CATEGORY {
        int id PK
        int user_id FK
        string name
        string type "income / expense"
        string color
        bool is_locked
    }
    TRANSACTION {
        int id PK
        int user_id FK
        int wallet_id FK
        int category_id FK
        decimal amount
        string type "income / expense"
        date date
        string note
        int transfer_id FK "terisi bila biaya admin pindah dana"
    }
    TRANSFER {
        int id PK
        int user_id FK
        int from_wallet_id FK
        int to_wallet_id FK
        decimal amount
        decimal fee
        date tx_date
        string note
    }
    BUDGET {
        int id PK
        int user_id FK
        int category_id FK
        decimal limit_amount
        string month
    }
```

**Keterangan relasi**

- Satu `USER` memiliki banyak `WALLET`, `CATEGORY`, `TRANSACTION`, dan `BUDGET`.
- Setiap `TRANSACTION` terhubung ke tepat satu `WALLET` dan satu `CATEGORY`.
- Setiap `BUDGET` terhubung ke satu `CATEGORY` (hanya kategori bertipe *expense*).
- `OBSERVER` adalah relasi **banyak-ke-banyak** antar `USER`: satu Pengguna bisa diamati banyak Pengamat, dan satu Pengamat bisa mengamati banyak Pengguna. Kunci utamanya gabungan `(observer_id, owner_id)` sehingga hubungan yang sama tidak bisa tercatat dua kali, dan `observer_id` tidak boleh sama dengan `owner_id`.
- `INVITATION` dibuat oleh satu Pengguna (`owner_id`) dan dipakai paling banyak satu kali (`used_by`). Setelah dipakai, terbentuk satu baris `OBSERVER`.
- `DEFAULT_CATEGORY` tidak terhubung ke `USER`; isinya dikelola Admin dan **disalin** ke tabel `CATEGORY` milik akun baru saat registrasi.
- Akun dengan `role = 'admin'` tidak memiliki data keuangan dan tidak dapat menjadi Pengamat.

> Entitas yang sudah diimplementasikan adalah `USER` (registrasi, login, dan sesi; tabel pendukung `sessions` dan `default_categories`), `CATEGORY`, `WALLET`, `TRANSACTION`, dan `TRANSFER`. Saldo setiap dompet dihitung dari `opening_balance`, ditambah pemasukan dan dana masuk, dikurangi pengeluaran dan dana keluar, sedangkan total saldo adalah jumlah saldo semua dompet. Pindah dana tidak dihitung sebagai pemasukan atau pengeluaran; hanya biaya admin yang dicatat sebagai transaksi pengeluaran (kategori Biaya admin) dan ditautkan lewat `transfer_id`. Fitur Pengamat (`INVITATION` dan `OBSERVER`) sudah diimplementasikan. Halaman Admin juga sudah dibuat: Ringkasan Sistem (hanya jumlah akun dan jumlah transaksi, tanpa nominal uang), Kelola Pengguna (aktifkan/nonaktifkan dan reset kata sandi akun `member`; akun yang dinonaktifkan langsung keluar dari semua perangkat), dan Kategori Bawaan (tambah, edit, hapus; tiga kategori yang dipakai aplikasi dikunci). Reset kata sandi membuat kata sandi sementara acak yang hanya ditampilkan sekali kepada Admin; yang disimpan tetap hash-nya. Setiap akun (Admin maupun member) bisa mengganti kata sandinya sendiri lewat tautan "Ganti kata sandi" di bawah nama akun di sidebar: kata sandi saat ini wajib benar (salah 5 kali ditunda 15 menit), kata sandi baru mengikuti aturan registrasi, lalu sesi di perangkat lain diakhiri. Akun Admin dibuat oleh skrip database `fintrack.sql` (tidak bisa lewat registrasi), dan server memisahkan halaman: Admin hanya bisa membuka halaman `admin-*.html` dan rute `/api/admin/...`, sedangkan akun member tidak bisa membuka keduanya. `BUDGET` masih berupa rancangan untuk tahap berikutnya.

---

## 5. User Flow

```mermaid
flowchart TD
    S[Halaman awal] --> A[Login]
    S --> R[Registrasi]
    R --> RK{Kode undangan diisi?}
    RK -->|Tidak| A
    RK -->|Ya, valid| RO[Terhubung sebagai Pengamat] --> A
    RK -->|Ya, tidak valid| R
    A --> Q{Role akun?}
    Q -->|admin| AD[Ringkasan Sistem]
    AD --> AU[Kelola Pengguna: aktif/nonaktif, reset sandi]
    AD --> AK[Kategori Bawaan: tambah, edit, hapus]
    AD --> O[Logout]
    Q -->|member| B[Dashboard]

    B --> X{Pemilih konteks}
    X -->|Keuangan saya| B
    X -->|Yang saya amati| V[Dashboard & Laporan orang lain - Hanya lihat]
    V --> X

    B --> C[Daftar Transaksi]
    B --> E[Laporan]
    B --> F[Data Master]
    C --> G[Tambah Transaksi]
    C --> H[Edit Transaksi]
    C --> I{Hapus?}
    I -->|Ya| J[Modal Konfirmasi]
    I -->|Batal| C
    J --> C
    G --> K{Validasi Form}
    H --> K
    K -->|Valid| C
    K -->|Tidak valid| G
    F --> L[Kategori: tambah, edit, hapus]
    F --> M[Dompet: tambah, edit, hapus, lihat saldo]
    B --> P[Pindah Dana: pilih dompet, jumlah, ada/tanpa biaya admin]
    E --> N[Cetak Laporan]

    B --> PG[Pengamat]
    PG --> PU[Undang pengamat: buat kode, hentikan akses]
    PG --> PA[Yang saya amati: masukkan kode, berhenti mengamati]
    B --> O
```

---

## 6. UI Wireframing

Wireframe *low-fidelity* (hitam-putih, ukuran desktop 1280 × 820) untuk setiap halaman. Kotak abu-abu menandai teks atau data, kotak bersilang menandai grafik, dan teks biru bertanda ※ adalah catatan perilaku. Gambar SVG dibuat oleh skrip `docs/wireframe/buat-wireframe.js` (`node docs/wireframe/buat-wireframe.js`), sehingga mudah diperbarui bila tata letak berubah.

**Semua aktor**

| Halaman | Wireframe |
|---|---|
| Login | ![Wireframe Login](../assets/img/wireframe-login.svg) |
| Registrasi (kode undangan opsional) | ![Wireframe Registrasi](../assets/img/wireframe-registrasi.svg) |

**Pengguna**

| Halaman | Wireframe |
|---|---|
| Dashboard | ![Wireframe Dashboard](../assets/img/wireframe-dashboard.svg) |
| Daftar Transaksi | ![Wireframe Transaksi](../assets/img/wireframe-transaksi.svg) |
| Form Transaksi | ![Wireframe Form](../assets/img/wireframe-form.svg) |
| Pindah Dana | ![Wireframe Pindah Dana](../assets/img/wireframe-transfer.svg) |
| Data Master (Kategori) | ![Wireframe Data Master](../assets/img/wireframe-master.svg) |
| Modal Konfirmasi Hapus | ![Wireframe Modal Hapus](../assets/img/wireframe-modal-hapus.svg) |
| Laporan | ![Wireframe Laporan](../assets/img/wireframe-laporan.svg) |
| Pengamat (undang & masukkan kode) | ![Wireframe Pengamat](../assets/img/wireframe-pengamat.svg) |

**Pengamat**

| Halaman | Wireframe |
|---|---|
| Mode Hanya lihat (contoh: Dashboard milik Budi) | ![Wireframe Hanya lihat](../assets/img/wireframe-hanya-lihat.svg) |

**Admin**

| Halaman | Wireframe |
|---|---|
| Ringkasan Sistem | ![Wireframe Admin Ringkasan](../assets/img/wireframe-admin-ringkasan.svg) |
| Kelola Pengguna | ![Wireframe Admin Pengguna](../assets/img/wireframe-admin-pengguna.svg) |
| Kategori Bawaan | ![Wireframe Admin Kategori](../assets/img/wireframe-admin-kategori.svg) |

---

## 7. Design System

**Link Figma:** https://www.figma.com/design/vpI9EnLNd8XiYrxAmQEizo (halaman "Design System" berisi warna, tipografi, efek kaca, dan komponen; halaman "HiFi - Halaman FinTrack" berisi semua halaman aplikasi, dikelompokkan per aktor)

> Nilai di bawah dipakai langsung sebagai variabel CSS di `assets/css/style.css`, sehingga tampilan semua halaman konsisten.

### 7.1 Color Palette

| Peran | Nama | HEX |
|---|---|---|
| Latar gradien (awal) | Indigo | `#4F46E5` |
| Latar gradien (akhir) | Teal | `#0D9488` |
| Aksen utama | Violet | `#7C3AED` |
| Pemasukan | Hijau | `#22C55E` |
| Pengeluaran | Koral | `#F87171` |
| Peringatan | Amber | `#F59E0B` |
| Teks utama | Putih | `#FFFFFF` |
| Teks sekunder | Putih 70% | `rgba(255,255,255,0.7)` |
| Permukaan kaca | Putih 15% | `rgba(255,255,255,0.15)` |
| Border kaca | Putih 25% | `rgba(255,255,255,0.25)` |

### 7.2 Efek Glassmorphism

| Properti | Nilai |
|---|---|
| Background | `rgba(255,255,255,0.15)` |
| Backdrop filter | `blur(16px)` |
| Border | `1px solid rgba(255,255,255,0.25)` |
| Border radius | `16px` |
| Shadow | `0 8px 32px rgba(0,0,0,0.15)` |

### 7.3 Typography

| Style | Font | Ukuran | Weight |
|---|---|---|---|
| Heading 1 | Poppins | 32px | 700 |
| Heading 2 | Poppins | 24px | 600 |
| Heading 3 | Poppins | 18px | 600 |
| Body | Inter | 16px | 400 |
| Body kecil / caption | Inter | 14px | 400 |
| Angka saldo (display) | Poppins | 40px | 700 |

### 7.4 Komponen Reusable (Variants)

| Komponen | Varian |
|---|---|
| Button | Primary, Ghost, Danger |
| Form Input | Default, Focus, Error, Disabled |
| Card | Stat (angka ringkasan), Chart, List |
| Badge transaksi | Income (hijau), Expense (koral) |
| Badge mode | Hanya lihat (amber) |
| Modal | Konfirmasi hapus, Form |
| Sidebar item | Default, Hover, Active |
| Pemilih konteks (navbar) | Keuangan saya, Yang saya amati |

### 7.5 High-Fidelity Design

Gambar di bawah adalah screenshot halaman asli FinTrack (1440×900 untuk desktop, 390×844 untuk HP) dengan data akun demo. Warna, font, dan komponennya mengikuti design system di bagian 7.1–7.4. Screenshot diambil otomatis oleh skrip `docs/hifi/ambil-screenshot.js` (cara pakai ada di komentar awal skrip), jadi bisa diambil ulang kalau tampilan berubah.

| Aktor | Halaman | Preview |
|---|---|---|
| Semua aktor | Login | ![Login HiFi](../assets/img/hifi-login.png) |
| Pengguna | Dashboard | ![Dashboard HiFi](../assets/img/hifi-dashboard.png) |
| Pengguna | Dashboard (HP) | ![Dashboard HP HiFi](../assets/img/hifi-dashboard-mobile.png) |
| Pengguna | Daftar Transaksi | ![Transaksi HiFi](../assets/img/hifi-transaksi.png) |
| Pengguna | Data Master | ![Data Master HiFi](../assets/img/hifi-master.png) |
| Pengguna | Laporan | ![Laporan HiFi](../assets/img/hifi-laporan.png) |
| Admin | Ringkasan Sistem | ![Admin Ringkasan HiFi](../assets/img/hifi-admin-ringkasan.png) |
| Admin | Kelola Pengguna | ![Admin Pengguna HiFi](../assets/img/hifi-admin-pengguna.png) |

---

## 8. Struktur Folder Proyek

```
├── docs/
│   ├── perancangan.md
│   ├── wireframe/buat-wireframe.js   (pembuat gambar wireframe SVG)
│   └── hifi/ambil-screenshot.js      (pengambil screenshot High-Fidelity)
├── tests/                     (pengujian API, dijalankan dengan npm test)
├── assets/
│   ├── css/
│   ├── js/
│   └── img/
├── pages/
│   ├── layout.html
│   ├── dashboard.html
│   ├── transaksi.html
│   ├── transfer.html
│   ├── form.html
│   ├── data-master.html
│   ├── laporan.html
│   ├── registrasi.html
│   ├── pengamat.html
│   ├── admin-ringkasan.html   (Admin: ringkasan sistem)
│   ├── admin-pengguna.html    (Admin: kelola pengguna)
│   └── admin-kategori.html    (Admin: kategori bawaan)
└── index.html                 (login)
```
