/* FinTrack - hapus akun sementara buatan pengujian (npm test).
   Biasanya tests/run.js sudah menghapusnya otomatis. Pakai skrip ini hanya bila
   pengujian berhenti di tengah jalan. Akun demo dan admin tidak tersentuh. */
USE fintrack;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DECLARE @ids TABLE (id INT);
INSERT INTO @ids SELECT id FROM dbo.users WHERE email LIKE N'%.uji@example.test' AND role = 'member';
DELETE FROM dbo.sessions WHERE user_id IN (SELECT id FROM @ids);
DELETE FROM dbo.observers WHERE observer_id IN (SELECT id FROM @ids) OR owner_id IN (SELECT id FROM @ids);
DELETE FROM dbo.invitations WHERE owner_id IN (SELECT id FROM @ids) OR used_by IN (SELECT id FROM @ids);
DELETE FROM dbo.budgets WHERE user_id IN (SELECT id FROM @ids);
DELETE FROM dbo.transactions WHERE user_id IN (SELECT id FROM @ids);
DELETE FROM dbo.transfers WHERE user_id IN (SELECT id FROM @ids);
DELETE FROM dbo.categories WHERE user_id IN (SELECT id FROM @ids);
DELETE FROM dbo.wallets WHERE user_id IN (SELECT id FROM @ids);
DELETE FROM dbo.users WHERE id IN (SELECT id FROM @ids);
COMMIT TRANSACTION;
SELECT COUNT(*) AS akun_dihapus FROM @ids;
