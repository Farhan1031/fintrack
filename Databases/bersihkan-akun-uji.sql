/* FinTrack - hapus akun sementara buatan pengujian (npm test).
   Biasanya tests/run.js sudah menghapusnya otomatis. Pakai skrip ini hanya bila
   pengujian berhenti di tengah jalan:  mariadb -u root fintrack < Databases/bersihkan-akun-uji.sql
   Akun demo dan admin tidak tersentuh. */
START TRANSACTION;
CREATE TEMPORARY TABLE uji_ids AS
    SELECT id FROM users WHERE email LIKE '%.uji@example.test' AND role = 'member';
DELETE FROM sessions     WHERE user_id IN (SELECT id FROM uji_ids);
DELETE FROM observers    WHERE observer_id IN (SELECT id FROM uji_ids);
DELETE FROM observers    WHERE owner_id IN (SELECT id FROM uji_ids);
DELETE FROM invitations  WHERE owner_id IN (SELECT id FROM uji_ids);
DELETE FROM invitations  WHERE used_by IN (SELECT id FROM uji_ids);
DELETE FROM budgets      WHERE user_id IN (SELECT id FROM uji_ids);
DELETE FROM transactions WHERE user_id IN (SELECT id FROM uji_ids);
DELETE FROM transfers    WHERE user_id IN (SELECT id FROM uji_ids);
DELETE FROM categories   WHERE user_id IN (SELECT id FROM uji_ids);
DELETE FROM wallets      WHERE user_id IN (SELECT id FROM uji_ids);
DELETE FROM users        WHERE id IN (SELECT id FROM uji_ids);
SELECT COUNT(*) AS akun_dihapus FROM uji_ids;
DROP TEMPORARY TABLE uji_ids;
COMMIT;
