/* ==========================================================
   FinTrack - Skrip database SQL Server (T-SQL)
   Cara pakai: buka SSMS, sambungkan ke localhost\SQLEXPRESS,
   buka file ini lewat New Query, lalu klik Execute (F5).
   Skrip aman dijalankan ulang: tabel dihapus dan dibuat ulang
   dengan data contoh yang sama seperti demo aplikasi.
   ========================================================== */

IF DB_ID(N'fintrack') IS NULL
    CREATE DATABASE fintrack;
GO

USE fintrack;
GO

/* ---------- Hapus tabel lama (urutan: anak dulu, induk belakangan) ---------- */
DROP TABLE IF EXISTS dbo.budgets;
DROP TABLE IF EXISTS dbo.transactions;
DROP TABLE IF EXISTS dbo.transfers;
DROP TABLE IF EXISTS dbo.categories;
DROP TABLE IF EXISTS dbo.wallets;
DROP TABLE IF EXISTS dbo.observers;
DROP TABLE IF EXISTS dbo.invitations;
DROP TABLE IF EXISTS dbo.sessions;
DROP TABLE IF EXISTS dbo.default_categories;
DROP TABLE IF EXISTS dbo.users;
GO

/* ---------- Tabel (mengikuti ER-D di docs/perancangan.md) ---------- */
CREATE TABLE dbo.users (
    id             INT IDENTITY(1,1) PRIMARY KEY,
    name           NVARCHAR(100) NOT NULL,
    email          NVARCHAR(150) NOT NULL UNIQUE,
    password_hash  NVARCHAR(255) NOT NULL,   -- format scrypt$N$r$p$salt$hash (lihat server/auth.js)
    role           VARCHAR(10)   NOT NULL CONSTRAINT df_users_role DEFAULT 'member'
                                 CONSTRAINT ck_users_role CHECK (role IN ('admin', 'member')),
    is_active      BIT           NOT NULL CONSTRAINT df_users_is_active DEFAULT 1,
    created_at     DATETIME2     NOT NULL DEFAULT SYSDATETIME()
);

/* Sesi login: yang disimpan hanya SHA-256 dari token di cookie. Waktu dalam UTC. */
CREATE TABLE dbo.sessions (
    token_hash  CHAR(64)   NOT NULL PRIMARY KEY,
    user_id     INT        NOT NULL REFERENCES dbo.users(id),
    expires_at  DATETIME2  NOT NULL,
    created_at  DATETIME2  NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX ix_sessions_user ON dbo.sessions (user_id);

/* Kode undangan Pengamat: sekali pakai, berlaku 24 jam. Waktu dalam UTC. */
CREATE TABLE dbo.invitations (
    id          INT IDENTITY(1,1) PRIMARY KEY,
    owner_id    INT        NOT NULL REFERENCES dbo.users(id),   -- Pengguna pembuat kode
    code        CHAR(8)    NOT NULL CONSTRAINT uq_invitations_code UNIQUE,
    expires_at  DATETIME2  NOT NULL,
    used_by     INT        NULL REFERENCES dbo.users(id),       -- Pengamat pemakai kode
    used_at     DATETIME2  NULL,
    created_at  DATETIME2  NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX ix_invitations_owner ON dbo.invitations (owner_id);

/* Siapa mengamati keuangan siapa (hanya lihat) */
CREATE TABLE dbo.observers (
    observer_id  INT        NOT NULL REFERENCES dbo.users(id),  -- akun yang mengamati
    owner_id     INT        NOT NULL REFERENCES dbo.users(id),  -- akun yang diamati
    created_at   DATETIME2  NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_observers PRIMARY KEY (observer_id, owner_id),
    CONSTRAINT ck_observers_not_self CHECK (observer_id <> owner_id)
);
CREATE INDEX ix_observers_owner ON dbo.observers (owner_id);

/* Kategori bawaan yang disalin ke setiap akun baru saat registrasi (dikelola Admin) */
CREATE TABLE dbo.default_categories (
    id         INT IDENTITY(1,1) PRIMARY KEY,
    name       NVARCHAR(40) NOT NULL UNIQUE,
    type       VARCHAR(7)   NOT NULL CHECK (type IN ('income', 'expense')),
    color      CHAR(7)      NOT NULL DEFAULT '#cbd5e1',
    is_locked  BIT          NOT NULL DEFAULT 0
);

CREATE TABLE dbo.wallets (
    id               INT IDENTITY(1,1) PRIMARY KEY,
    user_id          INT           NOT NULL REFERENCES dbo.users(id),
    name             NVARCHAR(30)  NOT NULL,
    opening_balance  DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
    CONSTRAINT uq_wallets_user_name UNIQUE (user_id, name)
);

CREATE TABLE dbo.categories (
    id         INT IDENTITY(1,1) PRIMARY KEY,
    user_id    INT           NOT NULL REFERENCES dbo.users(id),
    name       NVARCHAR(40)  NOT NULL,
    type       VARCHAR(7)    NOT NULL CHECK (type IN ('income', 'expense')),
    color      CHAR(7)       NOT NULL DEFAULT '#cbd5e1',
    is_locked  BIT           NOT NULL DEFAULT 0,  -- 1 = kategori bawaan, tidak boleh dihapus
    CONSTRAINT uq_categories_user_name UNIQUE (user_id, name)
);

/* Perpindahan dana antar dompet. Bukan pemasukan atau pengeluaran, jadi tidak masuk laporan.
   Biaya admin (fee) dicatat terpisah sebagai transaksi pengeluaran yang menunjuk ke transfer ini. */
CREATE TABLE dbo.transfers (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    user_id         INT           NOT NULL REFERENCES dbo.users(id),
    from_wallet_id  INT           NOT NULL REFERENCES dbo.wallets(id),
    to_wallet_id    INT           NOT NULL REFERENCES dbo.wallets(id),
    amount          DECIMAL(18,2) NOT NULL CHECK (amount > 0),
    fee             DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK (fee >= 0),
    tx_date         DATE          NOT NULL,
    note            NVARCHAR(120) NULL,
    CONSTRAINT ck_transfers_different CHECK (from_wallet_id <> to_wallet_id)
);

CREATE TABLE dbo.transactions (
    id           INT IDENTITY(1,1) PRIMARY KEY,
    user_id      INT           NOT NULL REFERENCES dbo.users(id),
    wallet_id    INT           NOT NULL REFERENCES dbo.wallets(id),
    category_id  INT           NOT NULL REFERENCES dbo.categories(id),
    amount       DECIMAL(18,2) NOT NULL CHECK (amount > 0),
    type         VARCHAR(7)    NOT NULL CHECK (type IN ('income', 'expense')),
    tx_date      DATE          NOT NULL,
    note         NVARCHAR(120) NULL,
    transfer_id  INT           NULL REFERENCES dbo.transfers(id)  -- terisi bila ini biaya admin dari sebuah pindah dana
);
CREATE INDEX ix_transactions_date ON dbo.transactions (tx_date DESC);
CREATE INDEX ix_transactions_category ON dbo.transactions (category_id);

CREATE TABLE dbo.budgets (
    id            INT IDENTITY(1,1) PRIMARY KEY,
    user_id       INT           NOT NULL REFERENCES dbo.users(id),
    category_id   INT           NOT NULL REFERENCES dbo.categories(id),
    limit_amount  DECIMAL(18,2) NOT NULL CHECK (limit_amount > 0),
    month         CHAR(7)       NOT NULL,   -- format YYYY-MM
    CONSTRAINT uq_budgets UNIQUE (user_id, category_id, month)
);
GO

/* ---------- Data contoh ---------- */
/* Akun demo: farhan@mail.com, kata sandi fintrack123 (khusus demo) */
INSERT INTO dbo.users (name, email, password_hash, role)
VALUES (N'Farhan Baihaqi', N'farhan@mail.com',
        N'scrypt$16384$8$1$zSb6NWDzxdWdKw0FI1l+0A==$Skt+5FuL1r2vy34N/JLm530FC+nnZkkwf5KUT4qUtBGYG0zxhaXUhdlhkoXW8BZHKG+cd1jugoJGHznQwr6LkQ==',
        'member');

/* Akun Admin demo: admin@mail.com, kata sandi admin12345 (khusus demo).
   Admin tidak punya data keuangan. */
INSERT INTO dbo.users (name, email, password_hash, role)
VALUES (N'Admin FinTrack', N'admin@mail.com',
        N'scrypt$16384$8$1$kTaFs9O0H1HLo6/6fDZduA==$MWhP25THUCKqd+K2mqZyeWppudnOFd/wR/t7gZRJ3IA02XvsxFBRLgVsgq97Qks3eAEDSeheFV8Jwip3KLYJvw==',
        'admin');

INSERT INTO dbo.default_categories (name, type, color, is_locked) VALUES
    (N'Gaji & Tunjangan', 'income', '#22c55e', 0),
    (N'Proyek Freelance', 'income', '#2dd4bf', 0),
    (N'Makanan & Minuman', 'expense', '#f87171', 0),
    (N'Transportasi & Bensin', 'expense', '#fbbf24', 0),
    (N'Belanja Bulanan', 'expense', '#c084fc', 0),
    (N'Sewa & Tagihan', 'expense', '#60a5fa', 0),
    (N'Hiburan & Liburan', 'expense', '#f472b6', 0),
    (N'Lainnya', 'expense', '#cbd5e1', 1),
    (N'Pemasukan lainnya', 'income', '#a3e635', 1),
    (N'Biaya admin', 'expense', '#94a3b8', 1);

SET IDENTITY_INSERT dbo.wallets ON;
INSERT INTO dbo.wallets (id, user_id, name, opening_balance) VALUES
    (1, 1, N'Dompet tunai', 5000000),
    (2, 1, N'Rekening BCA', 10000000),
    (3, 1, N'GoPay', 4000000);
SET IDENTITY_INSERT dbo.wallets OFF;

SET IDENTITY_INSERT dbo.categories ON;
INSERT INTO dbo.categories (id, user_id, name, type, color, is_locked) VALUES
    (1, 1, N'Gaji & Tunjangan', 'income', '#22c55e', 0),
    (2, 1, N'Proyek Freelance', 'income', '#2dd4bf', 0),
    (3, 1, N'Makanan & Minuman', 'expense', '#f87171', 0),
    (4, 1, N'Transportasi & Bensin', 'expense', '#fbbf24', 0),
    (5, 1, N'Belanja Bulanan', 'expense', '#c084fc', 0),
    (6, 1, N'Sewa & Tagihan', 'expense', '#60a5fa', 0),
    (7, 1, N'Hiburan & Liburan', 'expense', '#f472b6', 0),
    (8, 1, N'Lainnya', 'expense', '#cbd5e1', 1),
    (9, 1, N'Pemasukan lainnya', 'income', '#a3e635', 1),
    (10, 1, N'Biaya admin', 'expense', '#94a3b8', 1);
SET IDENTITY_INSERT dbo.categories OFF;

/* 54 transaksi biasa, Mei - Oktober 2026 (sama dengan mock data di assets/js/store.js).
   Mei sampai September lewat Rekening BCA; Oktober dibagi ke tiga dompet. */
INSERT INTO dbo.transactions (user_id, wallet_id, category_id, amount, type, tx_date, note) VALUES
    (1, 2, 1, 15000000.00, 'income', '2026-05-01', N'Gaji bulanan'),
    (1, 2, 6, 2850000.00, 'expense', '2026-05-02', N'Sewa kos dan internet'),
    (1, 2, 3, 1470000.00, 'expense', '2026-05-03', N'Makan harian dan kopi'),
    (1, 2, 5, 1980000.00, 'expense', '2026-05-05', N'Belanja bulanan supermarket'),
    (1, 2, 3, 1290000.00, 'expense', '2026-05-07', N'Makan bersama keluarga'),
    (1, 2, 4, 1010000.00, 'expense', '2026-05-08', N'Bensin dan parkir'),
    (1, 2, 7, 640000.00, 'expense', '2026-05-09', N'Langganan streaming dan bioskop'),
    (1, 2, 3, 1100000.00, 'expense', '2026-05-11', N'Pesan antar akhir pekan'),
    (1, 2, 2, 2100000.00, 'income', '2026-05-12', N'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-06-01', N'Gaji bulanan'),
    (1, 2, 6, 3260000.00, 'expense', '2026-06-02', N'Sewa kos dan internet'),
    (1, 2, 3, 1680000.00, 'expense', '2026-06-03', N'Makan harian dan kopi'),
    (1, 2, 5, 2260000.00, 'expense', '2026-06-05', N'Belanja bulanan supermarket'),
    (1, 2, 3, 1470000.00, 'expense', '2026-06-07', N'Makan bersama keluarga'),
    (1, 2, 4, 1160000.00, 'expense', '2026-06-08', N'Bensin dan parkir'),
    (1, 2, 7, 740000.00, 'expense', '2026-06-09', N'Langganan streaming dan bioskop'),
    (1, 2, 3, 1260000.00, 'expense', '2026-06-11', N'Pesan antar akhir pekan'),
    (1, 2, 2, 4200000.00, 'income', '2026-06-12', N'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-07-01', N'Gaji bulanan'),
    (1, 2, 6, 3010000.00, 'expense', '2026-07-02', N'Sewa kos dan internet'),
    (1, 2, 3, 1550000.00, 'expense', '2026-07-03', N'Makan harian dan kopi'),
    (1, 2, 5, 2090000.00, 'expense', '2026-07-05', N'Belanja bulanan supermarket'),
    (1, 2, 3, 1360000.00, 'expense', '2026-07-07', N'Makan bersama keluarga'),
    (1, 2, 4, 1070000.00, 'expense', '2026-07-08', N'Bensin dan parkir'),
    (1, 2, 7, 680000.00, 'expense', '2026-07-09', N'Langganan streaming dan bioskop'),
    (1, 2, 3, 1160000.00, 'expense', '2026-07-11', N'Pesan antar akhir pekan'),
    (1, 2, 2, 2800000.00, 'income', '2026-07-12', N'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-08-01', N'Gaji bulanan'),
    (1, 2, 6, 3350000.00, 'expense', '2026-08-02', N'Sewa kos dan internet'),
    (1, 2, 3, 1730000.00, 'expense', '2026-08-03', N'Makan harian dan kopi'),
    (1, 2, 5, 2320000.00, 'expense', '2026-08-05', N'Belanja bulanan supermarket'),
    (1, 2, 3, 1510000.00, 'expense', '2026-08-07', N'Makan bersama keluarga'),
    (1, 2, 4, 1190000.00, 'expense', '2026-08-08', N'Bensin dan parkir'),
    (1, 2, 7, 760000.00, 'expense', '2026-08-09', N'Langganan streaming dan bioskop'),
    (1, 2, 3, 1300000.00, 'expense', '2026-08-11', N'Pesan antar akhir pekan'),
    (1, 2, 2, 4900000.00, 'income', '2026-08-12', N'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-09-01', N'Gaji bulanan'),
    (1, 2, 6, 2950000.00, 'expense', '2026-09-02', N'Sewa kos dan internet'),
    (1, 2, 3, 1520000.00, 'expense', '2026-09-03', N'Makan harian dan kopi'),
    (1, 2, 5, 2040000.00, 'expense', '2026-09-05', N'Belanja bulanan supermarket'),
    (1, 2, 3, 1330000.00, 'expense', '2026-09-07', N'Makan bersama keluarga'),
    (1, 2, 4, 1050000.00, 'expense', '2026-09-08', N'Bensin dan parkir'),
    (1, 2, 7, 670000.00, 'expense', '2026-09-09', N'Langganan streaming dan bioskop'),
    (1, 2, 3, 1140000.00, 'expense', '2026-09-11', N'Pesan antar akhir pekan'),
    (1, 2, 2, 3150000.00, 'income', '2026-09-12', N'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-10-01', N'Gaji bulanan'),
    (1, 2, 6, 3100000.00, 'expense', '2026-10-02', N'Sewa kos dan internet'),
    (1, 3, 3, 1600000.00, 'expense', '2026-10-03', N'Makan harian dan kopi'),
    (1, 2, 5, 2150000.00, 'expense', '2026-10-05', N'Belanja bulanan supermarket'),
    (1, 1, 3, 1400000.00, 'expense', '2026-10-07', N'Makan bersama keluarga'),
    (1, 3, 4, 1100000.00, 'expense', '2026-10-08', N'Bensin dan parkir'),
    (1, 3, 7, 700000.00, 'expense', '2026-10-09', N'Langganan streaming dan bioskop'),
    (1, 1, 3, 1200000.00, 'expense', '2026-10-11', N'Pesan antar akhir pekan'),
    (1, 2, 2, 3500000.00, 'income', '2026-10-12', N'Proyek desain landing page');

/* 2 pindah dana contoh (Oktober 2026):
   1) Setor tunai ke BCA 1.000.000 tanpa biaya
   2) Isi saldo GoPay dari BCA 500.000 dengan biaya admin 2.500 */
INSERT INTO dbo.transfers (user_id, from_wallet_id, to_wallet_id, amount, fee, tx_date, note) VALUES
    (1, 1, 2, 1000000.00, 0.00, '2026-10-10', N'Setor tunai ke BCA'),
    (1, 2, 3, 500000.00, 2500.00, '2026-10-12', N'Isi saldo GoPay');

INSERT INTO dbo.transactions (user_id, wallet_id, category_id, amount, type, tx_date, note, transfer_id) VALUES
    (1, 2, 10, 2500.00, 'expense', '2026-10-12', N'Biaya admin: Isi saldo GoPay', 2);
GO

/* ---------- Pemeriksaan hasil (jalankan setelah skrip selesai) ---------- */
-- 1) Jumlah baris: users 1, wallets 3, categories 10, transactions 55, transfers 2
SELECT (SELECT COUNT(*) FROM dbo.users)        AS users,
       (SELECT COUNT(*) FROM dbo.wallets)      AS wallets,
       (SELECT COUNT(*) FROM dbo.categories)   AS categories,
       (SELECT COUNT(*) FROM dbo.transactions) AS transactions,
       (SELECT COUNT(*) FROM dbo.transfers)    AS transfers;

-- 2) Ringkasan Oktober 2026: pemasukan 18.500.000, pengeluaran 11.252.500 (termasuk biaya admin 2.500)
SELECT SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END) AS pemasukan,
       SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS pengeluaran
FROM dbo.transactions
WHERE tx_date >= '2026-10-01' AND tx_date < '2026-11-01';

-- 3) Saldo per dompet = saldo awal + pemasukan - pengeluaran + dana masuk - dana keluar
SELECT w.name AS dompet,
       w.opening_balance
         + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
                     FROM dbo.transactions t WHERE t.wallet_id = w.id), 0)
         + COALESCE((SELECT SUM(x.amount) FROM dbo.transfers x WHERE x.to_wallet_id = w.id), 0)
         - COALESCE((SELECT SUM(x.amount) FROM dbo.transfers x WHERE x.from_wallet_id = w.id), 0) AS saldo
FROM dbo.wallets w
ORDER BY w.id;
-- hasil yang benar: Dompet tunai 1.400.000 | Rekening BCA 59.947.500 | GoPay 1.100.000

-- 4) Total saldo semua dompet: 62.447.500 (pindah dana tidak mengubah total, hanya biaya admin 2.500 yang mengurangi)
SELECT (SELECT SUM(opening_balance) FROM dbo.wallets)
     + (SELECT SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) FROM dbo.transactions) AS total_saldo;
GO
