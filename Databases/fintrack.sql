/* ==========================================================
   FinTrack - Skrip database MySQL / MariaDB
   Cara pakai:
   - Lokal  : mariadb -u root fintrack < Databases/fintrack.sql
              (buat dulu databasenya: CREATE DATABASE fintrack CHARACTER SET utf8mb4;)
   - Hosting: buka phpMyAdmin, pilih database Anda, tab Import, pilih file ini.
   Skrip aman dijalankan ulang: tabel dihapus dan dibuat ulang
   dengan data contoh yang sama seperti demo aplikasi.
   Skrip tidak membuat database sendiri, karena di hosting nama database
   ditentukan oleh penyedia (misalnya namaakun_fintrack).
   ========================================================== */

SET NAMES utf8mb4;
SET time_zone = '+00:00';

/* ---------- Hapus tabel lama ---------- */
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS budgets, transactions, transfers, categories, wallets,
                     observers, invitations, sessions, default_categories, users;
SET FOREIGN_KEY_CHECKS = 1;

/* ---------- Tabel (mengikuti ER-D di docs/perancangan.md) ---------- */
CREATE TABLE users (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    name           VARCHAR(100) NOT NULL,
    email          VARCHAR(150) NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL,   -- format scrypt$N$r$p$salt$hash (lihat Server/auth.js)
    role           VARCHAR(10)  NOT NULL DEFAULT 'member',
    is_active      TINYINT(1)   NOT NULL DEFAULT 1,
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_users_role CHECK (role IN ('admin', 'member'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

/* Sesi login: yang disimpan hanya SHA-256 dari token di cookie. Waktu dalam UTC. */
CREATE TABLE sessions (
    token_hash  CHAR(64)  NOT NULL PRIMARY KEY,
    user_id     INT       NOT NULL,
    expires_at  DATETIME  NOT NULL,
    created_at  DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

/* Kode undangan Pengamat: sekali pakai, berlaku 24 jam. Waktu dalam UTC. */
CREATE TABLE invitations (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    owner_id    INT       NOT NULL,   -- Pengguna pembuat kode
    code        CHAR(8)   NOT NULL,
    expires_at  DATETIME  NOT NULL,
    used_by     INT       NULL,       -- Pengamat pemakai kode
    used_at     DATETIME  NULL,
    created_at  DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_invitations_code UNIQUE (code),
    CONSTRAINT fk_invitations_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT fk_invitations_used_by FOREIGN KEY (used_by) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

/* Siapa mengamati keuangan siapa (hanya lihat) */
CREATE TABLE observers (
    observer_id  INT       NOT NULL,  -- akun yang mengamati
    owner_id     INT       NOT NULL,  -- akun yang diamati
    created_at   DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (observer_id, owner_id),
    CONSTRAINT ck_observers_not_self CHECK (observer_id <> owner_id),
    CONSTRAINT fk_observers_observer FOREIGN KEY (observer_id) REFERENCES users (id),
    CONSTRAINT fk_observers_owner FOREIGN KEY (owner_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

/* Kategori bawaan yang disalin ke setiap akun baru saat registrasi (dikelola Admin) */
CREATE TABLE default_categories (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    name       VARCHAR(40) NOT NULL UNIQUE,
    type       VARCHAR(7)  NOT NULL,
    color      CHAR(7)     NOT NULL DEFAULT '#cbd5e1',
    is_locked  TINYINT(1)  NOT NULL DEFAULT 0,
    CONSTRAINT ck_default_categories_type CHECK (type IN ('income', 'expense'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE wallets (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    user_id          INT           NOT NULL,
    name             VARCHAR(30)   NOT NULL,
    opening_balance  DECIMAL(18,2) NOT NULL DEFAULT 0,
    CONSTRAINT uq_wallets_user_name UNIQUE (user_id, name),
    CONSTRAINT ck_wallets_opening CHECK (opening_balance >= 0),
    CONSTRAINT fk_wallets_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE categories (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT          NOT NULL,
    name       VARCHAR(40)  NOT NULL,
    type       VARCHAR(7)   NOT NULL,
    color      CHAR(7)      NOT NULL DEFAULT '#cbd5e1',
    is_locked  TINYINT(1)   NOT NULL DEFAULT 0,  -- 1 = kategori bawaan, tidak boleh dihapus
    CONSTRAINT uq_categories_user_name UNIQUE (user_id, name),
    CONSTRAINT ck_categories_type CHECK (type IN ('income', 'expense')),
    CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

/* Perpindahan dana antar dompet. Bukan pemasukan atau pengeluaran, jadi tidak masuk laporan.
   Biaya admin (fee) dicatat terpisah sebagai transaksi pengeluaran yang menunjuk ke transfer ini. */
CREATE TABLE transfers (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT           NOT NULL,
    from_wallet_id  INT           NOT NULL,
    to_wallet_id    INT           NOT NULL,
    amount          DECIMAL(18,2) NOT NULL,
    fee             DECIMAL(18,2) NOT NULL DEFAULT 0,
    tx_date         DATE          NOT NULL,
    note            VARCHAR(120)  NULL,
    CONSTRAINT ck_transfers_amount CHECK (amount > 0),
    CONSTRAINT ck_transfers_fee CHECK (fee >= 0),
    CONSTRAINT ck_transfers_different CHECK (from_wallet_id <> to_wallet_id),
    CONSTRAINT fk_transfers_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_transfers_from FOREIGN KEY (from_wallet_id) REFERENCES wallets (id),
    CONSTRAINT fk_transfers_to FOREIGN KEY (to_wallet_id) REFERENCES wallets (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE transactions (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    user_id      INT           NOT NULL,
    wallet_id    INT           NOT NULL,
    category_id  INT           NOT NULL,
    amount       DECIMAL(18,2) NOT NULL,
    type         VARCHAR(7)    NOT NULL,
    tx_date      DATE          NOT NULL,
    note         VARCHAR(120)  NULL,
    transfer_id  INT           NULL,  -- terisi bila ini biaya admin dari sebuah pindah dana
    CONSTRAINT ck_transactions_amount CHECK (amount > 0),
    CONSTRAINT ck_transactions_type CHECK (type IN ('income', 'expense')),
    CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_transactions_wallet FOREIGN KEY (wallet_id) REFERENCES wallets (id),
    CONSTRAINT fk_transactions_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT fk_transactions_transfer FOREIGN KEY (transfer_id) REFERENCES transfers (id),
    INDEX ix_transactions_user_date (user_id, tx_date)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE budgets (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    user_id       INT           NOT NULL,
    category_id   INT           NOT NULL,
    limit_amount  DECIMAL(18,2) NOT NULL,
    month         CHAR(7)       NOT NULL,   -- format YYYY-MM
    CONSTRAINT uq_budgets UNIQUE (user_id, category_id, month),
    CONSTRAINT ck_budgets_limit CHECK (limit_amount > 0),
    CONSTRAINT fk_budgets_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_budgets_category FOREIGN KEY (category_id) REFERENCES categories (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

/* ---------- Data contoh ---------- */
/* Akun demo: farhan@mail.com, kata sandi fintrack123 (khusus demo) */
INSERT INTO users (name, email, password_hash, role)
VALUES ('Farhan Baihaqi', 'farhan@mail.com',
        'scrypt$16384$8$1$zSb6NWDzxdWdKw0FI1l+0A==$Skt+5FuL1r2vy34N/JLm530FC+nnZkkwf5KUT4qUtBGYG0zxhaXUhdlhkoXW8BZHKG+cd1jugoJGHznQwr6LkQ==',
        'member');

/* Akun Admin demo: admin@mail.com, kata sandi admin12345 (khusus demo).
   Admin tidak punya data keuangan. */
INSERT INTO users (name, email, password_hash, role)
VALUES ('Admin FinTrack', 'admin@mail.com',
        'scrypt$16384$8$1$kTaFs9O0H1HLo6/6fDZduA==$MWhP25THUCKqd+K2mqZyeWppudnOFd/wR/t7gZRJ3IA02XvsxFBRLgVsgq97Qks3eAEDSeheFV8Jwip3KLYJvw==',
        'admin');

INSERT INTO default_categories (name, type, color, is_locked) VALUES
    ('Gaji & Tunjangan', 'income', '#22c55e', 0),
    ('Proyek Freelance', 'income', '#2dd4bf', 0),
    ('Makanan & Minuman', 'expense', '#f87171', 0),
    ('Transportasi & Bensin', 'expense', '#fbbf24', 0),
    ('Belanja Bulanan', 'expense', '#c084fc', 0),
    ('Sewa & Tagihan', 'expense', '#60a5fa', 0),
    ('Hiburan & Liburan', 'expense', '#f472b6', 0),
    ('Lainnya', 'expense', '#cbd5e1', 1),
    ('Pemasukan lainnya', 'income', '#a3e635', 1),
    ('Biaya admin', 'expense', '#94a3b8', 1);

INSERT INTO wallets (id, user_id, name, opening_balance) VALUES
    (1, 1, 'Dompet tunai', 5000000),
    (2, 1, 'Rekening BCA', 10000000),
    (3, 1, 'GoPay', 4000000);

INSERT INTO categories (id, user_id, name, type, color, is_locked) VALUES
    (1, 1, 'Gaji & Tunjangan', 'income', '#22c55e', 0),
    (2, 1, 'Proyek Freelance', 'income', '#2dd4bf', 0),
    (3, 1, 'Makanan & Minuman', 'expense', '#f87171', 0),
    (4, 1, 'Transportasi & Bensin', 'expense', '#fbbf24', 0),
    (5, 1, 'Belanja Bulanan', 'expense', '#c084fc', 0),
    (6, 1, 'Sewa & Tagihan', 'expense', '#60a5fa', 0),
    (7, 1, 'Hiburan & Liburan', 'expense', '#f472b6', 0),
    (8, 1, 'Lainnya', 'expense', '#cbd5e1', 1),
    (9, 1, 'Pemasukan lainnya', 'income', '#a3e635', 1),
    (10, 1, 'Biaya admin', 'expense', '#94a3b8', 1);

/* 54 transaksi biasa, Mei - Oktober 2026 (sama dengan mock data di assets/js/store.js).
   Mei sampai September lewat Rekening BCA; Oktober dibagi ke tiga dompet. */
INSERT INTO transactions (user_id, wallet_id, category_id, amount, type, tx_date, note) VALUES
    (1, 2, 1, 15000000.00, 'income', '2026-05-01', 'Gaji bulanan'),
    (1, 2, 6, 2850000.00, 'expense', '2026-05-02', 'Sewa kos dan internet'),
    (1, 2, 3, 1470000.00, 'expense', '2026-05-03', 'Makan harian dan kopi'),
    (1, 2, 5, 1980000.00, 'expense', '2026-05-05', 'Belanja bulanan supermarket'),
    (1, 2, 3, 1290000.00, 'expense', '2026-05-07', 'Makan bersama keluarga'),
    (1, 2, 4, 1010000.00, 'expense', '2026-05-08', 'Bensin dan parkir'),
    (1, 2, 7, 640000.00, 'expense', '2026-05-09', 'Langganan streaming dan bioskop'),
    (1, 2, 3, 1100000.00, 'expense', '2026-05-11', 'Pesan antar akhir pekan'),
    (1, 2, 2, 2100000.00, 'income', '2026-05-12', 'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-06-01', 'Gaji bulanan'),
    (1, 2, 6, 3260000.00, 'expense', '2026-06-02', 'Sewa kos dan internet'),
    (1, 2, 3, 1680000.00, 'expense', '2026-06-03', 'Makan harian dan kopi'),
    (1, 2, 5, 2260000.00, 'expense', '2026-06-05', 'Belanja bulanan supermarket'),
    (1, 2, 3, 1470000.00, 'expense', '2026-06-07', 'Makan bersama keluarga'),
    (1, 2, 4, 1160000.00, 'expense', '2026-06-08', 'Bensin dan parkir'),
    (1, 2, 7, 740000.00, 'expense', '2026-06-09', 'Langganan streaming dan bioskop'),
    (1, 2, 3, 1260000.00, 'expense', '2026-06-11', 'Pesan antar akhir pekan'),
    (1, 2, 2, 4200000.00, 'income', '2026-06-12', 'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-07-01', 'Gaji bulanan'),
    (1, 2, 6, 3010000.00, 'expense', '2026-07-02', 'Sewa kos dan internet'),
    (1, 2, 3, 1550000.00, 'expense', '2026-07-03', 'Makan harian dan kopi'),
    (1, 2, 5, 2090000.00, 'expense', '2026-07-05', 'Belanja bulanan supermarket'),
    (1, 2, 3, 1360000.00, 'expense', '2026-07-07', 'Makan bersama keluarga'),
    (1, 2, 4, 1070000.00, 'expense', '2026-07-08', 'Bensin dan parkir'),
    (1, 2, 7, 680000.00, 'expense', '2026-07-09', 'Langganan streaming dan bioskop'),
    (1, 2, 3, 1160000.00, 'expense', '2026-07-11', 'Pesan antar akhir pekan'),
    (1, 2, 2, 2800000.00, 'income', '2026-07-12', 'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-08-01', 'Gaji bulanan'),
    (1, 2, 6, 3350000.00, 'expense', '2026-08-02', 'Sewa kos dan internet'),
    (1, 2, 3, 1730000.00, 'expense', '2026-08-03', 'Makan harian dan kopi'),
    (1, 2, 5, 2320000.00, 'expense', '2026-08-05', 'Belanja bulanan supermarket'),
    (1, 2, 3, 1510000.00, 'expense', '2026-08-07', 'Makan bersama keluarga'),
    (1, 2, 4, 1190000.00, 'expense', '2026-08-08', 'Bensin dan parkir'),
    (1, 2, 7, 760000.00, 'expense', '2026-08-09', 'Langganan streaming dan bioskop'),
    (1, 2, 3, 1300000.00, 'expense', '2026-08-11', 'Pesan antar akhir pekan'),
    (1, 2, 2, 4900000.00, 'income', '2026-08-12', 'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-09-01', 'Gaji bulanan'),
    (1, 2, 6, 2950000.00, 'expense', '2026-09-02', 'Sewa kos dan internet'),
    (1, 2, 3, 1520000.00, 'expense', '2026-09-03', 'Makan harian dan kopi'),
    (1, 2, 5, 2040000.00, 'expense', '2026-09-05', 'Belanja bulanan supermarket'),
    (1, 2, 3, 1330000.00, 'expense', '2026-09-07', 'Makan bersama keluarga'),
    (1, 2, 4, 1050000.00, 'expense', '2026-09-08', 'Bensin dan parkir'),
    (1, 2, 7, 670000.00, 'expense', '2026-09-09', 'Langganan streaming dan bioskop'),
    (1, 2, 3, 1140000.00, 'expense', '2026-09-11', 'Pesan antar akhir pekan'),
    (1, 2, 2, 3150000.00, 'income', '2026-09-12', 'Proyek desain landing page'),
    (1, 2, 1, 15000000.00, 'income', '2026-10-01', 'Gaji bulanan'),
    (1, 2, 6, 3100000.00, 'expense', '2026-10-02', 'Sewa kos dan internet'),
    (1, 3, 3, 1600000.00, 'expense', '2026-10-03', 'Makan harian dan kopi'),
    (1, 2, 5, 2150000.00, 'expense', '2026-10-05', 'Belanja bulanan supermarket'),
    (1, 1, 3, 1400000.00, 'expense', '2026-10-07', 'Makan bersama keluarga'),
    (1, 3, 4, 1100000.00, 'expense', '2026-10-08', 'Bensin dan parkir'),
    (1, 3, 7, 700000.00, 'expense', '2026-10-09', 'Langganan streaming dan bioskop'),
    (1, 1, 3, 1200000.00, 'expense', '2026-10-11', 'Pesan antar akhir pekan'),
    (1, 2, 2, 3500000.00, 'income', '2026-10-12', 'Proyek desain landing page');

/* 2 pindah dana contoh (Oktober 2026):
   1) Setor tunai ke BCA 1.000.000 tanpa biaya
   2) Isi saldo GoPay dari BCA 500.000 dengan biaya admin 2.500 */
INSERT INTO transfers (user_id, from_wallet_id, to_wallet_id, amount, fee, tx_date, note) VALUES
    (1, 1, 2, 1000000.00, 0.00, '2026-10-10', 'Setor tunai ke BCA'),
    (1, 2, 3, 500000.00, 2500.00, '2026-10-12', 'Isi saldo GoPay');

INSERT INTO transactions (user_id, wallet_id, category_id, amount, type, tx_date, note, transfer_id) VALUES
    (1, 2, 10, 2500.00, 'expense', '2026-10-12', 'Biaya admin: Isi saldo GoPay', 2);


/* ---------- Pemeriksaan hasil ---------- */
-- 1) Jumlah baris: users 2 (demo + admin), wallets 3, categories 10, transactions 55, transfers 2
SELECT (SELECT COUNT(*) FROM users)        AS users,
       (SELECT COUNT(*) FROM wallets)      AS wallets,
       (SELECT COUNT(*) FROM categories)   AS categories,
       (SELECT COUNT(*) FROM transactions) AS transactions,
       (SELECT COUNT(*) FROM transfers)    AS transfers;

-- 2) Ringkasan Oktober 2026: pemasukan 18.500.000, pengeluaran 11.252.500 (termasuk biaya admin 2.500)
SELECT SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END) AS pemasukan,
       SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS pengeluaran
FROM transactions
WHERE tx_date >= '2026-10-01' AND tx_date < '2026-11-01';

-- 3) Saldo per dompet = saldo awal + pemasukan - pengeluaran + dana masuk - dana keluar
--    hasil yang benar: Dompet tunai 1.400.000 | Rekening BCA 59.947.500 | GoPay 1.100.000
SELECT w.name AS dompet,
       w.opening_balance
         + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
                     FROM transactions t WHERE t.wallet_id = w.id), 0)
         + COALESCE((SELECT SUM(x.amount) FROM transfers x WHERE x.to_wallet_id = w.id), 0)
         - COALESCE((SELECT SUM(x.amount) FROM transfers x WHERE x.from_wallet_id = w.id), 0) AS saldo
FROM wallets w
ORDER BY w.id;

-- 4) Total saldo semua dompet: 62.447.500 (pindah dana tidak mengubah total, hanya biaya admin 2.500 yang mengurangi)
SELECT (SELECT SUM(opening_balance) FROM wallets)
     + (SELECT SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) FROM transactions) AS total_saldo;
