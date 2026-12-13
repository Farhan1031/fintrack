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
const mysql = require("mysql2/promise");
const { BASE } = require("./helper");

require("../Server/env").load(path.join(__dirname, "..", ".env"));

const SUITES = [
  ["Login dan registrasi", require("./auth.test")],
  ["Pengamat", require("./observer.test")],
  ["Admin", require("./admin.test")],
  ["Ganti kata sandi", require("./password.test")]
];

/* Hapus akun uji beserta seluruh datanya (sama dengan Databases/bersihkan-akun-uji.sql) */
const UJI = "SELECT id FROM users WHERE email LIKE '%.uji@example.test' AND role = 'member'";
const CLEANUP = [
  "DELETE FROM sessions WHERE user_id IN (" + UJI + ")",
  "DELETE FROM observers WHERE observer_id IN (" + UJI + ") OR owner_id IN (" + UJI + ")",
  "DELETE FROM invitations WHERE owner_id IN (" + UJI + ") OR used_by IN (" + UJI + ")",
  "DELETE FROM budgets WHERE user_id IN (" + UJI + ")",
  "DELETE FROM transactions WHERE user_id IN (" + UJI + ")",
  "DELETE FROM transfers WHERE user_id IN (" + UJI + ")",
  "DELETE FROM categories WHERE user_id IN (" + UJI + ")",
  "DELETE FROM wallets WHERE user_id IN (" + UJI + ")"
];

async function cleanup() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || "fintrack",
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
  });
  try {
    await connection.beginTransaction();
    for (const text of CLEANUP) {
      await connection.query(text);
    }
    const [result] = await connection.query(
      "DELETE FROM users WHERE email LIKE '%.uji@example.test' AND role = 'member'"
    );
    await connection.commit();
    return result.affectedRows;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    await connection.end();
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
