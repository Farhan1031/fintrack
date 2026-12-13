"use strict";

/* Aplikasi HTTP: melayani file statis (index.html, pages/, assets/) dan REST API (/api/...).
   Dibuat sebagai fungsi yang menerima `repo` supaya mudah diuji tanpa database. */
const fs = require("node:fs");
const path = require("node:path");
const auth = require("./auth");

const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIRS = ["pages", "assets"];
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};
const COLOR_PALETTE = ["#38bdf8", "#fb923c", "#a78bfa", "#34d399", "#f9a8d4", "#facc15"];
const TYPES = ["income", "expense"];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ---------- Helper ---------- */
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 100000) {
      throw new HttpError(413, "Data yang dikirim terlalu besar.");
    }
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("bukan objek");
    }
    return parsed;
  } catch (error) {
    throw new HttpError(400, "Format JSON tidak valid.");
  }
}

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, "ID tidak valid.");
  }
  return id;
}

function todayLocal() {
  const d = new Date();
  const pad = (n) => (n < 10 ? "0" + n : String(n));
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function isRealDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  const d = new Date(text + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

/* ---------- Validasi (aturan sama dengan validasi di browser) ---------- */
function cleanTransaction(body, categories, wallets) {
  const type = body.type;
  if (!TYPES.includes(type)) {
    throw new HttpError(400, "Tipe transaksi harus income atau expense.");
  }

  const amount = body.amount;
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new HttpError(400, "Jumlah harus berupa angka bulat lebih dari 0.");
  }
  if (amount > 1000000000) {
    throw new HttpError(400, "Jumlah maksimal Rp 1.000.000.000.");
  }

  const date = body.date;
  if (typeof date !== "string" || !isRealDate(date)) {
    throw new HttpError(400, "Tanggal tidak valid (format YYYY-MM-DD).");
  }
  if (date > todayLocal()) {
    throw new HttpError(400, "Tanggal tidak boleh di masa depan.");
  }

  const category = categories.find((c) => c.id === body.categoryId);
  if (!category) {
    throw new HttpError(400, "Kategori tidak ditemukan.");
  }
  if (category.type !== type) {
    throw new HttpError(400, "Kategori tidak sesuai dengan tipe transaksi.");
  }
  if (!wallets.some((w) => w.id === body.walletId)) {
    throw new HttpError(400, "Dompet tidak ditemukan.");
  }

  const note = body.note === undefined || body.note === null ? "" : body.note;
  if (typeof note !== "string" || note.trim().length > 120) {
    throw new HttpError(400, "Catatan maksimal 120 karakter.");
  }

  return {
    type: type,
    amount: amount,
    date: date,
    categoryId: category.id,
    walletId: body.walletId,
    note: note.trim()
  };
}

function cleanCategory(body, categories, excludeId) {
  if (typeof body.name !== "string") {
    throw new HttpError(400, "Nama kategori wajib diisi.");
  }
  const name = body.name.trim();
  if (name.length < 3 || name.length > 30) {
    throw new HttpError(400, "Nama kategori harus 3 sampai 30 karakter.");
  }
  if (!TYPES.includes(body.type)) {
    throw new HttpError(400, "Tipe kategori harus income atau expense.");
  }
  const duplicate = categories.some(
    (c) => c.id !== excludeId && c.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new HttpError(400, "Nama kategori sudah dipakai.");
  }
  return { name: name, type: body.type };
}

function cleanWallet(body, wallets, excludeId) {
  if (typeof body.name !== "string") {
    throw new HttpError(400, "Nama dompet wajib diisi.");
  }
  const name = body.name.trim();
  if (name.length < 3 || name.length > 30) {
    throw new HttpError(400, "Nama dompet harus 3 sampai 30 karakter.");
  }
  const opening = body.openingBalance === undefined ? 0 : body.openingBalance;
  if (!Number.isInteger(opening) || opening < 0 || opening > 10000000000) {
    throw new HttpError(400, "Saldo awal harus berupa angka bulat 0 sampai Rp 10.000.000.000.");
  }
  const duplicate = wallets.some(
    (w) => w.id !== excludeId && w.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new HttpError(400, "Nama dompet sudah dipakai.");
  }
  return { name: name, openingBalance: opening };
}

const FEE_CATEGORY_NAME = "Biaya admin";

/* Saldo dompet = saldo awal + pemasukan - pengeluaran + dana masuk - dana keluar */
function walletBalance(wallet, transactions, transfers) {
  let balance = wallet.openingBalance;
  transactions.forEach((t) => {
    if (t.walletId === wallet.id) {
      balance += t.type === "income" ? t.amount : -t.amount;
    }
  });
  transfers.forEach((t) => {
    if (t.toWalletId === wallet.id) {
      balance += t.amount;
    }
    if (t.fromWalletId === wallet.id) {
      balance -= t.amount;
    }
  });
  return balance;
}

function cleanTransfer(body, wallets, transactions, transfers) {
  const from = wallets.find((w) => w.id === body.fromWalletId);
  const to = wallets.find((w) => w.id === body.toWalletId);
  if (!from) {
    throw new HttpError(400, "Dompet asal tidak ditemukan.");
  }
  if (!to) {
    throw new HttpError(400, "Dompet tujuan tidak ditemukan.");
  }
  if (from.id === to.id) {
    throw new HttpError(400, "Dompet asal dan tujuan tidak boleh sama.");
  }

  const amount = body.amount;
  if (!Number.isInteger(amount) || amount <= 0 || amount > 1000000000) {
    throw new HttpError(400, "Jumlah harus berupa angka bulat 1 sampai Rp 1.000.000.000.");
  }
  const fee = body.fee === undefined || body.fee === null ? 0 : body.fee;
  if (!Number.isInteger(fee) || fee < 0 || fee > 100000000) {
    throw new HttpError(400, "Biaya admin harus berupa angka bulat 0 sampai Rp 100.000.000.");
  }

  const date = body.date;
  if (typeof date !== "string" || !isRealDate(date)) {
    throw new HttpError(400, "Tanggal tidak valid (format YYYY-MM-DD).");
  }
  if (date > todayLocal()) {
    throw new HttpError(400, "Tanggal tidak boleh di masa depan.");
  }

  const note = body.note === undefined || body.note === null ? "" : body.note;
  if (typeof note !== "string" || note.trim().length > 100) {
    throw new HttpError(400, "Catatan maksimal 100 karakter.");
  }

  const available = walletBalance(from, transactions, transfers);
  if (amount + fee > available) {
    throw new HttpError(400, "Saldo " + from.name + " tidak cukup (saldo Rp " +
      new Intl.NumberFormat("id-ID").format(available) + ", dibutuhkan Rp " +
      new Intl.NumberFormat("id-ID").format(amount + fee) + ").");
  }

  return { fromWalletId: from.id, toWalletId: to.id, amount: amount, fee: fee, date: date, note: note.trim() };
}

/* Kategori "Biaya admin" dibuat otomatis bila belum ada */
async function ensureFeeCategory(repo) {
  const categories = await repo.listCategories();
  const found = categories.find((c) => c.name.toLowerCase() === FEE_CATEGORY_NAME.toLowerCase());
  if (found) {
    return found.id;
  }
  return repo.insertCategory({ name: FEE_CATEGORY_NAME, type: "expense", color: "#94a3b8", locked: true });
}

/* ---------- Akun: registrasi, login, logout ---------- */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const loginLimiter = auth.createLoginLimiter(5, 15 * 60 * 1000);

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function cleanEmail(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!email) {
    throw new HttpError(400, "Email wajib diisi.");
  }
  if (email.length > 150 || !EMAIL_PATTERN.test(email)) {
    throw new HttpError(400, "Format email belum benar, contoh: nama@email.com.");
  }
  return email;
}

function cleanPassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    throw new HttpError(400, "Kata sandi minimal 8 karakter.");
  }
  if (password.length > 128) {
    throw new HttpError(400, "Kata sandi maksimal 128 karakter.");
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new HttpError(400, "Kata sandi harus berisi huruf dan angka.");
  }
  return password;
}

function cleanRegistration(body) {
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 100) {
    throw new HttpError(400, "Nama harus 2 sampai 100 karakter.");
  }
  const email = cleanEmail(body.email);
  return { name: name, email: email, password: cleanPassword(body.password) };
}

/* Percobaan kata sandi lama yang salah saat ganti kata sandi: 5 kali per 15 menit per akun */
const passwordLimiter = auth.createLoginLimiter(5, 15 * 60 * 1000);

function sessionToken(req) {
  return auth.parseCookies(req.headers.cookie)[auth.SESSION_COOKIE] || null;
}

/* Akun yang sedang login (dari cookie sesi), atau null */
async function currentUser(req, repo) {
  const token = sessionToken(req);
  if (!token) {
    return null;
  }
  return repo.findSessionUser(auth.hashToken(token));
}

async function startSession(res, repo, userId) {
  const token = auth.newSessionToken();
  await repo.createSession(auth.hashToken(token), userId, auth.SESSION_DAYS);
  res.setHeader("Set-Cookie", auth.sessionCookie(token));
}

/* ---------- Kode undangan Pengamat ---------- */
const redeemLimiter = auth.createLoginLimiter(10, 15 * 60 * 1000);

/* Periksa kode sebelum dipakai. Melempar HttpError dengan pesan yang jelas bila tidak berlaku. */
async function checkInvitation(repo, rawCode, observerId) {
  const code = auth.normalizeInviteCode(rawCode);
  if (!code) {
    throw new HttpError(400, "Kode undangan terdiri dari 8 huruf/angka, contoh: K7M2-QX9P.");
  }
  const invite = await repo.findInvitation(code, observerId);
  if (!invite || !invite.ownerUsable) {
    throw new HttpError(404, "Kode undangan tidak ditemukan. Periksa lagi kodenya.");
  }
  if (observerId && invite.ownerId === observerId) {
    throw new HttpError(400, "Ini kode undangan milik Anda sendiri. Berikan kode ini kepada pengamat Anda.");
  }
  if (invite.alreadyObserving) {
    throw new HttpError(409, "Anda sudah mengamati keuangan " + invite.ownerName + ".");
  }
  if (invite.used) {
    throw new HttpError(410, "Kode undangan sudah dipakai. Minta kode baru kepada pemiliknya.");
  }
  if (invite.expired) {
    throw new HttpError(410, "Kode undangan sudah kedaluwarsa. Minta kode baru kepada pemiliknya.");
  }
  return { code: code, ownerId: invite.ownerId, ownerName: invite.ownerName };
}

async function redeem(repo, invite, observerId) {
  const ownerId = await repo.redeemInvitation(invite.code, observerId);
  if (!ownerId) {
    throw new HttpError(410, "Kode undangan baru saja dipakai atau kedaluwarsa. Minta kode baru kepada pemiliknya.");
  }
  return { id: ownerId, name: invite.ownerName };
}

async function createInvitation(repo, ownerId) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await repo.createInvitation(ownerId, auth.newInviteCode(), auth.INVITE_HOURS);
    } catch (error) {
      if (error.code !== "DUPLICATE_CODE") {
        throw error;
      }
      /* kode kebetulan sama dengan kode lain: coba kode baru */
    }
  }
  throw new HttpError(500, "Gagal membuat kode undangan. Coba lagi.");
}

/* /api/sharing/... : semua aksi berlaku untuk akun yang login saja */
async function handleSharing(req, res, repo, user, rest) {
  const method = req.method;
  const action = rest[0];

  if (method === "GET" && rest.length === 0) {
    return sendJson(res, 200, await repo.getSharing(user.id));
  }

  if (action === "invitation" && rest.length === 1) {
    if (method === "POST") {
      return sendJson(res, 201, { invitation: await createInvitation(repo, user.id) });
    }
    if (method === "DELETE") {
      await repo.cancelInvitation(user.id);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (method === "POST" && action === "redeem" && rest.length === 1) {
    const key = "user:" + user.id;
    if (redeemLimiter.isBlocked(key)) {
      throw new HttpError(429, "Terlalu banyak kode yang salah. Coba lagi 15 menit lagi.");
    }
    const body = await readJson(req);
    let invite;
    try {
      invite = await checkInvitation(repo, body.code, user.id);
    } catch (error) {
      if (error instanceof HttpError && (error.status === 400 || error.status === 404)) {
        redeemLimiter.fail(key);
      }
      throw error;
    }
    const owner = await redeem(repo, invite, user.id);
    return sendJson(res, 201, { owner: owner });
  }

  /* Pemilik menghentikan akses seorang pengamat */
  if (method === "DELETE" && action === "observers" && rest.length === 2) {
    if (!(await repo.removeObserver(user.id, parseId(rest[1])))) {
      throw new HttpError(404, "Pengamat tidak ditemukan.");
    }
    return sendJson(res, 200, { ok: true });
  }

  /* Pengamat berhenti mengamati seorang pemilik */
  if (method === "DELETE" && action === "observing" && rest.length === 2) {
    if (!(await repo.removeObserver(parseId(rest[1]), user.id))) {
      throw new HttpError(404, "Data yang diamati tidak ditemukan.");
    }
    return sendJson(res, 200, { ok: true });
  }

  throw new HttpError(404, "Endpoint tidak ditemukan.");
}

/* ---------- Admin ---------- */
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

function cleanDefaultCategory(body, categories, excludeId) {
  const clean = cleanCategory(body, categories, excludeId);
  if (body.color === undefined || body.color === null || body.color === "") {
    clean.color = null;
  } else if (typeof body.color === "string" && COLOR_PATTERN.test(body.color)) {
    clean.color = body.color.toLowerCase();
  } else {
    throw new HttpError(400, "Warna harus berformat #rrggbb.");
  }
  return clean;
}

/* Akun member yang boleh dikelola Admin (akun admin tidak bisa diubah lewat menu ini) */
async function manageableUser(repo, id) {
  const target = await repo.adminFindUser(id);
  if (!target) {
    throw new HttpError(404, "Akun tidak ditemukan.");
  }
  if (target.role !== "member") {
    throw new HttpError(400, "Akun admin tidak dapat diubah dari menu ini.");
  }
  return target;
}

/* /api/admin/... : hanya angka ringkasan, data akun, dan kategori bawaan.
   Tidak ada satu pun rute di sini yang membaca dompet, transaksi, atau pindah dana per akun. */
async function handleAdmin(req, res, repo, rest) {
  const method = req.method;
  const section = rest[0];
  const id = rest[1] !== undefined ? parseId(rest[1]) : null;

  if (method === "GET" && section === "summary" && rest.length === 1) {
    return sendJson(res, 200, await repo.adminSummary());
  }

  if (section === "users") {
    if (method === "GET" && rest.length === 1) {
      return sendJson(res, 200, { users: await repo.adminListUsers() });
    }
    if (method === "PUT" && id && rest[2] === "status" && rest.length === 3) {
      const body = await readJson(req);
      if (typeof body.active !== "boolean") {
        throw new HttpError(400, "Status harus true (aktif) atau false (nonaktif).");
      }
      const target = await manageableUser(repo, id);
      await repo.adminSetActive(id, body.active);
      return sendJson(res, 200, Object.assign(target, { active: body.active }));
    }
    if (method === "POST" && id && rest[2] === "reset-password" && rest.length === 3) {
      const target = await manageableUser(repo, id);
      const password = auth.newTemporaryPassword();
      await repo.adminSetPassword(id, await auth.hashPassword(password));
      /* Kata sandi sementara hanya dikirim sekali, di jawaban ini; yang disimpan hanya hash-nya */
      return sendJson(res, 200, { user: target, password: password });
    }
  }

  if (section === "categories") {
    if (method === "GET" && rest.length === 1) {
      return sendJson(res, 200, { categories: await repo.listDefaultCategories() });
    }
    if (method === "POST" && rest.length === 1) {
      const categories = await repo.listDefaultCategories();
      const clean = cleanDefaultCategory(await readJson(req), categories, null);
      clean.color = clean.color || COLOR_PALETTE[categories.length % COLOR_PALETTE.length];
      const newId = await repo.insertDefaultCategory(clean);
      return sendJson(res, 201, Object.assign({ id: newId, locked: false }, clean));
    }
    if ((method === "PUT" || method === "DELETE") && id && rest.length === 2) {
      const categories = await repo.listDefaultCategories();
      const existing = categories.find((c) => c.id === id);
      if (!existing) {
        throw new HttpError(404, "Kategori bawaan tidak ditemukan.");
      }
      if (existing.locked) {
        throw new HttpError(400, "Kategori ini dipakai aplikasi, jadi tidak dapat diubah atau dihapus.");
      }
      if (method === "PUT") {
        const clean = cleanDefaultCategory(await readJson(req), categories, id);
        clean.color = clean.color || existing.color;
        await repo.updateDefaultCategory(Object.assign({ id: id }, clean));
        return sendJson(res, 200, Object.assign({}, existing, clean));
      }
      await repo.deleteDefaultCategory(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  throw new HttpError(404, "Endpoint tidak ditemukan.");
}

async function handleAuth(req, res, repo, action) {
  const method = req.method;

  if (method === "POST" && action === "register") {
    const body = await readJson(req);
    const data = cleanRegistration(body);
    const hasCode = typeof body.inviteCode === "string" && body.inviteCode.trim() !== "";
    if (await repo.findUserByEmail(data.email)) {
      throw new HttpError(409, "Email sudah terdaftar. Silakan masuk.");
    }
    /* Kode undangan opsional diperiksa dulu, supaya akun tidak terbuat bila kodenya salah */
    let invite = null;
    if (hasCode) {
      const key = "ip:" + req.socket.remoteAddress;
      if (redeemLimiter.isBlocked(key)) {
        throw new HttpError(429, "Terlalu banyak kode yang salah. Coba lagi 15 menit lagi.");
      }
      try {
        invite = await checkInvitation(repo, body.inviteCode, null);
      } catch (error) {
        if (error instanceof HttpError && (error.status === 400 || error.status === 404)) {
          redeemLimiter.fail(key);
        }
        throw error;
      }
    }
    let userId;
    try {
      userId = await repo.createUser({
        name: data.name, email: data.email, passwordHash: await auth.hashPassword(data.password)
      });
    } catch (error) {
      if (error.code === "DUPLICATE_EMAIL") {
        throw new HttpError(409, "Email sudah terdaftar. Silakan masuk.");
      }
      throw error;
    }
    let observing = null;
    let inviteError = null;
    if (invite) {
      try {
        observing = await redeem(repo, invite, userId);
      } catch (error) {
        /* akun tetap jadi; kodenya bisa dimasukkan lagi dari menu Pengamat */
        inviteError = error instanceof HttpError ? error.message : "Kode undangan gagal dipakai.";
      }
    }
    await startSession(res, repo, userId);
    return sendJson(res, 201, {
      user: { id: userId, name: data.name, email: data.email, role: "member" },
      observing: observing,
      inviteError: inviteError
    });
  }

  if (method === "POST" && action === "login") {
    const body = await readJson(req);
    const email = cleanEmail(body.email);
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) {
      throw new HttpError(400, "Kata sandi wajib diisi.");
    }
    if (loginLimiter.isBlocked(email)) {
      throw new HttpError(429, "Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.");
    }
    const user = await repo.findUserByEmail(email);
    const valid = await auth.verifyPassword(password.slice(0, 128), user ? user.passwordHash : auth.DUMMY_HASH);
    if (!user || !valid) {
      loginLimiter.fail(email);
      throw new HttpError(401, "Email atau kata sandi salah.");
    }
    if (!user.active) {
      throw new HttpError(403, "Akun ini sedang dinonaktifkan. Hubungi admin.");
    }
    loginLimiter.reset(email);
    await startSession(res, repo, user.id);
    return sendJson(res, 200, { user: publicUser(user) });
  }

  if (method === "POST" && action === "logout") {
    const token = sessionToken(req);
    if (token) {
      await repo.deleteSession(auth.hashToken(token));
    }
    res.setHeader("Set-Cookie", auth.clearedSessionCookie());
    return sendJson(res, 200, { ok: true });
  }

  /* Ganti kata sandi sendiri (Admin maupun member) */
  if (method === "POST" && action === "password") {
    const user = await currentUser(req, repo);
    if (!user) {
      throw new HttpError(401, "Sesi berakhir. Silakan masuk lagi.");
    }
    const key = "user:" + user.id;
    if (passwordLimiter.isBlocked(key)) {
      throw new HttpError(429, "Terlalu banyak percobaan salah. Coba lagi 15 menit lagi.");
    }
    const body = await readJson(req);
    const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
    if (!current) {
      throw new HttpError(400, "Kata sandi saat ini wajib diisi.");
    }
    const next = cleanPassword(body.newPassword);
    const valid = await auth.verifyPassword(current.slice(0, 128), await repo.findPasswordHash(user.id));
    if (!valid) {
      passwordLimiter.fail(key);
      throw new HttpError(400, "Kata sandi saat ini salah.");
    }
    passwordLimiter.reset(key);
    if (next === current) {
      throw new HttpError(400, "Kata sandi baru harus berbeda dari kata sandi saat ini.");
    }
    await repo.changeOwnPassword(user.id, await auth.hashPassword(next), auth.hashToken(sessionToken(req)));
    return sendJson(res, 200, { ok: true });
  }

  if (method === "GET" && action === "me") {
    const user = await currentUser(req, repo);
    if (!user) {
      throw new HttpError(401, "Silakan masuk terlebih dahulu.");
    }
    return sendJson(res, 200, { user: publicUser(user) });
  }

  throw new HttpError(404, "Endpoint tidak ditemukan.");
}

/* Tolak permintaan pengubah data yang datang dari situs lain (perlindungan CSRF tambahan). */
function checkSameOrigin(req) {
  if (req.method === "GET" || req.method === "HEAD") {
    return;
  }
  const origin = req.headers.origin;
  if (!origin) {
    return;
  }
  let host = null;
  try {
    host = new URL(origin).host;
  } catch (error) {
    /* origin rusak: tolak di bawah */
  }
  /* Di hosting, server berada di belakang proxy yang mengirim host asli lewat X-Forwarded-Host */
  const forwarded = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim();
  if (host !== req.headers.host && host !== forwarded) {
    throw new HttpError(403, "Permintaan dari situs lain tidak diizinkan.");
  }
}

/* ---------- Rute API ---------- */
async function handleApi(req, res, repo, url) {
  const parts = url.pathname.split("/").filter(Boolean); /* ["api", resource, id] */
  const resource = parts[1];
  const method = req.method;

  checkSameOrigin(req);

  if (method === "GET" && resource === "health" && parts.length === 2) {
    await repo.ping();
    return sendJson(res, 200, { ok: true });
  }

  if (resource === "auth" && parts.length === 3) {
    return handleAuth(req, res, repo, parts[2]);
  }

  const user = await currentUser(req, repo);
  if (!user) {
    throw new HttpError(401, "Sesi berakhir. Silakan masuk lagi.");
  }
  if (resource === "admin") {
    if (user.role !== "admin") {
      throw new HttpError(403, "Halaman ini khusus Admin.");
    }
    return handleAdmin(req, res, repo, parts.slice(2));
  }
  if (user.role !== "member") {
    throw new HttpError(403, "Akun admin tidak memiliki data keuangan.");
  }
  if (resource === "sharing") {
    return handleSharing(req, res, repo, user, parts.slice(2));
  }

  /* Penulisan data SELALU ke data milik akun yang login. Data orang lain hanya
     bisa dibaca lewat /api/bootstrap?owner=<id> bila akun ini pengamatnya. */
  const data = repo.forUser(user.id);
  const id = parts[2] !== undefined ? parseId(parts[2]) : null;

  if (method === "GET" && resource === "bootstrap" && !id) {
    let viewing = null;
    const ownerParam = url.searchParams.get("owner");
    if (ownerParam !== null && ownerParam !== String(user.id)) {
      viewing = await repo.findObservedOwner(user.id, parseId(ownerParam));
      if (!viewing) {
        throw new HttpError(403, "Anda tidak lagi memiliki akses untuk melihat keuangan ini.");
      }
    }
    const source = viewing ? repo.forUser(viewing.id) : data;
    const [wallets, categories, transactions, transfers, sharing] = await Promise.all([
      source.listWallets(), source.listCategories(), source.listTransactions(), source.listTransfers(),
      repo.getSharing(user.id)
    ]);
    return sendJson(res, 200, {
      user: publicUser(user),
      viewing: viewing,
      readOnly: Boolean(viewing),
      observing: sharing.observing.map((p) => ({ id: p.id, name: p.name })),
      wallets: wallets, categories: categories, transactions: transactions, transfers: transfers
    });
  }

  if (resource === "transactions") {
    if (method === "POST" && !id) {
      const clean = cleanTransaction(await readJson(req), await data.listCategories(), await data.listWallets());
      const newId = await data.insertTransaction(clean);
      return sendJson(res, 201, Object.assign({ id: newId }, clean));
    }
    if ((method === "PUT" || method === "DELETE") && id) {
      const existing = (await data.listTransactions()).find((t) => t.id === id);
      if (existing && existing.transferId) {
        throw new HttpError(400, "Transaksi ini adalah biaya pindah dana. Hapus lewat halaman Pindah dana.");
      }
    }
    if (method === "PUT" && id) {
      const clean = cleanTransaction(await readJson(req), await data.listCategories(), await data.listWallets());
      const affected = await data.updateTransaction(Object.assign({ id: id }, clean));
      if (!affected) {
        throw new HttpError(404, "Transaksi tidak ditemukan.");
      }
      return sendJson(res, 200, Object.assign({ id: id }, clean));
    }
    if (method === "DELETE" && id) {
      const affected = await data.deleteTransaction(id);
      if (!affected) {
        throw new HttpError(404, "Transaksi tidak ditemukan.");
      }
      return sendJson(res, 200, { ok: true });
    }
  }

  if (resource === "wallets") {
    if (method === "POST" && !id) {
      const clean = cleanWallet(await readJson(req), await data.listWallets(), null);
      const newId = await data.insertWallet(clean);
      return sendJson(res, 201, Object.assign({ id: newId }, clean));
    }

    if (method === "PUT" && id) {
      const wallets = await data.listWallets();
      if (!wallets.some((w) => w.id === id)) {
        throw new HttpError(404, "Dompet tidak ditemukan.");
      }
      const clean = cleanWallet(await readJson(req), wallets, id);
      await data.updateWallet(Object.assign({ id: id }, clean));
      return sendJson(res, 200, Object.assign({ id: id }, clean));
    }

    if (method === "DELETE" && id) {
      const wallets = await data.listWallets();
      if (!wallets.some((w) => w.id === id)) {
        throw new HttpError(404, "Dompet tidak ditemukan.");
      }
      if (wallets.length <= 1) {
        throw new HttpError(400, "Minimal harus ada satu dompet.");
      }
      if ((await data.countTransactionsByWallet(id)) > 0 || (await data.countTransfersByWallet(id)) > 0) {
        throw new HttpError(400, "Dompet masih punya transaksi atau pindah dana. Hapus dulu datanya.");
      }
      await data.deleteWallet(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (resource === "transfers") {
    if (method === "POST" && !id) {
      const [wallets, transactions, transfers] = await Promise.all([
        data.listWallets(), data.listTransactions(), data.listTransfers()
      ]);
      const clean = cleanTransfer(await readJson(req), wallets, transactions, transfers);
      const feeCategoryId = clean.fee > 0 ? await ensureFeeCategory(data) : null;
      const newId = await data.createTransfer(clean, feeCategoryId);
      return sendJson(res, 201, Object.assign({ id: newId }, clean));
    }
    if (method === "DELETE" && id) {
      const affected = await data.deleteTransfer(id);
      if (!affected) {
        throw new HttpError(404, "Pindah dana tidak ditemukan.");
      }
      return sendJson(res, 200, { ok: true });
    }
  }

  if (resource === "categories") {
    if (method === "POST" && !id) {
      const categories = await data.listCategories();
      const clean = cleanCategory(await readJson(req), categories, null);
      clean.color = COLOR_PALETTE[categories.length % COLOR_PALETTE.length];
      const newId = await data.insertCategory(clean);
      return sendJson(res, 201, Object.assign({ id: newId, locked: false }, clean));
    }

    if (method === "PUT" && id) {
      const categories = await data.listCategories();
      const existing = categories.find((c) => c.id === id);
      if (!existing) {
        throw new HttpError(404, "Kategori tidak ditemukan.");
      }
      if (existing.locked) {
        throw new HttpError(400, "Kategori bawaan tidak dapat diubah.");
      }
      const clean = cleanCategory(await readJson(req), categories, id);
      if (clean.type !== existing.type && (await data.countTransactionsByCategory(id)) > 0) {
        throw new HttpError(400, "Tipe tidak dapat diubah karena sudah dipakai transaksi.");
      }
      await data.updateCategory({ id: id, name: clean.name, type: clean.type });
      return sendJson(res, 200, Object.assign({}, existing, clean));
    }

    if (method === "DELETE" && id) {
      const categories = await data.listCategories();
      const existing = categories.find((c) => c.id === id);
      if (!existing) {
        throw new HttpError(404, "Kategori tidak ditemukan.");
      }
      if (existing.locked) {
        throw new HttpError(400, "Kategori bawaan tidak dapat dihapus.");
      }
      const fallback = categories.find(
        (c) => c.locked && c.type === existing.type && c.name !== FEE_CATEGORY_NAME
      );
      const result = await data.deleteCategory(id, fallback ? fallback.id : null);
      return sendJson(res, 200, { ok: true, fallbackId: fallback ? fallback.id : null, moved: result.moved });
    }
  }

  throw new HttpError(404, "Endpoint tidak ditemukan.");
}

/* ---------- File statis ---------- */
function resolveStatic(pathname) {
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch (error) {
    return null;
  }
  if (relative === "/") {
    relative = "/index.html";
  }
  if (relative.includes("\0")) {
    return null;
  }
  const full = path.join(ROOT, relative);
  const fromRoot = path.relative(ROOT, full);
  if (fromRoot.startsWith("..") || path.isAbsolute(fromRoot)) {
    return null;
  }
  const first = fromRoot.split(path.sep)[0];
  if (fromRoot !== "index.html" && !PUBLIC_DIRS.includes(first)) {
    return null; /* server.js, .env, node_modules, dan lainnya tidak boleh diakses */
  }
  return full;
}

function serveStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    throw new HttpError(405, "Metode tidak diizinkan.");
  }
  const file = resolveStatic(url.pathname);
  if (!file) {
    throw new HttpError(404, "Halaman tidak ditemukan.");
  }
  return new Promise((resolve) => {
    fs.readFile(file, (error, data) => {
      if (error) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Halaman tidak ditemukan.");
      } else {
        res.writeHead(200, {
          "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
          "Cache-Control": "no-cache"
        });
        res.end(req.method === "HEAD" ? undefined : data);
      }
      resolve();
    });
  });
}

/* Halaman aplikasi hanya untuk yang sudah login; halaman login dan registrasi
   langsung diarahkan ke dashboard bila sudah login.
   Data tetap dilindungi oleh API, pengalihan ini agar alurnya terasa wajar. */
const GUEST_PAGES = /^\/(index\.html|pages\/registrasi\.html)?$/i;
const APP_PAGES = /^\/pages\/[^/]+\.html$/i;
const ADMIN_PAGES = /^\/pages\/admin-[^/]+\.html$/i;

/* Halaman awal setiap peran */
function homePage(user) {
  return user.role === "admin" ? "/pages/admin-ringkasan.html" : "/pages/dashboard.html";
}

async function pageRedirect(req, repo, url) {
  if (req.method !== "GET") {
    return null;
  }
  const isGuestPage = GUEST_PAGES.test(url.pathname);
  const isAppPage = !isGuestPage && APP_PAGES.test(url.pathname);
  if (!isGuestPage && !isAppPage) {
    return null;
  }
  let user;
  try {
    user = await currentUser(req, repo);
  } catch (error) {
    return null; /* database bermasalah: tampilkan halaman apa adanya */
  }
  if (!user) {
    return isAppPage ? "/index.html" : null;
  }
  if (isGuestPage) {
    return homePage(user);
  }
  /* Admin hanya membuka halaman admin, member hanya membuka halaman keuangan */
  const isAdminPage = ADMIN_PAGES.test(url.pathname);
  if (isAdminPage !== (user.role === "admin")) {
    return homePage(user);
  }
  return null;
}

/* ---------- Handler utama ---------- */
function createApp(repo) {
  return async function handler(req, res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname.startsWith("/api/")) {
        res.setHeader("Cache-Control", "no-store");
        await handleApi(req, res, repo, url);
      } else {
        const redirect = await pageRedirect(req, repo, url);
        if (redirect) {
          res.writeHead(302, { Location: redirect, "Cache-Control": "no-store" });
          res.end();
          return;
        }
        await serveStatic(req, res, url);
      }
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(res, error.status, { error: error.message });
      } else {
        console.error("Kesalahan server:", error.message);
        sendJson(res, 500, { error: "Terjadi kesalahan pada server atau database." });
      }
    }
  };
}

module.exports = { createApp };
