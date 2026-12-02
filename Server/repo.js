"use strict";

/* Akses database SQL Server. Semua query memakai parameter (bukan string
   yang digabung) agar aman dari SQL injection. */
const sql = require("mssql");

const DEFAULT_WALLET_NAME = "Dompet tunai";

function mapUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    active: Boolean(row.is_active)
  };
}

function createRepo(config) {
  let poolPromise = null;

  function getPool() {
    if (!poolPromise) {
      poolPromise = new sql.ConnectionPool(config).connect().catch((error) => {
        poolPromise = null; /* coba sambung ulang pada permintaan berikutnya */
        throw error;
      });
    }
    return poolPromise;
  }

  async function exec(text, params) {
    const request = (await getPool()).request();
    Object.keys(params || {}).forEach((name) => {
      request.input(name, params[name][0], params[name][1]);
    });
    return request.query(text);
  }

  /* ---------- Akun dan sesi ---------- */
  const accounts = {
    async ping() {
      await exec("SELECT 1 AS ok");
    },

    async findUserByEmail(email) {
      const r = await exec(
        "SELECT id, name, email, role, is_active, password_hash FROM dbo.users WHERE email = @email",
        { email: [sql.NVarChar(150), email] }
      );
      const row = r.recordset[0];
      return row ? Object.assign(mapUser(row), { passwordHash: row.password_hash }) : null;
    },

    /* Akun baru beserta kategori bawaan dan satu dompet awal,
       dalam satu transaksi database: berhasil semua atau batal semua. */
    async createUser(user) {
      const transaction = new sql.Transaction(await getPool());
      await transaction.begin();
      try {
        const insert = new sql.Request(transaction);
        insert.input("name", sql.NVarChar(100), user.name);
        insert.input("email", sql.NVarChar(150), user.email);
        insert.input("hash", sql.NVarChar(255), user.passwordHash);
        const r = await insert.query(
          "INSERT INTO dbo.users (name, email, password_hash, role) OUTPUT INSERTED.id " +
          "VALUES (@name, @email, @hash, 'member')"
        );
        const userId = r.recordset[0].id;

        const setup = new sql.Request(transaction);
        setup.input("userId", sql.Int, userId);
        setup.input("wallet", sql.NVarChar(30), DEFAULT_WALLET_NAME);
        await setup.query(
          "INSERT INTO dbo.categories (user_id, name, type, color, is_locked) " +
          "SELECT @userId, name, type, color, is_locked FROM dbo.default_categories ORDER BY id; " +
          "INSERT INTO dbo.wallets (user_id, name, opening_balance) VALUES (@userId, @wallet, 0);"
        );

        await transaction.commit();
        return userId;
      } catch (error) {
        await transaction.rollback().catch(() => {});
        if (error.number === 2627 || error.number === 2601) {
          const duplicate = new Error("Email sudah terdaftar.");
          duplicate.code = "DUPLICATE_EMAIL";
          throw duplicate;
        }
        throw error;
      }
    },

    /* Semua waktu kedaluwarsa dihitung di SQL Server dalam UTC */
    async createSession(tokenHash, userId, days) {
      await exec(
        "DELETE FROM dbo.sessions WHERE expires_at < SYSUTCDATETIME(); " +
        "INSERT INTO dbo.sessions (token_hash, user_id, expires_at) " +
        "VALUES (@token, @userId, DATEADD(DAY, @days, SYSUTCDATETIME()))",
        {
          token: [sql.Char(64), tokenHash],
          userId: [sql.Int, userId],
          days: [sql.Int, days]
        }
      );
    },

    /* Pemilik sesi yang masih berlaku dan akunnya aktif, atau null */
    async findSessionUser(tokenHash) {
      const r = await exec(
        "SELECT u.id, u.name, u.email, u.role, u.is_active FROM dbo.sessions s " +
        "JOIN dbo.users u ON u.id = s.user_id " +
        "WHERE s.token_hash = @token AND s.expires_at > SYSUTCDATETIME() AND u.is_active = 1",
        { token: [sql.Char(64), tokenHash] }
      );
      return r.recordset[0] ? mapUser(r.recordset[0]) : null;
    },

    async findPasswordHash(userId) {
      const r = await exec("SELECT password_hash FROM dbo.users WHERE id = @id", { id: [sql.Int, userId] });
      return r.recordset[0] ? r.recordset[0].password_hash : null;
    },

    /* Pengguna mengganti kata sandinya sendiri: sesi di perangkat lain diakhiri,
       sesi yang sedang dipakai (keepTokenHash) tetap berlaku. */
    async changeOwnPassword(userId, passwordHash, keepTokenHash) {
      await exec(
        "UPDATE dbo.users SET password_hash = @hash WHERE id = @id; " +
        "DELETE FROM dbo.sessions WHERE user_id = @id AND token_hash <> @keep;",
        {
          id: [sql.Int, userId],
          hash: [sql.NVarChar(255), passwordHash],
          keep: [sql.Char(64), keepTokenHash]
        }
      );
    },

    async deleteSession(tokenHash) {
      await exec("DELETE FROM dbo.sessions WHERE token_hash = @token", {
        token: [sql.Char(64), tokenHash]
      });
    },

    /* ---------- Pengamat dan kode undangan ---------- */

    /* Kode undangan aktif milik Pengguna, orang yang mengamatinya,
       dan orang yang ia amati. Waktu dikirim sebagai teks ISO UTC. */
    async getSharing(userId) {
      const r = await exec(
        "SELECT TOP 1 code, CONVERT(varchar(19), expires_at, 126) + 'Z' AS expires_at FROM dbo.invitations " +
        "WHERE owner_id = @userId AND used_by IS NULL AND expires_at > SYSUTCDATETIME() ORDER BY id DESC; " +
        "SELECT u.id, u.name, u.email, CONVERT(varchar(19), o.created_at, 126) + 'Z' AS since " +
        "FROM dbo.observers o JOIN dbo.users u ON u.id = o.observer_id " +
        "WHERE o.owner_id = @userId ORDER BY u.name; " +
        "SELECT u.id, u.name, u.email, CONVERT(varchar(19), o.created_at, 126) + 'Z' AS since " +
        "FROM dbo.observers o JOIN dbo.users u ON u.id = o.owner_id " +
        "WHERE o.observer_id = @userId AND u.is_active = 1 ORDER BY u.name;",
        { userId: [sql.Int, userId] }
      );
      const person = (row) => ({ id: row.id, name: row.name, email: row.email, since: row.since });
      const invite = r.recordsets[0][0];
      return {
        invitation: invite ? { code: invite.code, expiresAt: invite.expires_at } : null,
        observers: r.recordsets[1].map(person),
        observing: r.recordsets[2].map(person)
      };
    },

    /* Kode baru menggantikan kode lama yang belum terpakai. */
    async createInvitation(ownerId, code, hours) {
      const r = await exec(
        "DELETE FROM dbo.invitations WHERE owner_id = @ownerId AND used_by IS NULL; " +
        "INSERT INTO dbo.invitations (owner_id, code, expires_at) " +
        "OUTPUT INSERTED.code, CONVERT(varchar(19), INSERTED.expires_at, 126) + 'Z' AS expires_at " +
        "VALUES (@ownerId, @code, DATEADD(HOUR, @hours, SYSUTCDATETIME()))",
        { ownerId: [sql.Int, ownerId], code: [sql.Char(8), code], hours: [sql.Int, hours] }
      ).catch((error) => {
        if (error.number === 2627 || error.number === 2601) {
          error.code = "DUPLICATE_CODE";
        }
        throw error;
      });
      return { code: r.recordset[0].code, expiresAt: r.recordset[0].expires_at };
    },

    async cancelInvitation(ownerId) {
      const r = await exec(
        "DELETE FROM dbo.invitations WHERE owner_id = @ownerId AND used_by IS NULL",
        { ownerId: [sql.Int, ownerId] }
      );
      return r.rowsAffected[0];
    },

    /* Keadaan sebuah kode, untuk pesan galat yang jelas. null bila tidak ada. */
    async findInvitation(code, observerId) {
      const r = await exec(
        "SELECT i.owner_id, u.name AS owner_name, u.role AS owner_role, u.is_active AS owner_active, " +
        "  CASE WHEN i.used_by IS NULL THEN 0 ELSE 1 END AS used, " +
        "  CASE WHEN i.expires_at > SYSUTCDATETIME() THEN 0 ELSE 1 END AS expired, " +
        "  CASE WHEN EXISTS (SELECT 1 FROM dbo.observers o WHERE o.owner_id = i.owner_id AND o.observer_id = @observerId) " +
        "       THEN 1 ELSE 0 END AS already " +
        "FROM dbo.invitations i JOIN dbo.users u ON u.id = i.owner_id WHERE i.code = @code",
        { code: [sql.Char(8), code], observerId: [sql.Int, observerId || 0] }
      );
      const row = r.recordset[0];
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
      const transaction = new sql.Transaction(await getPool());
      await transaction.begin();
      try {
        const request = new sql.Request(transaction);
        request.input("code", sql.Char(8), code);
        request.input("observerId", sql.Int, observerId);
        const r = await request.query(
          "UPDATE dbo.invitations SET used_by = @observerId, used_at = SYSUTCDATETIME() " +
          "OUTPUT INSERTED.owner_id " +
          "WHERE code = @code AND used_by IS NULL AND expires_at > SYSUTCDATETIME() AND owner_id <> @observerId"
        );
        const row = r.recordset[0];
        if (!row) {
          await transaction.rollback();
          return null;
        }
        const link = new sql.Request(transaction);
        link.input("observerId", sql.Int, observerId);
        link.input("ownerId", sql.Int, row.owner_id);
        await link.query(
          "IF NOT EXISTS (SELECT 1 FROM dbo.observers WHERE observer_id = @observerId AND owner_id = @ownerId) " +
          "INSERT INTO dbo.observers (observer_id, owner_id) VALUES (@observerId, @ownerId)"
        );
        await transaction.commit();
        return row.owner_id;
      } catch (error) {
        await transaction.rollback().catch(() => {});
        throw error;
      }
    },

    /* Pemilik yang boleh diamati akun ini (hubungan ada dan pemilik aktif), atau null */
    async findObservedOwner(observerId, ownerId) {
      const r = await exec(
        "SELECT u.id, u.name FROM dbo.observers o JOIN dbo.users u ON u.id = o.owner_id " +
        "WHERE o.observer_id = @observerId AND o.owner_id = @ownerId AND u.is_active = 1 AND u.role = 'member'",
        { observerId: [sql.Int, observerId], ownerId: [sql.Int, ownerId] }
      );
      const row = r.recordset[0];
      return row ? { id: row.id, name: row.name } : null;
    },

    /* Putus hubungan: dipakai pemilik (hentikan akses) maupun pengamat (berhenti mengamati) */
    async removeObserver(ownerId, observerId) {
      const r = await exec(
        "DELETE FROM dbo.observers WHERE owner_id = @ownerId AND observer_id = @observerId",
        { ownerId: [sql.Int, ownerId], observerId: [sql.Int, observerId] }
      );
      return r.rowsAffected[0];
    },

    /* ---------- Admin: hanya angka ringkasan dan data akun, tanpa isi keuangan ---------- */

    async adminSummary() {
      const r = await exec(
        "SELECT " +
        "  (SELECT COUNT(*) FROM dbo.users WHERE role = 'member') AS members, " +
        "  (SELECT COUNT(*) FROM dbo.users WHERE role = 'member' AND is_active = 1) AS active, " +
        "  (SELECT COUNT(*) FROM dbo.users WHERE role = 'member' AND created_at >= " +
        "     DATEFROMPARTS(YEAR(SYSDATETIME()), MONTH(SYSDATETIME()), 1)) AS new_this_month, " +
        "  (SELECT COUNT(*) FROM dbo.observers) AS observers, " +
        "  (SELECT COUNT(*) FROM dbo.transactions) AS transactions, " +
        "  (SELECT COUNT(*) FROM dbo.default_categories) AS default_categories; " +
        "SELECT CONVERT(char(7), tx_date, 23) AS month, COUNT(*) AS n FROM dbo.transactions " +
        "WHERE tx_date >= DATEADD(MONTH, -5, DATEFROMPARTS(YEAR(SYSDATETIME()), MONTH(SYSDATETIME()), 1)) " +
        "GROUP BY CONVERT(char(7), tx_date, 23) ORDER BY month;"
      );
      const row = r.recordsets[0][0];
      return {
        members: row.members,
        active: row.active,
        inactive: row.members - row.active,
        newThisMonth: row.new_this_month,
        observers: row.observers,
        transactions: row.transactions,
        defaultCategories: row.default_categories,
        transactionsPerMonth: r.recordsets[1].map((m) => ({ month: m.month, count: m.n }))
      };
    },

    async adminListUsers() {
      const r = await exec(
        "SELECT id, name, email, role, is_active, CONVERT(char(10), created_at, 23) AS created " +
        "FROM dbo.users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, name"
      );
      return r.recordset.map((row) => Object.assign(mapUser(row), { created: row.created }));
    },

    async adminFindUser(id) {
      const r = await exec("SELECT id, name, email, role, is_active FROM dbo.users WHERE id = @id", {
        id: [sql.Int, id]
      });
      return r.recordset[0] ? mapUser(r.recordset[0]) : null;
    },

    /* Hanya akun member yang bisa diubah. Menonaktifkan akun juga mengakhiri semua sesinya. */
    async adminSetActive(id, active) {
      const r = await exec(
        "UPDATE dbo.users SET is_active = @active WHERE id = @id AND role = 'member'; " +
        "IF @active = 0 DELETE FROM dbo.sessions WHERE user_id = @id;",
        { id: [sql.Int, id], active: [sql.Bit, active ? 1 : 0] }
      );
      return r.rowsAffected[0];
    },

    /* Ganti kata sandi dan keluarkan akun itu dari semua perangkat */
    async adminSetPassword(id, passwordHash) {
      const r = await exec(
        "UPDATE dbo.users SET password_hash = @hash WHERE id = @id AND role = 'member'; " +
        "DELETE FROM dbo.sessions WHERE user_id = @id;",
        { id: [sql.Int, id], hash: [sql.NVarChar(255), passwordHash] }
      );
      return r.rowsAffected[0];
    },

    async listDefaultCategories() {
      const r = await exec(
        "SELECT id, name, type, color, is_locked FROM dbo.default_categories ORDER BY id"
      );
      return r.recordset.map((row) => ({
        id: row.id, name: row.name, type: row.type, color: row.color, locked: Boolean(row.is_locked)
      }));
    },

    async insertDefaultCategory(category) {
      const r = await exec(
        "INSERT INTO dbo.default_categories (name, type, color) OUTPUT INSERTED.id VALUES (@name, @type, @color)",
        {
          name: [sql.NVarChar(40), category.name],
          type: [sql.VarChar(7), category.type],
          color: [sql.Char(7), category.color]
        }
      );
      return r.recordset[0].id;
    },

    /* Kategori terkunci (dipakai aplikasi) tidak bisa diubah atau dihapus */
    async updateDefaultCategory(category) {
      const r = await exec(
        "UPDATE dbo.default_categories SET name = @name, type = @type, color = @color " +
        "WHERE id = @id AND is_locked = 0",
        {
          id: [sql.Int, category.id],
          name: [sql.NVarChar(40), category.name],
          type: [sql.VarChar(7), category.type],
          color: [sql.Char(7), category.color]
        }
      );
      return r.rowsAffected[0];
    },

    async deleteDefaultCategory(id) {
      const r = await exec("DELETE FROM dbo.default_categories WHERE id = @id AND is_locked = 0", {
        id: [sql.Int, id]
      });
      return r.rowsAffected[0];
    },

    forUser: forUser
  };

  /* ---------- Data keuangan milik satu akun ---------- */
  function forUser(USER_ID) {
    async function run(text, params) {
      const request = (await getPool()).request();
      request.input("userId", sql.Int, USER_ID);
      Object.keys(params || {}).forEach((name) => {
        request.input(name, params[name][0], params[name][1]);
      });
      return request.query(text);
    }

    const txParams = (tx) => ({
      wallet: [sql.Int, tx.walletId],
      category: [sql.Int, tx.categoryId],
      amount: [sql.Decimal(18, 2), tx.amount],
      type: [sql.VarChar(7), tx.type],
      date: [sql.VarChar(10), tx.date],
      note: [sql.NVarChar(120), tx.note]
    });

    return {
      async listWallets() {
        const r = await run(
          "SELECT id, name, opening_balance FROM dbo.wallets WHERE user_id = @userId ORDER BY id"
        );
        return r.recordset.map((row) => ({
          id: row.id, name: row.name, openingBalance: Number(row.opening_balance)
        }));
      },

      async insertWallet(wallet) {
        const r = await run(
          "INSERT INTO dbo.wallets (user_id, name, opening_balance) OUTPUT INSERTED.id " +
          "VALUES (@userId, @name, @opening)",
          { name: [sql.NVarChar(30), wallet.name], opening: [sql.Decimal(18, 2), wallet.openingBalance] }
        );
        return r.recordset[0].id;
      },

      async updateWallet(wallet) {
        const r = await run(
          "UPDATE dbo.wallets SET name = @name, opening_balance = @opening WHERE id = @id AND user_id = @userId",
          {
            id: [sql.Int, wallet.id],
            name: [sql.NVarChar(30), wallet.name],
            opening: [sql.Decimal(18, 2), wallet.openingBalance]
          }
        );
        return r.rowsAffected[0];
      },

      async countTransactionsByWallet(walletId) {
        const r = await run(
          "SELECT COUNT(*) AS n FROM dbo.transactions WHERE wallet_id = @id AND user_id = @userId",
          { id: [sql.Int, walletId] }
        );
        return r.recordset[0].n;
      },

      async deleteWallet(id) {
        const r = await run("DELETE FROM dbo.wallets WHERE id = @id AND user_id = @userId", {
          id: [sql.Int, id]
        });
        return r.rowsAffected[0];
      },

      async listCategories() {
        const r = await run(
          "SELECT id, name, type, color, is_locked FROM dbo.categories WHERE user_id = @userId ORDER BY id"
        );
        return r.recordset.map((row) => ({
          id: row.id, name: row.name, type: row.type, color: row.color, locked: Boolean(row.is_locked)
        }));
      },

      async listTransactions() {
        const r = await run(
          "SELECT id, CONVERT(char(10), tx_date, 23) AS date, type, category_id, wallet_id, amount, note, transfer_id " +
          "FROM dbo.transactions WHERE user_id = @userId ORDER BY tx_date DESC, id DESC"
        );
        return r.recordset.map((row) => ({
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
          "INSERT INTO dbo.transactions (user_id, wallet_id, category_id, amount, type, tx_date, note) " +
          "OUTPUT INSERTED.id " +
          "VALUES (@userId, @wallet, @category, @amount, @type, CONVERT(date, @date, 23), @note)",
          txParams(tx)
        );
        return r.recordset[0].id;
      },

      async updateTransaction(tx) {
        const params = txParams(tx);
        params.id = [sql.Int, tx.id];
        const r = await run(
          "UPDATE dbo.transactions SET wallet_id = @wallet, category_id = @category, amount = @amount, " +
          "type = @type, tx_date = CONVERT(date, @date, 23), note = @note " +
          "WHERE id = @id AND user_id = @userId AND transfer_id IS NULL",
          params
        );
        return r.rowsAffected[0];
      },

      async deleteTransaction(id) {
        const r = await run("DELETE FROM dbo.transactions WHERE id = @id AND user_id = @userId AND transfer_id IS NULL", {
          id: [sql.Int, id]
        });
        return r.rowsAffected[0];
      },

      async countTransactionsByCategory(categoryId) {
        const r = await run(
          "SELECT COUNT(*) AS n FROM dbo.transactions WHERE category_id = @id AND user_id = @userId",
          { id: [sql.Int, categoryId] }
        );
        return r.recordset[0].n;
      },

      async countTransfersByWallet(walletId) {
        const r = await run(
          "SELECT COUNT(*) AS n FROM dbo.transfers WHERE (from_wallet_id = @id OR to_wallet_id = @id) AND user_id = @userId",
          { id: [sql.Int, walletId] }
        );
        return r.recordset[0].n;
      },

      async listTransfers() {
        const r = await run(
          "SELECT id, from_wallet_id, to_wallet_id, amount, fee, CONVERT(char(10), tx_date, 23) AS date, note " +
          "FROM dbo.transfers WHERE user_id = @userId ORDER BY tx_date DESC, id DESC"
        );
        return r.recordset.map((row) => ({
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
        const transaction = new sql.Transaction(await getPool());
        await transaction.begin();
        try {
          const query = (text, params) => {
            const request = new sql.Request(transaction);
            request.input("userId", sql.Int, USER_ID);
            Object.keys(params).forEach((name) => request.input(name, params[name][0], params[name][1]));
            return request.query(text);
          };

          const r = await query(
            "INSERT INTO dbo.transfers (user_id, from_wallet_id, to_wallet_id, amount, fee, tx_date, note) " +
            "OUTPUT INSERTED.id " +
            "VALUES (@userId, @from, @to, @amount, @fee, CONVERT(date, @date, 23), @note)",
            {
              from: [sql.Int, t.fromWalletId],
              to: [sql.Int, t.toWalletId],
              amount: [sql.Decimal(18, 2), t.amount],
              fee: [sql.Decimal(18, 2), t.fee],
              date: [sql.VarChar(10), t.date],
              note: [sql.NVarChar(120), t.note]
            }
          );
          const transferId = r.recordset[0].id;

          if (t.fee > 0) {
            await query(
              "INSERT INTO dbo.transactions (user_id, wallet_id, category_id, amount, type, tx_date, note, transfer_id) " +
              "VALUES (@userId, @from, @category, @fee, 'expense', CONVERT(date, @date, 23), @note, @transferId)",
              {
                from: [sql.Int, t.fromWalletId],
                category: [sql.Int, feeCategoryId],
                fee: [sql.Decimal(18, 2), t.fee],
                date: [sql.VarChar(10), t.date],
                note: [sql.NVarChar(120), ("Biaya admin: " + (t.note || "pindah dana")).slice(0, 120)],
                transferId: [sql.Int, transferId]
              }
            );
          }
          await transaction.commit();
          return transferId;
        } catch (error) {
          await transaction.rollback().catch(() => {});
          throw error;
        }
      },

      /* Hapus pindah dana beserta transaksi biaya adminnya. */
      async deleteTransfer(id) {
        const transaction = new sql.Transaction(await getPool());
        await transaction.begin();
        try {
          const query = (text) => {
            const request = new sql.Request(transaction);
            request.input("userId", sql.Int, USER_ID);
            request.input("id", sql.Int, id);
            return request.query(text);
          };
          await query("DELETE FROM dbo.transactions WHERE transfer_id = @id AND user_id = @userId");
          const r = await query("DELETE FROM dbo.transfers WHERE id = @id AND user_id = @userId");
          await transaction.commit();
          return r.rowsAffected[0];
        } catch (error) {
          await transaction.rollback().catch(() => {});
          throw error;
        }
      },

      async insertCategory(category) {
        const r = await run(
          "INSERT INTO dbo.categories (user_id, name, type, color, is_locked) OUTPUT INSERTED.id " +
          "VALUES (@userId, @name, @type, @color, @locked)",
          {
            name: [sql.NVarChar(40), category.name],
            type: [sql.VarChar(7), category.type],
            color: [sql.Char(7), category.color],
            locked: [sql.Bit, category.locked ? 1 : 0]
          }
        );
        return r.recordset[0].id;
      },

      async updateCategory(category) {
        const r = await run(
          "UPDATE dbo.categories SET name = @name, type = @type WHERE id = @id AND user_id = @userId",
          {
            id: [sql.Int, category.id],
            name: [sql.NVarChar(40), category.name],
            type: [sql.VarChar(7), category.type]
          }
        );
        return r.rowsAffected[0];
      },

      /* Hapus kategori: transaksinya dipindah dulu ke kategori cadangan,
         semuanya dalam satu transaksi database (berhasil semua atau batal semua). */
      async deleteCategory(id, fallbackId) {
        const transaction = new sql.Transaction(await getPool());
        await transaction.begin();
        try {
          const query = (text, params) => {
            const request = new sql.Request(transaction);
            request.input("userId", sql.Int, USER_ID);
            Object.keys(params).forEach((name) => request.input(name, sql.Int, params[name]));
            return request.query(text);
          };

          let moved = 0;
          if (fallbackId) {
            const r = await query(
              "UPDATE dbo.transactions SET category_id = @fallback WHERE category_id = @id AND user_id = @userId",
              { id: id, fallback: fallbackId }
            );
            moved = r.rowsAffected[0];
          }
          await query("DELETE FROM dbo.budgets WHERE category_id = @id AND user_id = @userId", { id: id });
          const removed = await query(
            "DELETE FROM dbo.categories WHERE id = @id AND user_id = @userId",
            { id: id }
          );
          await transaction.commit();
          return { removed: removed.rowsAffected[0], moved: moved };
        } catch (error) {
          await transaction.rollback().catch(() => {});
          throw error;
        }
      }
    };
  }

  return accounts;
}

module.exports = { createRepo };
