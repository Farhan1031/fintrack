"use strict";

/* Uji login, registrasi, sesi, isolasi data antar akun, dan perlindungan CSRF */
const { DEMO, testEmail, call, cookieOf, err } = require("./helper");

module.exports = async function (t) {
  const check = t.check;
  const EMAIL = testEmail("uji");

  let r = await call("GET", "/api/bootstrap");
  check("bootstrap tanpa login = 401", r.status === 401, r.status);

  r = await call("GET", "/pages/dashboard.html");
  check("halaman dashboard tanpa login dialihkan ke login", r.status === 302 && r.location === "/index.html", r.status + " " + r.location);

  r = await call("GET", "/pages/registrasi.html");
  check("halaman registrasi terbuka tanpa login", r.status === 200, r.status);

  r = await call("POST", "/api/auth/login", { email: "tidakada." + EMAIL, password: "apaSaja1" });
  check("login email tidak terdaftar = 401 dengan pesan umum", r.status === 401 && r.data.error === "Email atau kata sandi salah.", err(r));

  r = await call("POST", "/api/auth/login", { email: DEMO.email.toUpperCase(), password: DEMO.password });
  const demo = cookieOf(r);
  check("login demo berhasil (email huruf besar), cookie HttpOnly", r.status === 200 && /HttpOnly/.test(r.setCookie || ""), r.status);

  r = await call("GET", "/api/bootstrap", null, demo);
  const demoBoot = r.data;
  check("bootstrap demo berisi data", r.status === 200 && demoBoot.transactions.length > 0, "tx=" + (demoBoot && demoBoot.transactions.length));

  r = await call("GET", "/index.html", null, demo);
  check("halaman login saat sudah login dialihkan ke dashboard", r.status === 302 && r.location === "/pages/dashboard.html", r.location);

  r = await call("POST", "/api/auth/register", { name: "Uji Coba", email: DEMO.email, password: "abcdefg1" });
  check("registrasi email terdaftar = 409", r.status === 409, err(r));

  r = await call("POST", "/api/auth/register", { name: "Uji Coba", email: EMAIL, password: "pendek1" });
  check("registrasi kata sandi pendek = 400", r.status === 400, err(r));

  r = await call("POST", "/api/auth/register", { name: "Uji Coba", email: EMAIL, password: "abcdefgh" });
  check("registrasi kata sandi tanpa angka = 400", r.status === 400, err(r));

  r = await call("POST", "/api/auth/register", { name: "  Uji   Coba ", email: EMAIL.toUpperCase(), password: "rahasia123" });
  const uji = cookieOf(r);
  check("registrasi berhasil dan langsung login", r.status === 201 && uji.startsWith("ft_session="), err(r));

  r = await call("GET", "/api/bootstrap", null, uji);
  const ujiData = r.data || {};
  check("akun baru: 0 transaksi, kategori bawaan, 1 dompet, nama dirapikan",
    r.status === 200 && ujiData.transactions.length === 0 && ujiData.categories.length > 0 &&
      ujiData.wallets.length === 1 && ujiData.user.name === "Uji Coba",
    "tx=" + (ujiData.transactions || []).length + " dompet=" + (ujiData.wallets || []).length + " nama=" + (ujiData.user && ujiData.user.name));

  const ujiCat = ujiData.categories.find((c) => c.type === "expense");
  r = await call("POST", "/api/transactions", {
    type: "expense", amount: 1000, date: "2026-11-01", categoryId: ujiCat.id, walletId: demoBoot.wallets[0].id, note: "coba"
  }, uji);
  check("tidak bisa menulis ke dompet akun lain = 400", r.status === 400, err(r));

  r = await call("DELETE", "/api/transactions/" + demoBoot.transactions[0].id, null, uji);
  check("tidak bisa menghapus transaksi akun lain = 404", r.status === 404, err(r));

  r = await call("GET", "/api/bootstrap", null, demo);
  check("data demo tidak berubah", r.data.transactions.length === demoBoot.transactions.length);

  r = await call("POST", "/api/wallets", { name: "Dompet Uji", openingBalance: 1000 }, uji, { Origin: "http://evil.example" });
  check("permintaan dari situs lain ditolak = 403", r.status === 403, err(r));

  r = await call("POST", "/api/auth/logout", null, uji);
  check("logout = 200", r.status === 200, r.status);

  r = await call("GET", "/api/bootstrap", null, uji);
  check("sesi lama tidak berlaku setelah logout = 401", r.status === 401, r.status);

  for (let i = 0; i < 5; i++) {
    await call("POST", "/api/auth/login", { email: EMAIL, password: "salahsalah1" });
  }
  r = await call("POST", "/api/auth/login", { email: EMAIL, password: "rahasia123" });
  check("setelah 5 kali gagal, login diblokir sementara = 429", r.status === 429, err(r));

  await call("POST", "/api/auth/logout", null, demo);
};
