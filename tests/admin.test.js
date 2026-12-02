"use strict";

/* Uji aktor Admin: pemisahan halaman, kelola pengguna, dan kategori bawaan */
const { ADMIN, testEmail, call, cookieOf, err } = require("./helper");

module.exports = async function (t) {
  const check = t.check;
  const BUDI = testEmail("budi");
  const CITRA = testEmail("citra");

  let r = await call("POST", "/api/auth/login", ADMIN);
  const admin = cookieOf(r);
  check("admin login dengan peran admin", r.status === 200 && r.data.user.role === "admin", err(r));
  const adminId = r.data.user.id;

  r = await call("GET", "/", null, admin);
  check("admin di halaman login dialihkan ke ringkasan", r.status === 302 && r.location === "/pages/admin-ringkasan.html", r.location);
  r = await call("GET", "/pages/dashboard.html", null, admin);
  check("admin membuka dashboard dialihkan ke ringkasan", r.status === 302 && r.location === "/pages/admin-ringkasan.html", r.location);
  r = await call("GET", "/pages/admin-pengguna.html", null, admin);
  check("admin membuka halaman admin", r.status === 200, r.status);
  r = await call("GET", "/pages/admin-pengguna.html");
  check("tamu membuka halaman admin dialihkan ke login", r.status === 302 && r.location === "/index.html", r.location);

  /* Admin tidak punya akses ke data keuangan */
  r = await call("GET", "/api/bootstrap", null, admin);
  check("admin tidak bisa membuka data keuangan", r.status === 403, err(r));
  r = await call("GET", "/api/bootstrap?owner=1", null, admin);
  check("admin tidak bisa melihat keuangan pengguna lain", r.status === 403, err(r));
  r = await call("GET", "/api/sharing", null, admin);
  check("admin tidak punya fitur pengamat", r.status === 403, err(r));

  r = await call("GET", "/api/admin/summary", null, admin);
  check("ringkasan sistem", r.status === 200 && r.data.members >= 1 && Array.isArray(r.data.transactionsPerMonth), err(r));
  check("ringkasan tanpa nominal uang", !/amount|balance|saldo/i.test(JSON.stringify(r.data)));

  r = await call("POST", "/api/auth/register", { name: "Budi Uji", email: BUDI, password: "budiuji2026" });
  let budi = cookieOf(r);
  const budiId = r.data.user.id;

  r = await call("GET", "/api/admin/summary", null, budi);
  check("pengguna biasa tidak bisa membuka API admin", r.status === 403, err(r));
  r = await call("GET", "/pages/admin-ringkasan.html", null, budi);
  check("pengguna biasa membuka halaman admin dialihkan ke dashboard", r.status === 302 && r.location === "/pages/dashboard.html", r.location);

  r = await call("GET", "/api/admin/users", null, admin);
  const listed = r.data.users.find((u) => u.id === budiId);
  check("daftar akun memuat akun baru", r.status === 200 && listed && listed.active === true && /^\d{4}-\d{2}-\d{2}$/.test(listed.created));
  check("daftar akun tanpa hash kata sandi", !JSON.stringify(r.data).includes("scrypt"));

  r = await call("PUT", "/api/admin/users/" + budiId + "/status", { active: false }, admin);
  check("nonaktifkan akun", r.status === 200 && r.data.active === false, err(r));
  r = await call("GET", "/api/bootstrap", null, budi);
  check("sesi akun nonaktif langsung berakhir", r.status === 401, err(r));
  r = await call("POST", "/api/auth/login", { email: BUDI, password: "budiuji2026" });
  check("akun nonaktif tidak bisa login", r.status === 403, err(r));

  r = await call("PUT", "/api/admin/users/" + budiId + "/status", { active: "ya" }, admin);
  check("status bukan boolean ditolak", r.status === 400, err(r));
  r = await call("PUT", "/api/admin/users/" + budiId + "/status", { active: true }, admin);
  check("aktifkan akun lagi", r.status === 200 && r.data.active === true, err(r));

  r = await call("POST", "/api/auth/login", { email: BUDI, password: "budiuji2026" });
  budi = cookieOf(r);
  r = await call("POST", "/api/admin/users/" + budiId + "/reset-password", null, admin);
  const temp = r.data && r.data.password;
  check("reset kata sandi memberi sandi sementara 10 karakter", r.status === 200 && /^[a-z2-9]{10}$/.test(temp) && /\d/.test(temp), temp ? "ok" : err(r));
  r = await call("GET", "/api/bootstrap", null, budi);
  check("reset mengakhiri sesi pengguna", r.status === 401, err(r));
  r = await call("POST", "/api/auth/login", { email: BUDI, password: "budiuji2026" });
  check("kata sandi lama ditolak", r.status === 401, err(r));
  r = await call("POST", "/api/auth/login", { email: BUDI, password: temp });
  check("kata sandi sementara berlaku", r.status === 200, err(r));
  budi = cookieOf(r);

  r = await call("PUT", "/api/admin/users/" + adminId + "/status", { active: false }, admin);
  check("akun admin tidak bisa dinonaktifkan", r.status === 400, err(r));
  r = await call("POST", "/api/admin/users/" + adminId + "/reset-password", null, admin);
  check("akun admin tidak bisa di-reset", r.status === 400, err(r));
  r = await call("PUT", "/api/admin/users/999999/status", { active: false }, admin);
  check("akun yang tidak ada = 404", r.status === 404, err(r));

  r = await call("GET", "/api/admin/categories", null, admin);
  const before = r.data.categories.length;
  const locked = r.data.categories.find((c) => c.locked);
  check("daftar kategori bawaan", r.status === 200 && before >= 3, before);
  const catName = "Pendidikan Uji " + Date.now().toString(36);
  r = await call("POST", "/api/admin/categories", { name: catName, type: "expense", color: "#123ABC" }, admin);
  const newCat = r.data && r.data.id;
  check("tambah kategori bawaan (warna disimpan huruf kecil)", r.status === 201 && r.data.color === "#123abc", err(r));
  r = await call("POST", "/api/admin/categories", { name: catName.toLowerCase(), type: "income" }, admin);
  check("nama kembar ditolak", r.status === 400, err(r));
  r = await call("POST", "/api/admin/categories", { name: "Warna Salah", type: "income", color: "merah" }, admin);
  check("warna tidak valid ditolak", r.status === 400, err(r));
  r = await call("PUT", "/api/admin/categories/" + newCat, { name: catName + " Anak", type: "expense" }, admin);
  check("ubah kategori bawaan, warna lama dipertahankan", r.status === 200 && r.data.color === "#123abc", err(r));
  r = await call("PUT", "/api/admin/categories/" + locked.id, { name: "Ganti", type: "expense" }, admin);
  check("kategori terkunci tidak bisa diubah", r.status === 400, err(r));
  r = await call("DELETE", "/api/admin/categories/" + locked.id, null, admin);
  check("kategori terkunci tidak bisa dihapus", r.status === 400, err(r));

  r = await call("POST", "/api/auth/register", { name: "Citra Uji", email: CITRA, password: "citrauji2026" });
  const citra = cookieOf(r);
  r = await call("GET", "/api/bootstrap", null, citra);
  check("akun baru mendapat kategori bawaan baru", r.data.categories.some((c) => c.name === catName + " Anak"));
  r = await call("GET", "/api/bootstrap", null, budi);
  check("akun lama tidak berubah", !r.data.categories.some((c) => c.name === catName + " Anak"));

  r = await call("DELETE", "/api/admin/categories/" + newCat, null, admin);
  check("hapus kategori bawaan", r.status === 200, err(r));
  r = await call("GET", "/api/admin/categories", null, admin);
  check("jumlah kategori bawaan kembali seperti semula", r.data.categories.length === before, r.data.categories.length);

  r = await call("PUT", "/api/admin/users/" + budiId + "/status", { active: false }, admin, { Origin: "http://evil.example" });
  check("permintaan admin dari situs lain ditolak", r.status === 403, r.status);

  await call("POST", "/api/auth/logout", null, admin);
  await call("POST", "/api/auth/logout", null, budi);
  await call("POST", "/api/auth/logout", null, citra);
};
