/* ==========================================================
   FinTrack - Migrasi: akun Admin
   Jalankan setelah migrasi-akun.sql (dan migrasi-pengamat.sql).
   Data yang sudah ada TIDAK diubah atau dihapus.

   Yang ditambahkan:
   - satu akun Admin demo, bila belum ada akun dengan email ini

   Akun Admin setelah migrasi:
     email     : admin@mail.com
     kata sandi: admin12345   (khusus demo, ganti bila dipakai sungguhan)

   Admin hanya mengelola akun, kategori bawaan, dan melihat angka ringkasan.
   Admin tidak punya dompet/transaksi dan tidak bisa melihat keuangan siapa pun.

   Cara pakai: buka di SSMS (New Query), klik Execute (F5).
   Aman dijalankan ulang.
   ========================================================== */

USE fintrack;
GO

SET NOCOUNT ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE email = N'admin@mail.com')
    INSERT INTO dbo.users (name, email, password_hash, role)
    VALUES (N'Admin FinTrack', N'admin@mail.com',
            N'scrypt$16384$8$1$kTaFs9O0H1HLo6/6fDZduA==$MWhP25THUCKqd+K2mqZyeWppudnOFd/wR/t7gZRJ3IA02XvsxFBRLgVsgq97Qks3eAEDSeheFV8Jwip3KLYJvw==',
            'admin');
GO

/* ---------- Pemeriksaan ---------- */
SELECT id, name, email, role, is_active FROM dbo.users ORDER BY id;
GO
