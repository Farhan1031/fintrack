/* ==========================================================
   FinTrack - Hapus SEMUA data (SQL Server)
   Yang dihapus : semua transaksi, pindah dana, anggaran, dompet, dan kategori.
   Yang tetap   : struktur tabel dan pengguna demo (id 1), karena aplikasi
                  membutuhkannya agar tetap bisa dipakai.
   PERINGATAN   : data yang dihapus TIDAK BISA dikembalikan.

   Cara pakai:
   1) Buka file ini di SSMS (New Query), jalankan sekali (F5). Skrip hanya
      menampilkan jumlah data saat ini dan belum menghapus apa pun.
   2) Ubah baris @KONFIRMASI di bawah dari N'TIDAK' menjadi N'YA', lalu jalankan lagi.

   Setelah itu aplikasi kosong. Buat dompet dan kategori dari menu Data Master,
   atau isi lagi dengan database/data-dummy.sql, atau kembalikan ke data contoh awal
   dengan menjalankan database/fintrack.sql.
   ========================================================== */

USE fintrack;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @KONFIRMASI NVARCHAR(3) = N'TIDAK';   -- ubah menjadi N'YA' untuk benar-benar menghapus

/* 1 = tiga kategori bawaan (Lainnya, Pemasukan lainnya, Biaya admin) tetap disimpan,
       sebab dipakai aplikasi untuk memindahkan transaksi saat kategori dihapus
       dan untuk mencatat biaya admin pindah dana.
   0 = hapus semua kategori tanpa sisa (aplikasi membuat ulang yang dibutuhkan secara otomatis). */
DECLARE @SIMPAN_KATEGORI_BAWAAN BIT = 1;

/* Jumlah data saat ini */
SELECT (SELECT COUNT(*) FROM dbo.transactions) AS transaksi,
       (SELECT COUNT(*) FROM dbo.transfers)    AS pindah_dana,
       (SELECT COUNT(*) FROM dbo.wallets)      AS dompet,
       (SELECT COUNT(*) FROM dbo.categories)   AS kategori,
       (SELECT COUNT(*) FROM dbo.budgets)      AS anggaran;

IF @KONFIRMASI <> N'YA'
BEGIN
    PRINT N'Belum ada yang dihapus. Ubah @KONFIRMASI menjadi N''YA'' pada baris di atas, lalu jalankan lagi.';
    RETURN;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    /* Urutan penting: tabel yang bergantung pada tabel lain dihapus lebih dulu */
    DELETE FROM dbo.budgets;
    DELETE FROM dbo.transactions;
    DELETE FROM dbo.transfers;

    IF @SIMPAN_KATEGORI_BAWAAN = 1
        DELETE FROM dbo.categories
        WHERE NOT (is_locked = 1 AND name IN (N'Lainnya', N'Pemasukan lainnya', N'Biaya admin'));
    ELSE
        DELETE FROM dbo.categories;

    DELETE FROM dbo.wallets;

    /* Pengguna demo (id 1) harus ada agar aplikasi bisa menyimpan data baru */
    IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE id = 1)
    BEGIN
        SET IDENTITY_INSERT dbo.users ON;
        INSERT INTO dbo.users (id, name, email, password_hash)
        VALUES (1, N'Farhan Baihaqi', N'farhan@mail.com', N'scrypt$16384$8$1$zSb6NWDzxdWdKw0FI1l+0A==$Skt+5FuL1r2vy34N/JLm530FC+nnZkkwf5KUT4qUtBGYG0zxhaXUhdlhkoXW8BZHKG+cd1jugoJGHznQwr6LkQ==');
        SET IDENTITY_INSERT dbo.users OFF;
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    PRINT N'Gagal, tidak ada data yang dihapus.';
    THROW;
END CATCH;

/* Nomor ID mulai dari awal lagi (dompet, transaksi, dan pindah dana mulai dari 1) */
DBCC CHECKIDENT (N'dbo.transactions', RESEED, 0) WITH NO_INFOMSGS;
DBCC CHECKIDENT (N'dbo.transfers', RESEED, 0) WITH NO_INFOMSGS;
DBCC CHECKIDENT (N'dbo.wallets', RESEED, 0) WITH NO_INFOMSGS;
DBCC CHECKIDENT (N'dbo.budgets', RESEED, 0) WITH NO_INFOMSGS;

DECLARE @id_kategori_terakhir INT = (SELECT COALESCE(MAX(id), 0) FROM dbo.categories);
DBCC CHECKIDENT (N'dbo.categories', RESEED, @id_kategori_terakhir) WITH NO_INFOMSGS;

PRINT N'Selesai. Semua data sudah dihapus.';

/* Hasil yang benar: transaksi 0, pindah_dana 0, dompet 0, anggaran 0,
   kategori 3 (atau 0 bila @SIMPAN_KATEGORI_BAWAAN = 0) */
SELECT (SELECT COUNT(*) FROM dbo.transactions) AS transaksi,
       (SELECT COUNT(*) FROM dbo.transfers)    AS pindah_dana,
       (SELECT COUNT(*) FROM dbo.wallets)      AS dompet,
       (SELECT COUNT(*) FROM dbo.categories)   AS kategori,
       (SELECT COUNT(*) FROM dbo.budgets)      AS anggaran;
GO
