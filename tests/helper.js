"use strict";

/* Alat bantu bersama untuk pengujian API FinTrack.
   Pengujian memanggil server yang sedang berjalan lewat HTTP, persis seperti browser. */

const BASE = process.env.FT_TEST_URL || "http://localhost:3000";

/* Akun demo dari Databases/fintrack.sql dan Databases/migrasi-admin.sql */
const DEMO = { email: "farhan@mail.com", password: "fintrack123" };
const ADMIN = { email: "admin@mail.com", password: "admin12345" };

/* Akun uji selalu berakhiran @example.test dan dihapus lagi oleh run.js.
   Akhiran acak membuat setiap putaran memakai email baru, sehingga batas percobaan
   login dari putaran sebelumnya tidak ikut terbawa. */
const RUN_ID = Date.now().toString(36);
function testEmail(name) {
  return name + "." + RUN_ID + ".uji@example.test";
}

async function call(method, path, body, cookie, headers) {
  const res = await fetch(BASE + path, {
    method: method,
    redirect: "manual",
    headers: Object.assign({ "Content-Type": "application/json" }, cookie ? { Cookie: cookie } : {}, headers || {}),
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try {
    data = await res.json();
  } catch (error) {
    /* bukan JSON, misalnya pengalihan halaman */
  }
  return { status: res.status, data: data, setCookie: res.headers.get("set-cookie"), location: res.headers.get("location") };
}

const cookieOf = (r) => (r.setCookie || "").split(";")[0];
const err = (r) => (r.data && (r.data.error || JSON.stringify(r.data))) || r.status;

module.exports = { BASE, DEMO, ADMIN, testEmail, call, cookieOf, err };
