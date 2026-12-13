/* ==========================================================
   FinTrack - Akun database untuk aplikasi Node.js (khusus lokal)
   Jalankan SETELAH fintrack.sql:  mariadb -u root < Databases/login.sql
   GANTI password di bawah, lalu samakan dengan DB_PASSWORD di file .env.
   Akun ini hanya boleh membaca dan menulis data (tidak bisa mengubah struktur tabel).
   Di hosting (alwaysdata) akun database dibuat lewat panel, jadi file ini tidak dipakai.
   ========================================================== */

CREATE USER IF NOT EXISTS 'fintrack_app'@'localhost' IDENTIFIED BY 'GantiPasswordIni#2026';
GRANT SELECT, INSERT, UPDATE, DELETE ON fintrack.* TO 'fintrack_app'@'localhost';
FLUSH PRIVILEGES;
