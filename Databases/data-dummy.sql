/* ==========================================================
   FinTrack - Data dummy tambahan (SQL Server)
   Menambah data baru TANPA menghapus data yang ada:
   - 2 dompet baru (Rekening Mandiri, ShopeePay)
   - 3 kategori baru (Kesehatan, Pendidikan, Hadiah & Donasi)
   - 43 transaksi (13 Oktober - 26 November 2026)
   - 6 pindah dana, 4 di antaranya dengan biaya admin
   Cara pakai: jalankan Databases/fintrack.sql dulu (sekali), lalu buka file ini
   di SSMS (New Query) dan klik Execute (F5).
   Aman dijalankan ulang: bila datanya sudah ada, skrip berhenti tanpa mengubah apa pun.
   Seluruh isi dibungkus satu transaksi: bila ada error, semua dibatalkan.
   ========================================================== */

USE fintrack;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF EXISTS (SELECT 1 FROM dbo.transactions WHERE note = N'Gaji bulanan November 2026')
BEGIN
    PRINT N'Data dummy sudah pernah dimasukkan. Tidak ada yang diubah.';
    RETURN;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    /* Pengguna demo (id 1) */
    IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE id = 1)
    BEGIN
        SET IDENTITY_INSERT dbo.users ON;
        INSERT INTO dbo.users (id, name, email, password_hash)
        VALUES (1, N'Farhan Baihaqi', N'farhan@mail.com', N'scrypt$16384$8$1$zSb6NWDzxdWdKw0FI1l+0A==$Skt+5FuL1r2vy34N/JLm530FC+nnZkkwf5KUT4qUtBGYG0zxhaXUhdlhkoXW8BZHKG+cd1jugoJGHznQwr6LkQ==');
        SET IDENTITY_INSERT dbo.users OFF;
    END;

    /* Dompet: hanya yang belum ada yang dibuat */
    DECLARE @w TABLE (name NVARCHAR(30), opening DECIMAL(18,2));
    INSERT INTO @w (name, opening) VALUES
    (N'Dompet tunai', 5000000),
    (N'Rekening BCA', 10000000),
    (N'GoPay', 4000000),
    (N'Rekening Mandiri', 3000000),
    (N'ShopeePay', 500000);

    INSERT INTO dbo.wallets (user_id, name, opening_balance)
    SELECT 1, w.name, w.opening
    FROM @w w
    WHERE NOT EXISTS (SELECT 1 FROM dbo.wallets x WHERE x.user_id = 1 AND x.name = w.name);

    /* Kategori: hanya yang belum ada yang dibuat */
    DECLARE @c TABLE (name NVARCHAR(40), type VARCHAR(7), color CHAR(7), locked BIT);
    INSERT INTO @c (name, type, color, locked) VALUES
    (N'Gaji & Tunjangan', 'income', '#22c55e', 0),
    (N'Proyek Freelance', 'income', '#2dd4bf', 0),
    (N'Pemasukan lainnya', 'income', '#a3e635', 1),
    (N'Makanan & Minuman', 'expense', '#f87171', 0),
    (N'Transportasi & Bensin', 'expense', '#fbbf24', 0),
    (N'Belanja Bulanan', 'expense', '#c084fc', 0),
    (N'Sewa & Tagihan', 'expense', '#60a5fa', 0),
    (N'Hiburan & Liburan', 'expense', '#f472b6', 0),
    (N'Kesehatan', 'expense', '#2dd4bf', 0),
    (N'Pendidikan', 'expense', '#818cf8', 0),
    (N'Hadiah & Donasi', 'expense', '#fb7185', 0),
    (N'Lainnya', 'expense', '#cbd5e1', 1),
    (N'Biaya admin', 'expense', '#94a3b8', 1);

    INSERT INTO dbo.categories (user_id, name, type, color, is_locked)
    SELECT 1, c.name, c.type, c.color, c.locked
    FROM @c c
    WHERE NOT EXISTS (SELECT 1 FROM dbo.categories x WHERE x.user_id = 1 AND x.name = c.name);

    /* Transaksi pemasukan dan pengeluaran (tipe ikut tipe kategori) */
    DECLARE @t TABLE (tx_date DATE, wallet NVARCHAR(30), category NVARCHAR(40), amount DECIMAL(18,2), note NVARCHAR(120));
    INSERT INTO @t (tx_date, wallet, category, amount, note) VALUES
    ('2026-10-13', N'GoPay', N'Makanan & Minuman', 85000, N'Makan siang warteg'),
    ('2026-10-14', N'Dompet tunai', N'Transportasi & Bensin', 50000, N'Parkir dan tol'),
    ('2026-10-15', N'Rekening BCA', N'Sewa & Tagihan', 450000, N'Listrik dan air'),
    ('2026-10-16', N'GoPay', N'Makanan & Minuman', 120000, N'Kopi dan snack kerja kelompok'),
    ('2026-10-17', N'Rekening BCA', N'Belanja Bulanan', 640000, N'Belanja mingguan'),
    ('2026-10-18', N'ShopeePay', N'Hiburan & Liburan', 54000, N'Langganan musik dan video'),
    ('2026-10-19', N'Dompet tunai', N'Makanan & Minuman', 75000, N'Sarapan akhir pekan'),
    ('2026-10-20', N'Rekening BCA', N'Kesehatan', 320000, N'Periksa dokter dan obat'),
    ('2026-10-21', N'GoPay', N'Transportasi & Bensin', 38000, N'Ojek online'),
    ('2026-10-22', N'Rekening Mandiri', N'Pendidikan', 1200000, N'Buku dan modul kuliah'),
    ('2026-10-23', N'Rekening BCA', N'Makanan & Minuman', 210000, N'Makan malam bersama teman'),
    ('2026-10-24', N'ShopeePay', N'Belanja Bulanan', 175000, N'Belanja perlengkapan kos'),
    ('2026-10-26', N'Rekening BCA', N'Pemasukan lainnya', 350000, N'Cashback dan refund'),
    ('2026-10-27', N'Rekening Mandiri', N'Proyek Freelance', 2000000, N'Proyek desain poster'),
    ('2026-10-28', N'GoPay', N'Makanan & Minuman', 95000, N'Pesan antar makan malam'),
    ('2026-10-29', N'Dompet tunai', N'Transportasi & Bensin', 60000, N'Bensin motor'),
    ('2026-10-31', N'Rekening BCA', N'Hadiah & Donasi', 200000, N'Donasi kegiatan kampus'),
    ('2026-11-01', N'Rekening BCA', N'Gaji & Tunjangan', 15000000, N'Gaji bulanan November 2026'),
    ('2026-11-02', N'Rekening BCA', N'Sewa & Tagihan', 3100000, N'Sewa kos dan internet'),
    ('2026-11-03', N'GoPay', N'Makanan & Minuman', 140000, N'Makan harian dan kopi'),
    ('2026-11-04', N'Rekening BCA', N'Belanja Bulanan', 2050000, N'Belanja bulanan supermarket'),
    ('2026-11-05', N'Dompet tunai', N'Transportasi & Bensin', 70000, N'Bensin dan parkir'),
    ('2026-11-06', N'ShopeePay', N'Hiburan & Liburan', 65000, N'Langganan streaming'),
    ('2026-11-07', N'GoPay', N'Makanan & Minuman', 180000, N'Makan bersama keluarga'),
    ('2026-11-08', N'Rekening BCA', N'Kesehatan', 150000, N'Vitamin dan apotek'),
    ('2026-11-09', N'Dompet tunai', N'Makanan & Minuman', 90000, N'Sarapan dan jajan'),
    ('2026-11-10', N'Rekening BCA', N'Pendidikan', 750000, N'Kursus online pemrograman'),
    ('2026-11-11', N'Rekening Mandiri', N'Proyek Freelance', 3000000, N'Proyek website toko online'),
    ('2026-11-12', N'GoPay', N'Transportasi & Bensin', 45000, N'Ojek online'),
    ('2026-11-13', N'Rekening BCA', N'Hiburan & Liburan', 450000, N'Tiket nonton dan jalan-jalan'),
    ('2026-11-14', N'ShopeePay', N'Belanja Bulanan', 230000, N'Belanja online alat tulis'),
    ('2026-11-15', N'Rekening BCA', N'Makanan & Minuman', 260000, N'Makan malam keluarga besar'),
    ('2026-11-16', N'Dompet tunai', N'Makanan & Minuman', 55000, N'Makan siang kantin'),
    ('2026-11-17', N'Rekening BCA', N'Belanja Bulanan', 320000, N'Belanja kebutuhan dapur'),
    ('2026-11-18', N'GoPay', N'Makanan & Minuman', 125000, N'Pesan antar akhir pekan'),
    ('2026-11-19', N'Rekening BCA', N'Sewa & Tagihan', 275000, N'Pulsa dan paket data'),
    ('2026-11-20', N'Rekening Mandiri', N'Pendidikan', 500000, N'Iuran praktikum dan fotokopi'),
    ('2026-11-21', N'Dompet tunai', N'Transportasi & Bensin', 80000, N'Bensin motor'),
    ('2026-11-22', N'Rekening BCA', N'Hadiah & Donasi', 300000, N'Kado ulang tahun teman'),
    ('2026-11-23', N'GoPay', N'Makanan & Minuman', 70000, N'Sarapan bubur'),
    ('2026-11-24', N'Rekening BCA', N'Pemasukan lainnya', 500000, N'Bonus kecil dari proyek kampus'),
    ('2026-11-25', N'GoPay', N'Hiburan & Liburan', 120000, N'Main game dan top up'),
    ('2026-11-26', N'Rekening BCA', N'Lainnya', 90000, N'Biaya fotokopi dan materai');

    INSERT INTO dbo.transactions (user_id, wallet_id, category_id, amount, type, tx_date, note)
    SELECT 1, w.id, c.id, t.amount, c.type, t.tx_date, t.note
    FROM @t t
    JOIN dbo.wallets    w ON w.user_id = 1 AND w.name = t.wallet
    JOIN dbo.categories c ON c.user_id = 1 AND c.name = t.category
    ORDER BY t.tx_date;

    /* Pindah dana antar dompet */
    DECLARE @x TABLE (tx_date DATE, from_w NVARCHAR(30), to_w NVARCHAR(30), amount DECIMAL(18,2), fee DECIMAL(18,2), note NVARCHAR(100));
    INSERT INTO @x (tx_date, from_w, to_w, amount, fee, note) VALUES
    ('2026-10-15', N'Rekening BCA', N'Dompet tunai', 1000000, 0, N'Tarik tunai untuk uang jajan'),
    ('2026-10-30', N'Rekening BCA', N'GoPay', 300000, 1000, N'Isi saldo GoPay'),
    ('2026-11-03', N'Rekening BCA', N'Rekening Mandiri', 5000000, 6500, N'Transfer antarbank ke Mandiri'),
    ('2026-11-08', N'Dompet tunai', N'Rekening BCA', 500000, 0, N'Setor tunai ke BCA'),
    ('2026-11-12', N'Rekening BCA', N'ShopeePay', 200000, 1500, N'Isi saldo ShopeePay'),
    ('2026-11-18', N'Rekening Mandiri', N'Rekening BCA', 2000000, 2500, N'Pindah saldo Mandiri ke BCA');

    INSERT INTO dbo.transfers (user_id, from_wallet_id, to_wallet_id, amount, fee, tx_date, note)
    SELECT 1, wf.id, wt.id, x.amount, x.fee, x.tx_date, x.note
    FROM @x x
    JOIN dbo.wallets wf ON wf.user_id = 1 AND wf.name = x.from_w
    JOIN dbo.wallets wt ON wt.user_id = 1 AND wt.name = x.to_w
    ORDER BY x.tx_date;

    /* Biaya admin pindah dana dicatat sebagai pengeluaran dan ditautkan ke pindah dananya */
    INSERT INTO dbo.transactions (user_id, wallet_id, category_id, amount, type, tx_date, note, transfer_id)
    SELECT 1, wf.id, c.id, x.fee, 'expense', x.tx_date, LEFT(N'Biaya admin: ' + x.note, 120), tr.id
    FROM @x x
    JOIN dbo.wallets    wf ON wf.user_id = 1 AND wf.name = x.from_w
    JOIN dbo.categories c  ON c.user_id = 1 AND c.name = N'Biaya admin'
    JOIN dbo.transfers  tr ON tr.user_id = 1 AND tr.from_wallet_id = wf.id
                          AND tr.tx_date = x.tx_date AND tr.note = x.note
    WHERE x.fee > 0;

    COMMIT TRANSACTION;
    PRINT N'Data dummy berhasil dimasukkan.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    PRINT N'Gagal, semua perubahan dibatalkan.';
    THROW;
END CATCH;
GO

/* ---------- Pemeriksaan (jalankan setelah skrip selesai) ----------
   Angka di bawah berlaku bila database dibuat dari fintrack.sql dan belum diubah. */

-- 1) Saldo per dompet: Dompet tunai 1.420.000 | Rekening BCA 62.223.500 | GoPay 382.000
--                      Rekening Mandiri 9.297.500 | ShopeePay 176.000
SELECT w.name AS dompet,
       w.opening_balance
         + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
                     FROM dbo.transactions t WHERE t.wallet_id = w.id), 0)
         + COALESCE((SELECT SUM(x.amount) FROM dbo.transfers x WHERE x.to_wallet_id = w.id), 0)
         - COALESCE((SELECT SUM(x.amount) FROM dbo.transfers x WHERE x.from_wallet_id = w.id), 0) AS saldo
FROM dbo.wallets w
ORDER BY w.id;

-- 2) Ringkasan per bulan: Oktober pemasukan 20.850.000 / pengeluaran 15.025.500; November pemasukan 18.500.000 / pengeluaran 9.525.500
SELECT FORMAT(tx_date, 'yyyy-MM') AS bulan,
       SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END) AS pemasukan,
       SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS pengeluaran
FROM dbo.transactions
WHERE tx_date >= '2026-05-01'
GROUP BY FORMAT(tx_date, 'yyyy-MM')
ORDER BY bulan;

-- 3) Total saldo semua dompet: 73.499.000
SELECT (SELECT SUM(opening_balance) FROM dbo.wallets)
     + (SELECT SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) FROM dbo.transactions) AS total_saldo;
GO
