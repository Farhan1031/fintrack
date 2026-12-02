"use strict";

/* Uji fitur Ganti kata sandi */
const { ADMIN, testEmail, call, cookieOf, err } = require("./helper");

module.exports = async function (t) {
  const check = t.check;
  const EMAIL = testEmail("dina");

  let r = await call("POST", "/api/auth/register", { name: "Dina Uji", email: EMAIL, password: "dinalama2026" });
  const laptop = cookieOf(r);
  r = await call("POST", "/api/auth/login", { email: EMAIL, password: "dinalama2026" });
  const hp = cookieOf(r);

  r = await call("POST", "/api/auth/password", { currentPassword: "x", newPassword: "dinabaru2026" });
  check("tanpa login ditolak", r.status === 401, err(r));
  r = await call("POST", "/api/auth/password", { currentPassword: "salah123", newPassword: "dinabaru2026" }, laptop);
  check("kata sandi saat ini salah", r.status === 400 && /saat ini salah/.test(err(r)), err(r));
  r = await call("POST", "/api/auth/password", { currentPassword: "dinalama2026", newPassword: "pendek1" }, laptop);
  check("kata sandi baru terlalu pendek", r.status === 400, err(r));
  r = await call("POST", "/api/auth/password", { currentPassword: "dinalama2026", newPassword: "tanpaangka" }, laptop);
  check("kata sandi baru tanpa angka", r.status === 400, err(r));
  r = await call("POST", "/api/auth/password", { currentPassword: "dinalama2026", newPassword: "dinalama2026" }, laptop);
  check("kata sandi baru sama dengan yang lama", r.status === 400, err(r));
  r = await call("POST", "/api/auth/password", { currentPassword: "dinalama2026", newPassword: "dinabaru2026" }, laptop, { Origin: "http://evil.example" });
  check("permintaan dari situs lain ditolak", r.status === 403, err(r));

  r = await call("POST", "/api/auth/password", { currentPassword: "dinalama2026", newPassword: "dinabaru2026" }, laptop);
  check("ganti kata sandi berhasil", r.status === 200, err(r));
  r = await call("GET", "/api/bootstrap", null, laptop);
  check("sesi perangkat ini tetap berlaku", r.status === 200, err(r));
  r = await call("GET", "/api/bootstrap", null, hp);
  check("sesi perangkat lain diakhiri", r.status === 401, err(r));
  r = await call("POST", "/api/auth/login", { email: EMAIL, password: "dinalama2026" });
  check("kata sandi lama ditolak", r.status === 401, err(r));
  r = await call("POST", "/api/auth/login", { email: EMAIL, password: "dinabaru2026" });
  check("kata sandi baru berlaku", r.status === 200, err(r));

  for (let i = 0; i < 5; i++) {
    await call("POST", "/api/auth/password", { currentPassword: "tebak" + i + "xx", newPassword: "dinalain2026" }, laptop);
  }
  r = await call("POST", "/api/auth/password", { currentPassword: "dinabaru2026", newPassword: "dinalain2026" }, laptop);
  check("setelah 5 kali salah, percobaan ditunda = 429", r.status === 429, err(r));

  /* Admin juga bisa mengganti kata sandi; setelah itu dikembalikan ke sandi demo */
  r = await call("POST", "/api/auth/login", ADMIN);
  const admin = cookieOf(r);
  r = await call("POST", "/api/auth/password", { currentPassword: ADMIN.password, newPassword: "adminbaru2026" }, admin);
  check("admin mengganti kata sandi", r.status === 200, err(r));
  r = await call("POST", "/api/auth/password", { currentPassword: "adminbaru2026", newPassword: ADMIN.password }, admin);
  check("kata sandi demo admin dikembalikan", r.status === 200, err(r));

  await call("POST", "/api/auth/logout", null, laptop);
  await call("POST", "/api/auth/logout", null, admin);
};
