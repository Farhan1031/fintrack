"use strict";

/* Uji aktor Pengamat: kode undangan, akses hanya lihat, dan pencabutan akses */
const { DEMO, testEmail, call, cookieOf, err } = require("./helper");

module.exports = async function (t) {
  const check = t.check;
  const AYAH = testEmail("ayah");
  const LAIN = testEmail("lain");

  /* Pemilik = akun demo; Ayah = akun uji baru */
  let r = await call("POST", "/api/auth/login", DEMO);
  const owner = cookieOf(r);
  const ownerId = r.data.user.id;

  r = await call("GET", "/api/sharing", null, owner);
  check("GET sharing", r.status === 200 && Array.isArray(r.data.observers), err(r));

  r = await call("POST", "/api/sharing/invitation", null, owner);
  const code1 = r.data.invitation && r.data.invitation.code;
  check("buat kode undangan 8 karakter", r.status === 201 && /^[A-Z2-9]{8}$/.test(code1), code1);
  const exp = new Date(r.data.invitation.expiresAt).getTime() - Date.now();
  check("kode berlaku sekitar 24 jam", exp > 23.9 * 3600e3 && exp < 24.1 * 3600e3, (exp / 3600e3).toFixed(2) + " jam");

  r = await call("POST", "/api/sharing/invitation", null, owner);
  const code2 = r.data.invitation.code;
  check("kode baru menggantikan kode lama", code2 !== code1);

  r = await call("POST", "/api/sharing/redeem", { code: code2 }, owner);
  check("tidak bisa memakai kode sendiri", r.status === 400, err(r));

  r = await call("POST", "/api/auth/register", { name: "Ayah Uji", email: AYAH, password: "ayahuji2026", inviteCode: code1 });
  check("registrasi dengan kode lama ditolak", r.status === 404, err(r));
  r = await call("POST", "/api/auth/login", { email: AYAH, password: "ayahuji2026" });
  check("akun tidak terbuat bila kode salah", r.status === 401, r.status);

  /* Kode boleh ditulis huruf kecil dan memakai strip */
  const pretty = (code2.slice(0, 4) + "-" + code2.slice(4)).toLowerCase();
  r = await call("POST", "/api/auth/register", { name: "Ayah Uji", email: AYAH, password: "ayahuji2026", inviteCode: pretty });
  const ayah = cookieOf(r);
  const ayahId = r.data && r.data.user && r.data.user.id;
  check("registrasi dengan kode langsung menjadi pengamat", r.status === 201 && r.data.observing && r.data.observing.id === ownerId, err(r));

  r = await call("POST", "/api/sharing/redeem", { code: code2 }, ayah);
  check("kode yang sama tidak bisa dipakai lagi", r.status === 409 || r.status === 410, err(r));

  r = await call("GET", "/api/sharing", null, owner);
  check("pemilik melihat Ayah di daftar pengamat", r.data.observers.some((p) => p.id === ayahId) && r.data.invitation === null);

  r = await call("GET", "/api/bootstrap", null, ayah);
  check("data Ayah sendiri kosong dan bisa diubah",
    r.data.readOnly === false && r.data.transactions.length === 0 && r.data.observing.some((p) => p.id === ownerId),
    "readOnly=" + r.data.readOnly + " tx=" + r.data.transactions.length);

  r = await call("GET", "/api/bootstrap?owner=" + ownerId, null, ayah);
  check("Ayah melihat keuangan pemilik dalam mode hanya lihat",
    r.status === 200 && r.data.readOnly === true && r.data.viewing.id === ownerId && r.data.transactions.length > 0,
    "readOnly=" + (r.data && r.data.readOnly));

  /* Penulisan oleh Ayah selalu ke data Ayah sendiri, tidak pernah ke data pemilik */
  const ownerWallet = r.data.wallets[0].id;
  const ownerTxId = r.data.transactions[0].id;
  await call("POST", "/api/wallets?owner=" + ownerId, { name: "Dompet Titipan", openingBalance: 0 }, ayah);
  r = await call("GET", "/api/bootstrap?owner=" + ownerId, null, ayah);
  check("?owner tidak membuat Ayah bisa menulis ke data pemilik", !r.data.wallets.some((w) => w.name === "Dompet Titipan"));
  r = await call("DELETE", "/api/transactions/" + ownerTxId, null, ayah);
  check("Ayah tidak bisa menghapus transaksi pemilik", r.status === 404, err(r));
  r = await call("PUT", "/api/wallets/" + ownerWallet, { name: "Diubah", openingBalance: 1 }, ayah);
  check("Ayah tidak bisa mengubah dompet pemilik", r.status === 404, err(r));

  r = await call("POST", "/api/auth/register", { name: "Orang Lain", email: LAIN, password: "oranglain2026" });
  const lain = cookieOf(r);
  r = await call("GET", "/api/bootstrap?owner=" + ownerId, null, lain);
  check("akun tanpa hubungan ditolak = 403", r.status === 403, err(r));
  r = await call("GET", "/api/bootstrap?owner=abc", null, lain);
  check("owner tidak valid = 400", r.status === 400, err(r));

  r = await call("DELETE", "/api/sharing/observers/" + ayahId, null, owner);
  check("pemilik menghentikan akses Ayah", r.status === 200, err(r));
  r = await call("GET", "/api/bootstrap?owner=" + ownerId, null, ayah);
  check("setelah dicabut, Ayah tidak bisa melihat lagi", r.status === 403, err(r));

  r = await call("POST", "/api/sharing/invitation", null, owner);
  const code3 = r.data.invitation.code;
  r = await call("POST", "/api/sharing/redeem", { code: code3 }, ayah);
  check("memakai kode lewat menu Pengamat", r.status === 201 && r.data.owner.id === ownerId, err(r));
  r = await call("DELETE", "/api/sharing/observing/" + ownerId, null, ayah);
  check("Ayah berhenti mengamati sendiri", r.status === 200, err(r));
  r = await call("GET", "/api/sharing", null, owner);
  check("Ayah tidak ada lagi di daftar pengamat", !r.data.observers.some((p) => p.id === ayahId));

  r = await call("POST", "/api/sharing/redeem", { code: "ZZZZZZZZ" }, lain);
  check("kode yang tidak ada = 404", r.status === 404, err(r));
  r = await call("POST", "/api/sharing/redeem", { code: "abc" }, lain);
  check("format kode salah = 400", r.status === 400, err(r));

  await call("POST", "/api/auth/logout", null, owner);
  await call("POST", "/api/auth/logout", null, ayah);
  await call("POST", "/api/auth/logout", null, lain);
};
