"use strict";

/* Helper autentikasi: hash kata sandi (scrypt bawaan Node.js, tanpa paket tambahan),
   token sesi acak, dan cookie. */
const crypto = require("node:crypto");
const { promisify } = require("node:util");

const scrypt = promisify(crypto.scrypt);

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const SESSION_COOKIE = "ft_session";
const SESSION_DAYS = 7;

/* Format tersimpan: scrypt$N$r$p$salt(base64)$hash(base64) */
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), hash.toString("base64")].join("$");
}

async function verifyPassword(password, stored) {
  const parts = typeof stored === "string" ? stored.split("$") : [];
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], "base64");
  const expected = Buffer.from(parts[5], "base64");
  if (!expected.length) {
    return false;
  }
  const actual = await scrypt(password, salt, expected.length, { N: N, r: r, p: p });
  return crypto.timingSafeEqual(actual, expected);
}

/* Hash palsu untuk email yang tidak terdaftar, supaya lama prosesnya sama
   dan orang tidak bisa menebak email mana yang terdaftar dari waktu respons. */
const DUMMY_HASH = (function () {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync("dummy-password", salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), hash.toString("base64")].join("$");
})();

/* Token sesi dikirim ke browser; yang disimpan di database hanya hash-nya. */
function newSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function parseCookies(header) {
  const result = {};
  (header || "").split(";").forEach((pair) => {
    const index = pair.indexOf("=");
    if (index > 0) {
      const key = pair.slice(0, index).trim();
      try {
        result[key] = decodeURIComponent(pair.slice(index + 1).trim());
      } catch (error) {
        /* abaikan cookie yang rusak */
      }
    }
  });
  return result;
}

/* Di hosting (HTTPS) isi COOKIE_SECURE=true di environment, agar cookie hanya dikirim lewat HTTPS */
function cookieFlags() {
  return "; HttpOnly; SameSite=Lax; Path=/" + (process.env.COOKIE_SECURE === "true" ? "; Secure" : "");
}

function sessionCookie(token) {
  return SESSION_COOKIE + "=" + token + cookieFlags() + "; Max-Age=" + SESSION_DAYS * 86400;
}

function clearedSessionCookie() {
  return SESSION_COOKIE + "=" + cookieFlags() + "; Max-Age=0";
}

/* Kode undangan Pengamat: 8 karakter acak tanpa huruf/angka yang mirip (0/O, 1/I/L). */
const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const INVITE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;
const INVITE_HOURS = 24;

function newInviteCode() {
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += INVITE_ALPHABET[crypto.randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

/* "abcd-efgh " -> "ABCDEFGH"; mengembalikan "" bila bentuknya tidak mungkin benar */
function normalizeInviteCode(value) {
  const code = typeof value === "string" ? value.toUpperCase().replace(/[\s-]/g, "") : "";
  return INVITE_PATTERN.test(code) ? code : "";
}

/* Kata sandi sementara dari Admin (reset kata sandi): 10 karakter, pasti berisi huruf dan angka,
   tanpa karakter yang mirip agar mudah didiktekan. */
const TEMP_LETTERS = "abcdefghjkmnpqrstuvwxyz";
const TEMP_DIGITS = "23456789";

function newTemporaryPassword() {
  const all = TEMP_LETTERS + TEMP_DIGITS;
  for (;;) {
    let password = "";
    for (let i = 0; i < 10; i++) {
      password += all[crypto.randomInt(all.length)];
    }
    if (/[a-z]/.test(password) && /\d/.test(password)) {
      return password;
    }
  }
}

/* Pembatas percobaan login gagal: maksimal 5 kali per email dalam 15 menit. */
function createLoginLimiter(maxFailures, windowMs) {
  const failures = new Map();
  return {
    isBlocked(key) {
      const entry = failures.get(key);
      if (!entry) {
        return false;
      }
      if (Date.now() - entry.first > windowMs) {
        failures.delete(key);
        return false;
      }
      return entry.count >= maxFailures;
    },
    fail(key) {
      const entry = failures.get(key);
      if (!entry || Date.now() - entry.first > windowMs) {
        failures.set(key, { count: 1, first: Date.now() });
      } else {
        entry.count += 1;
      }
    },
    reset(key) {
      failures.delete(key);
    }
  };
}

module.exports = {
  SESSION_COOKIE,
  SESSION_DAYS,
  INVITE_HOURS,
  DUMMY_HASH,
  newInviteCode,
  normalizeInviteCode,
  newTemporaryPassword,
  hashPassword,
  verifyPassword,
  newSessionToken,
  hashToken,
  parseCookies,
  sessionCookie,
  clearedSessionCookie,
  createLoginLimiter
};
