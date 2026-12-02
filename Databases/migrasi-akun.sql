/* ==========================================================
   FinTrack - Migrasi: akun, login, dan registrasi
   Untuk database yang SUDAH ADA (dibuat dengan fintrack.sql versi lama).
   Data keuangan yang ada TIDAK diubah atau dihapus.

   Yang ditambahkan:
   - kolom users.role ('admin' / 'member') dan users.is_active
   - tabel sessions (sesi login)
   - tabel default_categories (kategori bawaan untuk akun baru, dikelola Admin)
   - kata sandi pengguna demo (id 1) diisi dengan hash sungguhan

   Akun demo setelah migrasi:
     email     : farhan@mail.com
     kata sandi: fintrack123   (khusus demo, ganti bila dipakai sungguhan)

   Cara pakai: buka di SSMS (New Query), klik Execute (F5).
   Aman dijalankan ulang: bagian yang sudah ada dilewati.
   ========================================================== */

USE fintrack;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

/* ---------- Kolom baru di tabel users ---------- */
IF COL_LENGTH(N'dbo.users', N'role') IS NULL
    ALTER TABLE dbo.users ADD role VARCHAR(10) NOT NULL
        CONSTRAINT df_users_role DEFAULT 'member'
        CONSTRAINT ck_users_role CHECK (role IN ('admin', 'member'));
GO

IF COL_LENGTH(N'dbo.users', N'is_active') IS NULL
    ALTER TABLE dbo.users ADD is_active BIT NOT NULL
        CONSTRAINT df_users_is_active DEFAULT 1;
GO

/* ---------- Sesi login ---------- */
IF OBJECT_ID(N'dbo.sessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.sessions (
        token_hash  CHAR(64)   NOT NULL PRIMARY KEY,   -- SHA-256 dari token di cookie (token asli tidak disimpan)
        user_id     INT        NOT NULL REFERENCES dbo.users(id),
        expires_at  DATETIME2  NOT NULL,                  -- waktu UTC
        created_at  DATETIME2  NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX ix_sessions_user ON dbo.sessions (user_id);
END;
GO

/* ---------- Kategori bawaan untuk akun baru ---------- */
IF OBJECT_ID(N'dbo.default_categories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.default_categories (
        id         INT IDENTITY(1,1) PRIMARY KEY,
        name       NVARCHAR(40) NOT NULL UNIQUE,
        type       VARCHAR(7)   NOT NULL CHECK (type IN ('income', 'expense')),
        color      CHAR(7)      NOT NULL DEFAULT '#cbd5e1',
        is_locked  BIT          NOT NULL DEFAULT 0
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.default_categories)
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
GO

/* ---------- Kata sandi pengguna demo ---------- */
UPDATE dbo.users
SET password_hash = N'scrypt$16384$8$1$zSb6NWDzxdWdKw0FI1l+0A==$Skt+5FuL1r2vy34N/JLm530FC+nnZkkwf5KUT4qUtBGYG0zxhaXUhdlhkoXW8BZHKG+cd1jugoJGHznQwr6LkQ=='
WHERE id = 1 AND password_hash LIKE N'DEMO-ONLY%';
GO

/* ---------- Pemeriksaan ---------- */
SELECT id, name, email, role, is_active,
       CASE WHEN password_hash LIKE N'scrypt$%' THEN N'sudah di-hash' ELSE N'BELUM' END AS kata_sandi
FROM dbo.users;
SELECT COUNT(*) AS kategori_bawaan FROM dbo.default_categories;   -- hasil yang benar: 10
GO
