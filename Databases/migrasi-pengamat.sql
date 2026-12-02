/* ==========================================================
   FinTrack - Migrasi: fitur Pengamat (kode undangan)
   Jalankan SETELAH migrasi-akun.sql, untuk database yang SUDAH ADA.
   Data yang ada TIDAK diubah atau dihapus.

   Yang ditambahkan:
   - tabel invitations : kode undangan sekali pakai (berlaku 24 jam) buatan Pengguna
   - tabel observers   : siapa mengamati keuangan siapa (banyak-ke-banyak antar akun)

   Cara pakai: buka di SSMS (New Query), klik Execute (F5).
   Aman dijalankan ulang: tabel yang sudah ada dilewati.
   ========================================================== */

USE fintrack;
GO

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.invitations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.invitations (
        id          INT IDENTITY(1,1) PRIMARY KEY,
        owner_id    INT        NOT NULL REFERENCES dbo.users(id),   -- Pengguna pembuat kode
        code        CHAR(8)    NOT NULL CONSTRAINT uq_invitations_code UNIQUE,
        expires_at  DATETIME2  NOT NULL,                            -- waktu UTC
        used_by     INT        NULL REFERENCES dbo.users(id),       -- Pengamat pemakai kode
        used_at     DATETIME2  NULL,
        created_at  DATETIME2  NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX ix_invitations_owner ON dbo.invitations (owner_id);
END;
GO

IF OBJECT_ID(N'dbo.observers', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.observers (
        observer_id  INT        NOT NULL REFERENCES dbo.users(id),  -- akun yang mengamati
        owner_id     INT        NOT NULL REFERENCES dbo.users(id),  -- akun yang diamati
        created_at   DATETIME2  NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT pk_observers PRIMARY KEY (observer_id, owner_id),
        CONSTRAINT ck_observers_not_self CHECK (observer_id <> owner_id)
    );
    CREATE INDEX ix_observers_owner ON dbo.observers (owner_id);
END;
GO

/* Pemeriksaan: kedua tabel harus muncul */
SELECT name AS tabel FROM sys.tables WHERE name IN (N'invitations', N'observers') ORDER BY name;
GO
