"use strict";

/* Akses database MySQL / MariaDB. Semua query memakai parameter (:nama),
   bukan string yang digabung, agar aman dari SQL injection.
   Semua waktu disimpan dan dihitung dalam UTC (lihat SET time_zone di createRepo). */
const mysql = require("mysql2/promise");

const DEFAULT_WALLET_NAME = "Dompet tunai";
const ISO_UTC = "'%Y-%m-%dT%H:%i:%sZ'";

function mapUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    active: Boolean(row.is_active)
  };
}

/* Parameter undefined ditolak mysql2, jadi diganti null */
function clean(params) {
  const out = {};
  Object.keys(params || {}).forEach((name) => {
    out[name] = params[name] === undefined ? null : params[name];
  });
  return out;
}

function isDuplicate(error) {
  return error && error.code === "ER_DUP_ENTRY";
}

function createRepo(config) {
  const pool = mysql.createPool(Object.assign({
    waitForConnections: true,
    connectionLimit: 5,
    namedPlaceholders: true,
    dateStrings: true,
    charset: "utf8mb4"
  }, config));

  /* Setiap koneksi baru memakai UTC, sehingga NOW() dan DEFAULT CURRENT_TIMESTAMP juga UTC */
  pool.pool.on("connection", (connection) => {
    connection.query("SET time_zone = '+00:00'");
  });

  /* Hasil query: SELECT -> array baris; INSERT/UPDATE/DELETE -> { insertId, affectedRows } */
  async function exec(text, params, connection) {
    const [result] = await (connection || pool).query(text, clean(params));
    return result;
  }

  /* Jalankan fn(query) dalam satu transaksi database: berhasil semua atau batal semua */
  async function inTransaction(fn) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const value = await fn((text, params) => exec(text, params, connection));
      await connection.commit();
      return value;
    } catch (error) {
      await connection.rollback().catch(() => {});
      throw error;
    } finally {
      connection.release();
    }
  }

  /* ---------- Akun dan sesi ---------- */
  const accounts = {
    async ping() {
      await exec("SELECT 1 AS ok");
    },

    async close() {
      await pool.end();
    },

    async findUserByEmail(email) {
      const rows = await exec(
        "SELECT id, name, email, role, is_active, password_hash FROM users WHERE email = :email",
        { email: email }
      );
      const row = rows[0];
      return row ? Object.assign(mapUser(row), { passwordHash: row.password_hash }) : null;
    },

    /* Akun baru beserta kategori bawaan dan satu dompet awal,
       dalam satu transaksi database: berhasil semua atau batal semua. */
    async createUser(user) {
      try {
        return await inTransaction(async (query) => {
          const r = await query(
            "INSERT INTO users (name, email, password_hash, role) VALUES (:name, :email, :hash, 'member')",
            { name: user.name, email: user.email, hash: user.passwordHash }
          );
          const userId = r.insertId;
          await query(
            "INSERT INTO categories (user_id, name, type, color, is_locked) " +
            "SELECT :userId, name, type, color, is_locked FROM default_categories ORDER BY id",
            { userId: userId }
          );
          await query(
            "INSERT INTO wallets (user_id, name, opening_balance) VALUES (:userId, :wallet, 0)",
            { userId: userId, wallet: DEFAULT_WALLET_NAME }
          );
          return userId;
        });
      } catch (error) {
        if (isDuplicate(error)) {
          const duplicate = new Error("Email sudah terdaftar.");
          duplicate.code = "DUPLICATE_EMAIL";
          throw duplicate;
        }
        throw error;
      }
    },

    async createSession(tokenHash, userId, days) {
      await exec("DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP()");
      await exec(
        "INSERT INTO sessions (token_hash, user_id, expires_at) " +
        "VALUES (:token, :userId, UTC_TIMESTAMP() + INTERVAL :days DAY)",
        { token: tokenHash, userId: userId, days: days }
      );
    },

    /* Pemilik sesi yang masih berlaku dan akunnya aktif, atau null */
    async findSessionUser(tokenHash) {
      const rows = await exec(
        "SELECT u.id, u.name, u.email, u.role, u.is_active FROM sessions s " +
        "JOIN users u ON u.id = s.user_id " +
        "WHERE s.token_hash = :token AND s.expires_at > UTC_TIMESTAMP() AND u.is_active = 1",
        { token: tokenHash }
      );
      return rows[0] ? mapUser(rows[0]) : null;
    },

    async findPasswordHash(userId) {
      const rows = await exec("SELECT password_hash FROM users WHERE id = :id", { id: userId });
      return rows[0] ? rows[0].password_hash : null;
    },

    /* Pengguna mengganti kata sandinya sendiri: sesi di perangkat lain diakhiri,
       sesi yang sedang dipakai (keepTokenHash) tetap berlaku. */
    async changeOwnPassword(userId, passwordHash, keepTokenHash) {
      await inTransaction(async (query) => {
        await query("UPDATE users SET password_hash = :hash WHERE id = :id", { id: userId, hash: passwordHash });
        await query("DELETE FROM sessions WHERE user_id = :id AND token_hash <> :keep", {
          id: userId, keep: keepTokenHash
        });
      });
    },

    async deleteSession(tokenHash) {
      await exec("DELETE FROM sessions WHERE token_hash = :token", { token: tokenHash });
    },

    /* ---------- Pengamat dan kode undangan ---------- */

    /* Kode undangan aktif milik Pengguna, orang yang mengamatinya,
       dan orang yang ia amati. Waktu dikirim sebagai teks ISO UTC. */
    async getSharing(userId) {
      const params = { userId: userId };
      const invites = await exec(
        "SELECT code, DATE_FORMAT(expires_at, " + ISO_UTC + ") AS expires_at FROM invitations " +
        "WHERE owner_id = :userId AND used_by IS NULL AND expires_at > UTC_TIMESTAMP() ORDER BY id DESC LIMIT 1",
        params
      );
      const observers = await exec(
        "SELECT u.id, u.name, u.email, DATE_FORMAT(o.created_at, " + ISO_UTC + ") AS since " +
        "FROM observers o JOIN users u ON u.id = o.observer_id " +
        "WHERE o.owner_id = :userId ORDER BY u.name",
        params
      );
      const observing = await exec(
        "SELECT u.id, u.name, u.email, DATE_FORMAT(o.created_at, " + ISO_UTC + ") AS since " +
        "FROM observers o JOIN users u ON u.id = o.owner_id " +
        "WHERE o.observer_id = :userId AND u.is_active = 1 ORDER BY u.name",
        params
      );
      const person = (row) => ({ id: row.id, name: row.name, email: row.email, since: row.since });
      const invite = invites[0];
      return {
        invitation: invite ? { code: invite.code, expiresAt: invite.expires_at } : null,
        observers: observers.map(person),
        observing: observing.map(person)
      };
    },

    /* Kode baru menggantikan kode lama yang belum terpakai. */
    async createInvitation(ownerId, code, hours) {
      try {
        return await inTransaction(async (query) => {
          await query("DELETE FROM invitations WHERE owner_id = :ownerId AND used_by IS NULL", { ownerId: ownerId });
          const r = await query(
            "INSERT INTO invitations (owner_id, code, expires_at) " +
            "VALUES (:ownerId, :code, UTC_TIMESTAMP() + INTERVAL :hours HOUR)",
            { ownerId: ownerId, code: code, hours: hours }
          );
          const rows = await query(
            "SELECT code, DATE_FORMAT(expires_at, " + ISO_UTC + ") AS expires_at FROM invitations WHERE id = :id",
            { id: r.insertId }
          );
          return { code: rows[0].code, expiresAt: rows[0].expires_at };
        });
      } catch (error) {
        if (isDuplicate(error)) {
          error.code = "DUPLICATE_CODE";
        }
        throw error;
      }
    },

    async cancelInvitation(ownerId) {
      const r = await exec("DELETE FROM invitations WHERE owner_id = :ownerId AND used_by IS NULL", {
        ownerId: ownerId
      });
      return r.affectedRows;
    },

    /* Keadaan sebuah kode, untuk pesan galat yang jelas. null bila tidak ada. */
    async findInvitation(code, observerId) {
      const rows = await exec(
        "SELECT i.owner_id, u.name AS owner_name, u.role AS owner_role, u.is_active AS owner_active, " +
        "  CASE WHEN i.used_by IS NULL THEN 0 ELSE 1 END AS used, " +
        "  CASE WHEN i.expires_at > UTC_TIMESTAMP() THEN 0 ELSE 1 END AS expired, " +
        "  CASE WHEN EXISTS (SELECT 1 FROM observers o WHERE o.owner_id = i.owner_id AND o.observer_id = :observerId) " +
        "       THEN 1 ELSE 0 END AS already " +
        "FROM invitations i JOIN users u ON u.id = i.owner_id WHERE i.code = :code",
        { code: code, observerId: observerId || 0 }
      );
      const row = rows[0];
      if (!row) {
        return null;
      }
      return {
        ownerId: row.owner_id,
        ownerName: row.owner_name,
        ownerUsable: row.owner_role === "member" && Boolean(row.owner_active),
        used: Boolean(row.used),
        expired: Boolean(row.expired),
        alreadyObserving: Boolean(row.already)
      };
    },

    /* Pakai kode: tandai terpakai dan buat hubungan pengamat, dalam satu transaksi.
       Mengembalikan id pemilik, atau null bila kode sudah tidak berlaku. */
    async redeemInvitation(code, observerId) {
      return inTransaction(async (query) => {
        const params = { code: code, observerId: observerId };
        /* FOR UPDATE mengunci baris kode, jadi dua orang tidak bisa memakai kode yang sama bersamaan */
        const rows = await query(
          "SELECT id, owner_id FROM invitations " +
          "WHERE code = :code AND used_by IS NULL AND expires_at > UTC_TIMESTAMP() AND owner_id <> :observerId " +
          "FOR UPDATE",
          params
        );
        const row = rows[0];
        if (!row) {
          return null;
        }
        await query("UPDATE invitations SET used_by = :observerId, used_at = UTC_TIMESTAMP() WHERE id = :id", {
          observerId: observerId, id: row.id
        });
        await query("INSERT IGNORE INTO observers (observer_id, owner_id) VALUES (:observerId, :ownerId)", {
          observerId: observerId, ownerId: row.owner_id
        });
        return row.owner_id;
      });
    },

    /* Pemilik yang boleh diamati akun ini (hubungan ada dan pemilik aktif), atau null */
    async findObservedOwner(observerId, ownerId) {
      const rows = await exec(
        "SELECT u.id, u.name FROM observers o JOIN users u ON u.id = o.owner_id " +
        "WHERE o.observer_id = :observerId AND o.owner_id = :ownerId AND u.is_active = 1 AND u.role = 'member'",
        { observerId: observerId, ownerId: ownerId }
      );
      const row = rows[0];
      return row ? { id: row.id, name: row.name } : null;
    },

    /* Putus hubungan: dipakai pemilik (hentikan akses) maupun pengamat (berhenti mengamati) */
    async removeObserver(ownerId, observerId) {
      const r = await exec("DELETE FROM observers WHERE owner_id = :ownerId AND observer_id = :observerId", {
        ownerId: ownerId, observerId: observerId
      });
      return r.affectedRows;
    },

    /* ---------- Admin: hanya angka ringkasan dan data akun, tanpa isi keuangan ---------- */

    async adminSummary() {
      const rows = await exec(
        "SELECT " +
        "  (SELECT COUNT(*) FROM users WHERE role = 'member') AS members, " +
        "  (SELECT COUNT(*) FROM users WHERE role = 'member' AND is_active = 1) AS active, " +
        "  (SELECT COUNT(*) FROM users WHERE role = 'member' AND created_at >= DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-01')) AS new_this_month, " +
        "  (SELECT COUNT(*) FROM observers) AS observers, " +
        "  (SELECT COUNT(*) FROM transactions) AS transactions, " +
        "  (SELECT COUNT(*) FROM default_categories) AS default_categories"
      );
      const months = await exec(
        "SELECT DATE_FORMAT(tx_date, '%Y-%m') AS month, COUNT(*) AS n FROM transactions " +
        "WHERE tx_date >= DATE_FORMAT(UTC_DATE() - INTERVAL 5 MONTH, '%Y-%m-01') " +
        "GROUP BY DATE_FORMAT(tx_date, '%Y-%m') ORDER BY month"
      );
      const row = rows[0];
      return {
        members: Number(row.members),
        active: Number(row.active),
        inactive: Number(row.members) - Number(row.active),
        newThisMonth: Number(row.new_this_month),
        observers: Number(row.observers),
        transactions: Number(row.transactions),
        defaultCategories: Number(row.default_categories),
        transactionsPerMonth: months.map((m) => ({ month: m.month, count: Number(m.n) }))
      };
    },

    async adminListUsers() {
      const rows = await exec(
        "SELECT id, name, email, role, is_active, DATE_FORMAT(created_at, '%Y-%m-%d') AS created " +
        "FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, name"
      );
      return rows.map((row) => Object.assign(mapUser(row), { created: row.created }));
    },

    async adminFindUser(id) {
      const rows = await exec("SELECT id, name, email, role, is_active FROM users WHERE id = :id", { id: id });
      return rows[0] ? mapUser(rows[0]) : null;
    },

    /* Hanya akun member yang bisa diubah. Menonaktifkan akun juga mengakhiri semua sesinya. */
    async adminSetActive(id, active) {
      return inTransaction(async (query) => {
        const r = await query("UPDATE users SET is_active = :active WHERE id = :id AND role = 'member'", {
          id: id, active: active ? 1 : 0
        });
        if (r.affectedRows && !active) {
          await query("DELETE FROM sessions WHERE user_id = :id", { id: id });
        }
        return r.affectedRows;
      });
    },

    /* Ganti kata sandi dan keluarkan akun itu dari semua perangkat */
    async adminSetPassword(id, passwordHash) {
      return inTransaction(async (query) => {
        const r = await query("UPDATE users SET password_hash = :hash WHERE id = :id AND role = 'member'", {
          id: id, hash: passwordHash
        });
        if (r.affectedRows) {
          await query("DELETE FROM sessions WHERE user_id = :id", { id: id });
        }
        return r.affectedRows;
      });
    },

    async listDefaultCategories() {
      const rows = await exec("SELECT id, name, type, color, is_locked FROM default_categories ORDER BY id");
      return rows.map((row) => ({
        id: row.id, name: row.name, type: row.type, color: row.color, locked: Boolean(row.is_locked)
      }));
    },

    async insertDefaultCategory(category) {
      const r = await exec(
        "INSERT INTO default_categories (name, type, color) VALUES (:name, :type, :color)",
        { name: category.name, type: category.type, color: category.color }
      );
      return r.insertId;
    },

    /* Kategori terkunci (dipakai aplikasi) tidak bisa diubah atau dihapus */
    async updateDefaultCategory(category) {
      const r = await exec(
        "UPDATE default_categories SET name = :name, type = :type, color = :color WHERE id = :id AND is_locked = 0",
        { id: category.id, name: category.name, type: category.type, color: category.color }
      );
      return r.affectedRows;
    },

    async deleteDefaultCategory(id) {
      const r = await exec("DELETE FROM default_categories WHERE id = :id AND is_locked = 0", { id: id });
      return r.affectedRows;
    },

    forUser: forUser
  };

  /* ---------- Data keuangan milik satu akun ---------- */
  function forUser(USER_ID) {
    /* :userId selalu diisi id akun yang login */
    const run = (text, params) => exec(text, Object.assign({}, params, { userId: USER_ID }));
    const inUserTransaction = (fn) =>
      inTransaction((query) => fn((text, params) => query(text, Object.assign({}, params, { userId: USER_ID }))));

    const txParams = (tx) => ({
      wallet: tx.walletId,
      category: tx.categoryId,
      amount: tx.amount,
      type: tx.type,
      date: tx.date,
      note: tx.note
    });

    return {
      async listWallets() {
        const rows = await run("SELECT id, name, opening_balance FROM wallets WHERE user_id = :userId ORDER BY id");
        return rows.map((row) => ({ id: row.id, name: row.name, openingBalance: Number(row.opening_balance) }));
      },

      async insertWallet(wallet) {
        const r = await run(
          "INSERT INTO wallets (user_id, name, opening_balance) VALUES (:userId, :name, :opening)",
          { name: wallet.name, opening: wallet.openingBalance }
        );
        return r.insertId;
      },

      async updateWallet(wallet) {
        const r = await run(
          "UPDATE wallets SET name = :name, opening_balance = :opening WHERE id = :id AND user_id = :userId",
          { id: wallet.id, name: wallet.name, opening: wallet.openingBalance }
        );
        return r.affectedRows;
      },

      async countTransactionsByWallet(walletId) {
        const rows = await run(
          "SELECT COUNT(*) AS n FROM transactions WHERE wallet_id = :id AND user_id = :userId",
          { id: walletId }
        );
        return Number(rows[0].n);
      },

      async deleteWallet(id) {
        const r = await run("DELETE FROM wallets WHERE id = :id AND user_id = :userId", { id: id });
        return r.affectedRows;
      },

      async listCategories() {
        const rows = await run(
          "SELECT id, name, type, color, is_locked FROM categories WHERE user_id = :userId ORDER BY id"
        );
        return rows.map((row) => ({
          id: row.id, name: row.name, type: row.type, color: row.color, locked: Boolean(row.is_locked)
        }));
      },

      async listTransactions() {
        const rows = await run(
          "SELECT id, DATE_FORMAT(tx_date, '%Y-%m-%d') AS date, type, category_id, wallet_id, amount, note, transfer_id " +
          "FROM transactions WHERE user_id = :userId ORDER BY tx_date DESC, id DESC"
        );
        return rows.map((row) => ({
          id: row.id,
          date: row.date,
          type: row.type,
          categoryId: row.category_id,
          walletId: row.wallet_id,
          amount: Number(row.amount),
          note: row.note || "",
          transferId: row.transfer_id || null
        }));
      },

      async insertTransaction(tx) {
        const r = await run(
          "INSERT INTO transactions (user_id, wallet_id, category_id, amount, type, tx_date, note) " +
          "VALUES (:userId, :wallet, :category, :amount, :type, :date, :note)",
          txParams(tx)
        );
        return r.insertId;
      },

      async updateTransaction(tx) {
        const params = txParams(tx);
        params.id = tx.id;
        const r = await run(
          "UPDATE transactions SET wallet_id = :wallet, category_id = :category, amount = :amount, " +
          "type = :type, tx_date = :date, note = :note " +
          "WHERE id = :id AND user_id = :userId AND transfer_id IS NULL",
          params
        );
        return r.affectedRows;
      },

      async deleteTransaction(id) {
        const r = await run(
          "DELETE FROM transactions WHERE id = :id AND user_id = :userId AND transfer_id IS NULL",
          { id: id }
        );
        return r.affectedRows;
      },

      async countTransactionsByCategory(categoryId) {
        const rows = await run(
          "SELECT COUNT(*) AS n FROM transactions WHERE category_id = :id AND user_id = :userId",
          { id: categoryId }
        );
        return Number(rows[0].n);
      },

      async countTransfersByWallet(walletId) {
        const rows = await run(
          "SELECT COUNT(*) AS n FROM transfers WHERE (from_wallet_id = :id OR to_wallet_id = :id) AND user_id = :userId",
          { id: walletId }
        );
        return Number(rows[0].n);
      },

      async listTransfers() {
        const rows = await run(
          "SELECT id, from_wallet_id, to_wallet_id, amount, fee, DATE_FORMAT(tx_date, '%Y-%m-%d') AS date, note " +
          "FROM transfers WHERE user_id = :userId ORDER BY tx_date DESC, id DESC"
        );
        return rows.map((row) => ({
          id: row.id,
          fromWalletId: row.from_wallet_id,
          toWalletId: row.to_wallet_id,
          amount: Number(row.amount),
          fee: Number(row.fee),
          date: row.date,
          note: row.note || ""
        }));
      },

      /* Pindah dana + (bila ada) biaya admin sebagai transaksi pengeluaran,
         dalam satu transaksi database: berhasil semua atau batal semua. */
      async createTransfer(t, feeCategoryId) {
        return inUserTransaction(async (query) => {
          const r = await query(
            "INSERT INTO transfers (user_id, from_wallet_id, to_wallet_id, amount, fee, tx_date, note) " +
            "VALUES (:userId, :from, :to, :amount, :fee, :date, :note)",
            { from: t.fromWalletId, to: t.toWalletId, amount: t.amount, fee: t.fee, date: t.date, note: t.note }
          );
          const transferId = r.insertId;

          if (t.fee > 0) {
            await query(
              "INSERT INTO transactions (user_id, wallet_id, category_id, amount, type, tx_date, note, transfer_id) " +
              "VALUES (:userId, :from, :category, :fee, 'expense', :date, :note, :transferId)",
              {
                from: t.fromWalletId,
                category: feeCategoryId,
                fee: t.fee,
                date: t.date,
                note: ("Biaya admin: " + (t.note || "pindah dana")).slice(0, 120),
                transferId: transferId
              }
            );
          }
          return transferId;
        });
      },

      /* Hapus pindah dana beserta transaksi biaya adminnya. */
      async deleteTransfer(id) {
        return inUserTransaction(async (query) => {
          await query("DELETE FROM transactions WHERE transfer_id = :id AND user_id = :userId", { id: id });
          const r = await query("DELETE FROM transfers WHERE id = :id AND user_id = :userId", { id: id });
          return r.affectedRows;
        });
      },

      async insertCategory(category) {
        const r = await run(
          "INSERT INTO categories (user_id, name, type, color, is_locked) VALUES (:userId, :name, :type, :color, :locked)",
          { name: category.name, type: category.type, color: category.color, locked: category.locked ? 1 : 0 }
        );
        return r.insertId;
      },

      async updateCategory(category) {
        const r = await run(
          "UPDATE categories SET name = :name, type = :type WHERE id = :id AND user_id = :userId",
          { id: category.id, name: category.name, type: category.type }
        );
        return r.affectedRows;
      },

      /* Hapus kategori: transaksinya dipindah dulu ke kategori cadangan,
         semuanya dalam satu transaksi database (berhasil semua atau batal semua). */
      async deleteCategory(id, fallbackId) {
        return inUserTransaction(async (query) => {
          let moved = 0;
          if (fallbackId) {
            const r = await query(
              "UPDATE transactions SET category_id = :fallback WHERE category_id = :id AND user_id = :userId",
              { id: id, fallback: fallbackId }
            );
            moved = r.affectedRows;
          }
          await query("DELETE FROM budgets WHERE category_id = :id AND user_id = :userId", { id: id });
          const removed = await query("DELETE FROM categories WHERE id = :id AND user_id = :userId", { id: id });
          return { removed: removed.affectedRows, moved: moved };
        });
      }
    };
  }

  return accounts;
}

module.exports = { createRepo };
