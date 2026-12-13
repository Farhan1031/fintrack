/* ==========================================================
   FinTrack - Data dummy tambahan (MySQL / MariaDB)
   Menambah data baru TANPA menghapus data yang ada:
   - 2 dompet baru (Rekening Mandiri, ShopeePay)
   - 3 kategori baru (Kesehatan, Pendidikan, Hadiah & Donasi)
   - 43 transaksi (13 Oktober - 26 November 2026)
   - 6 pindah dana, 4 di antaranya dengan biaya admin
   Cara pakai: jalankan Databases/fintrack.sql dulu (sekali), lalu
   - Lokal  : mariadb -u root fintrack < Databases/data-dummy.sql
   - Hosting: phpMyAdmin, pilih database, tab Import, pilih file ini.
   Aman dijalankan ulang: bila datanya sudah ada, tidak ada yang ditambahkan.
   Seluruh isi dibungkus satu transaksi.
   ========================================================== */

SET NAMES utf8mb4;
START TRANSACTION;

/* 1 bila data dummy sudah pernah dimasukkan; semua INSERT di bawah hanya jalan bila 0 */
SET @sudah = (SELECT COUNT(*) FROM transactions WHERE note = 'Gaji bulanan November 2026');

/* Pengguna demo (id 1), bila belum ada */
INSERT IGNORE INTO users (id, name, email, password_hash)
VALUES (1, 'Farhan Baihaqi', 'farhan@mail.com', 'scrypt$16384$8$1$zSb6NWDzxdWdKw0FI1l+0A==$Skt+5FuL1r2vy34N/JLm530FC+nnZkkwf5KUT4qUtBGYG0zxhaXUhdlhkoXW8BZHKG+cd1jugoJGHznQwr6LkQ==');

/* Dompet: hanya yang belum ada yang dibuat */
CREATE TEMPORARY TABLE tmp_w (name VARCHAR(30), opening DECIMAL(18,2));
INSERT INTO tmp_w (name, opening) VALUES
    ('Dompet tunai', 5000000),
    ('Rekening BCA', 10000000),
    ('GoPay', 4000000),
    ('Rekening Mandiri', 3000000),
    ('ShopeePay', 500000);

INSERT INTO wallets (user_id, name, opening_balance)
SELECT 1, w.name, w.opening
FROM tmp_w w
WHERE @sudah = 0
  AND NOT EXISTS (SELECT 1 FROM wallets x WHERE x.user_id = 1 AND x.name = w.name);

/* Kategori: hanya yang belum ada yang dibuat */
CREATE TEMPORARY TABLE tmp_c (name VARCHAR(40), type VARCHAR(7), color CHAR(7), locked TINYINT(1));
INSERT INTO tmp_c (name, type, color, locked) VALUES
    ('Gaji & Tunjangan', 'income', '#22c55e', 0),
    ('Proyek Freelance', 'income', '#2dd4bf', 0),
    ('Pemasukan lainnya', 'income', '#a3e635', 1),
    ('Makanan & Minuman', 'expense', '#f87171', 0),
    ('Transportasi & Bensin', 'expense', '#fbbf24', 0),
    ('Belanja Bulanan', 'expense', '#c084fc', 0),
    ('Sewa & Tagihan', 'expense', '#60a5fa', 0),
    ('Hiburan & Liburan', 'expense', '#f472b6', 0),
    ('Kesehatan', 'expense', '#2dd4bf', 0),
    ('Pendidikan', 'expense', '#818cf8', 0),
    ('Hadiah & Donasi', 'expense', '#fb7185', 0),
    ('Lainnya', 'expense', '#cbd5e1', 1),
    ('Biaya admin', 'expense', '#94a3b8', 1);

INSERT INTO categories (user_id, name, type, color, is_locked)
SELECT 1, c.name, c.type, c.color, c.locked
FROM tmp_c c
WHERE @sudah = 0
  AND NOT EXISTS (SELECT 1 FROM categories x WHERE x.user_id = 1 AND x.name = c.name);

/* Transaksi pemasukan dan pengeluaran (tipe ikut tipe kategori) */
CREATE TEMPORARY TABLE tmp_t (tx_date DATE, wallet VARCHAR(30), category VARCHAR(40), amount DECIMAL(18,2), note VARCHAR(120));
INSERT INTO tmp_t (tx_date, wallet, category, amount, note) VALUES
    ('2026-10-13', 'GoPay', 'Makanan & Minuman', 85000, 'Makan siang warteg'),
    ('2026-10-14', 'Dompet tunai', 'Transportasi & Bensin', 50000, 'Parkir dan tol'),
    ('2026-10-15', 'Rekening BCA', 'Sewa & Tagihan', 450000, 'Listrik dan air'),
    ('2026-10-16', 'GoPay', 'Makanan & Minuman', 120000, 'Kopi dan snack kerja kelompok'),
    ('2026-10-17', 'Rekening BCA', 'Belanja Bulanan', 640000, 'Belanja mingguan'),
    ('2026-10-18', 'ShopeePay', 'Hiburan & Liburan', 54000, 'Langganan musik dan video'),
    ('2026-10-19', 'Dompet tunai', 'Makanan & Minuman', 75000, 'Sarapan akhir pekan'),
    ('2026-10-20', 'Rekening BCA', 'Kesehatan', 320000, 'Periksa dokter dan obat'),
    ('2026-10-21', 'GoPay', 'Transportasi & Bensin', 38000, 'Ojek online'),
    ('2026-10-22', 'Rekening Mandiri', 'Pendidikan', 1200000, 'Buku dan modul kuliah'),
    ('2026-10-23', 'Rekening BCA', 'Makanan & Minuman', 210000, 'Makan malam bersama teman'),
    ('2026-10-24', 'ShopeePay', 'Belanja Bulanan', 175000, 'Belanja perlengkapan kos'),
    ('2026-10-26', 'Rekening BCA', 'Pemasukan lainnya', 350000, 'Cashback dan refund'),
    ('2026-10-27', 'Rekening Mandiri', 'Proyek Freelance', 2000000, 'Proyek desain poster'),
    ('2026-10-28', 'GoPay', 'Makanan & Minuman', 95000, 'Pesan antar makan malam'),
    ('2026-10-29', 'Dompet tunai', 'Transportasi & Bensin', 60000, 'Bensin motor'),
    ('2026-10-31', 'Rekening BCA', 'Hadiah & Donasi', 200000, 'Donasi kegiatan kampus'),
    ('2026-11-01', 'Rekening BCA', 'Gaji & Tunjangan', 15000000, 'Gaji bulanan November 2026'),
    ('2026-11-02', 'Rekening BCA', 'Sewa & Tagihan', 3100000, 'Sewa kos dan internet'),
    ('2026-11-03', 'GoPay', 'Makanan & Minuman', 140000, 'Makan harian dan kopi'),
    ('2026-11-04', 'Rekening BCA', 'Belanja Bulanan', 2050000, 'Belanja bulanan supermarket'),
    ('2026-11-05', 'Dompet tunai', 'Transportasi & Bensin', 70000, 'Bensin dan parkir'),
    ('2026-11-06', 'ShopeePay', 'Hiburan & Liburan', 65000, 'Langganan streaming'),
    ('2026-11-07', 'GoPay', 'Makanan & Minuman', 180000, 'Makan bersama keluarga'),
    ('2026-11-08', 'Rekening BCA', 'Kesehatan', 150000, 'Vitamin dan apotek'),
    ('2026-11-09', 'Dompet tunai', 'Makanan & Minuman', 90000, 'Sarapan dan jajan'),
    ('2026-11-10', 'Rekening BCA', 'Pendidikan', 750000, 'Kursus online pemrograman'),
    ('2026-11-11', 'Rekening Mandiri', 'Proyek Freelance', 3000000, 'Proyek website toko online'),
    ('2026-11-12', 'GoPay', 'Transportasi & Bensin', 45000, 'Ojek online'),
    ('2026-11-13', 'Rekening BCA', 'Hiburan & Liburan', 450000, 'Tiket nonton dan jalan-jalan'),
    ('2026-11-14', 'ShopeePay', 'Belanja Bulanan', 230000, 'Belanja online alat tulis'),
    ('2026-11-15', 'Rekening BCA', 'Makanan & Minuman', 260000, 'Makan malam keluarga besar'),
    ('2026-11-16', 'Dompet tunai', 'Makanan & Minuman', 55000, 'Makan siang kantin'),
    ('2026-11-17', 'Rekening BCA', 'Belanja Bulanan', 320000, 'Belanja kebutuhan dapur'),
    ('2026-11-18', 'GoPay', 'Makanan & Minuman', 125000, 'Pesan antar akhir pekan'),
    ('2026-11-19', 'Rekening BCA', 'Sewa & Tagihan', 275000, 'Pulsa dan paket data'),
    ('2026-11-20', 'Rekening Mandiri', 'Pendidikan', 500000, 'Iuran praktikum dan fotokopi'),
    ('2026-11-21', 'Dompet tunai', 'Transportasi & Bensin', 80000, 'Bensin motor'),
    ('2026-11-22', 'Rekening BCA', 'Hadiah & Donasi', 300000, 'Kado ulang tahun teman'),
    ('2026-11-23', 'GoPay', 'Makanan & Minuman', 70000, 'Sarapan bubur'),
    ('2026-11-24', 'Rekening BCA', 'Pemasukan lainnya', 500000, 'Bonus kecil dari proyek kampus'),
    ('2026-11-25', 'GoPay', 'Hiburan & Liburan', 120000, 'Main game dan top up'),
    ('2026-11-26', 'Rekening BCA', 'Lainnya', 90000, 'Biaya fotokopi dan materai');

INSERT INTO transactions (user_id, wallet_id, category_id, amount, type, tx_date, note)
SELECT 1, w.id, c.id, t.amount, c.type, t.tx_date, t.note
FROM tmp_t t
JOIN wallets    w ON w.user_id = 1 AND w.name = t.wallet
JOIN categories c ON c.user_id = 1 AND c.name = t.category
WHERE @sudah = 0
ORDER BY t.tx_date;

/* Pindah dana antar dompet */
CREATE TEMPORARY TABLE tmp_x (tx_date DATE, from_w VARCHAR(30), to_w VARCHAR(30), amount DECIMAL(18,2), fee DECIMAL(18,2), note VARCHAR(100));
INSERT INTO tmp_x (tx_date, from_w, to_w, amount, fee, note) VALUES
    ('2026-10-15', 'Rekening BCA', 'Dompet tunai', 1000000, 0, 'Tarik tunai untuk uang jajan'),
    ('2026-10-30', 'Rekening BCA', 'GoPay', 300000, 1000, 'Isi saldo GoPay'),
    ('2026-11-03', 'Rekening BCA', 'Rekening Mandiri', 5000000, 6500, 'Transfer antarbank ke Mandiri'),
    ('2026-11-08', 'Dompet tunai', 'Rekening BCA', 500000, 0, 'Setor tunai ke BCA'),
    ('2026-11-12', 'Rekening BCA', 'ShopeePay', 200000, 1500, 'Isi saldo ShopeePay'),
    ('2026-11-18', 'Rekening Mandiri', 'Rekening BCA', 2000000, 2500, 'Pindah saldo Mandiri ke BCA');

INSERT INTO transfers (user_id, from_wallet_id, to_wallet_id, amount, fee, tx_date, note)
SELECT 1, wf.id, wt.id, x.amount, x.fee, x.tx_date, x.note
FROM tmp_x x
JOIN wallets wf ON wf.user_id = 1 AND wf.name = x.from_w
JOIN wallets wt ON wt.user_id = 1 AND wt.name = x.to_w
WHERE @sudah = 0
ORDER BY x.tx_date;

/* Biaya admin pindah dana dicatat sebagai pengeluaran dan ditautkan ke pindah dananya */
INSERT INTO transactions (user_id, wallet_id, category_id, amount, type, tx_date, note, transfer_id)
SELECT 1, wf.id, c.id, x.fee, 'expense', x.tx_date, LEFT(CONCAT('Biaya admin: ', x.note), 120), tr.id
FROM tmp_x x
JOIN wallets    wf ON wf.user_id = 1 AND wf.name = x.from_w
JOIN categories c  ON c.user_id = 1 AND c.name = 'Biaya admin'
JOIN transfers  tr ON tr.user_id = 1 AND tr.from_wallet_id = wf.id
                  AND tr.tx_date = x.tx_date AND tr.note = x.note
WHERE @sudah = 0 AND x.fee > 0;

DROP TEMPORARY TABLE tmp_w, tmp_c, tmp_t, tmp_x;
COMMIT;

SELECT IF(@sudah = 0, 'Data dummy berhasil dimasukkan.', 'Data dummy sudah pernah dimasukkan. Tidak ada yang diubah.') AS hasil;

/* ---------- Pemeriksaan ----------
   Angka di bawah berlaku bila database dibuat dari fintrack.sql dan belum diubah. */

-- 1) Saldo per dompet: Dompet tunai 1.420.000 | Rekening BCA 62.223.500 | GoPay 382.000
--                      Rekening Mandiri 9.297.500 | ShopeePay 176.000
SELECT w.name AS dompet,
       w.opening_balance
         + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
                     FROM transactions t WHERE t.wallet_id = w.id), 0)
         + COALESCE((SELECT SUM(x.amount) FROM transfers x WHERE x.to_wallet_id = w.id), 0)
         - COALESCE((SELECT SUM(x.amount) FROM transfers x WHERE x.from_wallet_id = w.id), 0) AS saldo
FROM wallets w
WHERE w.user_id = 1
ORDER BY w.id;

-- 2) Ringkasan per bulan: Oktober pemasukan 20.850.000 / pengeluaran 15.025.500; November pemasukan 18.500.000 / pengeluaran 9.525.500
SELECT DATE_FORMAT(tx_date, '%Y-%m') AS bulan,
       SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END) AS pemasukan,
       SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS pengeluaran
FROM transactions
WHERE user_id = 1 AND tx_date >= '2026-05-01'
GROUP BY DATE_FORMAT(tx_date, '%Y-%m')
ORDER BY bulan;

-- 3) Total saldo semua dompet: 73.499.000
SELECT (SELECT SUM(opening_balance) FROM wallets WHERE user_id = 1)
     + (SELECT SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) FROM transactions WHERE user_id = 1) AS total_saldo;
