"use strict";

/*
 * FinTrack - menjalankan semua pengujian API.
 *
 *   1. Jalankan server dulu: npm start  (atau FinTrack.bat)
 *   2. Di terminal lain:     npm test
 *
 * Pengujian membuat akun sementara berakhiran @example.test. Setelah selesai,
 * akun-akun itu beserta seluruh datanya dihapus lagi dari database, sehingga
 * data demo tetap seperti semula.
 */
const path = require("node:path");
const sql = require("mssql");
const { BASE } = require("./helper");

require("../Server/env").load(path.join(__dirname, "..", ".env"));

const SUITES = [
  ["Login dan registrasi", require("./auth.test")],
  ["Pengamat", require("./observer.test")],
  ["Admin", require("./admin.test")],
  ["Ganti kata sandi", require("./password.test")]
];

const CLEANUP = `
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
SELECT COUNT(*) AS removed FROM @ids;`;

async function cleanup() {
  const pool = await new sql.ConnectionPool({
    server: process.env.DB_SERVER || "localhost",
    port: Number(process.env.DB_PORT || 1433),
    database: process.env.DB_NAME || "fintrack",
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: { encrypt: true, trustServerCertificate: true }
  }).connect();
  try {
    const result = await pool.request().query(CLEANUP);
    return result.recordset[0].removed;
  } finally {
    await pool.close();
  }
}

async function main() {
  try {
    await fetch(BASE + "/index.html");
  } catch (error) {
    console.error("Server tidak bisa dihubungi di " + BASE + ". Jalankan dulu: npm start");
    process.exit(1);
  }

  let passed = 0;
  let total = 0;
  for (const [name, run] of SUITES) {
    const results = [];
    const t = { check: (label, cond, extra) => results.push({ ok: !!cond, label: label, extra: extra }) };
    console.log("\n== " + name + " ==");
    try {
      await run(t);
    } catch (error) {
      results.push({ ok: false, label: "uji berhenti karena error", extra: error.message });
    }
    results.forEach((r) => {
      console.log((r.ok ? "  LULUS " : "  GAGAL ") + r.label + (!r.ok && r.extra !== undefined ? "  -> " + r.extra : ""));
    });
    passed += results.filter((r) => r.ok).length;
    total += results.length;
  }

  try {
    const removed = await cleanup();
    console.log("\nAkun uji yang dihapus: " + removed);
  } catch (error) {
    console.log("\nAkun uji belum terhapus (" + error.message + ").");
    console.log("Hapus manual dengan Databases/bersihkan-akun-uji.sql.");
  }

  console.log("\nHasil: " + passed + "/" + total + " lulus");
  process.exit(passed === total ? 0 : 1);
}

main();
