/* ==========================================================
   FinTrack - Akun database untuk aplikasi Node.js
   Jalankan SETELAH fintrack.sql, lewat SSMS (New Query, F5).
   GANTI password di bawah, lalu samakan dengan DB_PASSWORD di file .env.
   Akun ini hanya boleh membaca dan menulis data (tidak bisa mengubah struktur tabel).
   ========================================================== */

USE master;
GO

IF NOT EXISTS (SELECT 1 FROM sys.sql_logins WHERE name = N'fintrack_app')
    CREATE LOGIN fintrack_app WITH PASSWORD = N'GantiPasswordIni#2026';
GO

USE fintrack;
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'fintrack_app')
    CREATE USER fintrack_app FOR LOGIN fintrack_app;
GO

ALTER ROLE db_datareader ADD MEMBER fintrack_app;
ALTER ROLE db_datawriter ADD MEMBER fintrack_app;
GO
