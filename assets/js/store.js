/* FinTrack - Data layer.
   Dua mode, dipilih otomatis saat halaman dibuka:
   - "api"   : data dari database MySQL lewat server Node.js (npm start)
   - "local" : data demo di localStorage (dipakai di Vercel atau tanpa server)
   Semua data dimuat ke memori saat awal, jadi pembacaan tetap sinkron;
   hanya penulisan (simpan/hapus) yang mengembalikan Promise.
   Struktur data mengikuti ER-D di docs/perancangan.md. */
(function (global) {
  "use strict";

  var KEYS = {
    transactions: "fintrack.v3.transactions",
    categories: "fintrack.v3.categories",
    wallets: "fintrack.v3.wallets",
    transfers: "fintrack.v3.transfers"
  };
  var memory = {}; /* cadangan bila localStorage tidak tersedia */

  /* Keuangan siapa yang sedang dilihat (id pemilik, bila sedang mengamati orang lain).
     Disimpan per tab browser, jadi tab lain tetap menampilkan keuangan sendiri. */
  var VIEW_KEY = "fintrack.viewOwner";

  function readViewOwner() {
    try {
      var id = Number(global.sessionStorage.getItem(VIEW_KEY));
      return Number.isInteger(id) && id > 0 ? id : null;
    } catch (error) {
      return null;
    }
  }

  function writeViewOwner(id) {
    try {
      if (id) {
        global.sessionStorage.setItem(VIEW_KEY, String(id));
      } else {
        global.sessionStorage.removeItem(VIEW_KEY);
      }
    } catch (error) {
      /* abaikan: kembali ke keuangan sendiri */
    }
  }

  /* Pasang tanda "hanya lihat" sedini mungkin agar tombol ubah tidak sempat terlihat */
  if (readViewOwner()) {
    global.document.documentElement.classList.add("is-readonly");
  }

  var DEFAULT_WALLETS = [
    { id: 1, name: "Dompet tunai", openingBalance: 5000000 },
    { id: 2, name: "Rekening BCA", openingBalance: 10000000 },
    { id: 3, name: "GoPay", openingBalance: 4000000 }
  ];

  var DEFAULT_CATEGORIES = [
    { id: 1, name: "Gaji & Tunjangan", type: "income", color: "#22c55e", locked: false },
    { id: 2, name: "Proyek Freelance", type: "income", color: "#2dd4bf", locked: false },
    { id: 3, name: "Makanan & Minuman", type: "expense", color: "#f87171", locked: false },
    { id: 4, name: "Transportasi & Bensin", type: "expense", color: "#fbbf24", locked: false },
    { id: 5, name: "Belanja Bulanan", type: "expense", color: "#c084fc", locked: false },
    { id: 6, name: "Sewa & Tagihan", type: "expense", color: "#60a5fa", locked: false },
    { id: 7, name: "Hiburan & Liburan", type: "expense", color: "#f472b6", locked: false },
    { id: 8, name: "Lainnya", type: "expense", color: "#cbd5e1", locked: true },
    { id: 9, name: "Pemasukan lainnya", type: "income", color: "#a3e635", locked: true },
    { id: 10, name: "Biaya admin", type: "expense", color: "#94a3b8", locked: true }
  ];

  var FEE_CATEGORY_NAME = "Biaya admin";
  var COLOR_PALETTE = ["#38bdf8", "#fb923c", "#a78bfa", "#34d399", "#f9a8d4", "#facc15"];

  /* ---------- Mock data transaksi (Mei - Okt 2026) ---------- */
  var SEED_MONTHS = ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"];
  var EXPENSE_FACTOR = [0.92, 1.05, 0.97, 1.08, 0.95, 1];
  var FREELANCE_FACTOR = [0.6, 1.2, 0.8, 1.4, 0.9, 1];

  function round10k(value) {
    return Math.round(value / 10000) * 10000;
  }

  function seedTransactions() {
    var list = [];
    var id = 1;

    SEED_MONTHS.forEach(function (month, i) {
      var f = EXPENSE_FACTOR[i];
      var rows = [
        ["01", 1, 15000000, "Gaji bulanan", 2],
        ["02", 6, round10k(3100000 * f), "Sewa kos dan internet", 2],
        ["03", 3, round10k(1600000 * f), "Makan harian dan kopi", 3],
        ["05", 5, round10k(2150000 * f), "Belanja bulanan supermarket", 2],
        ["07", 3, round10k(1400000 * f), "Makan bersama keluarga", 1],
        ["08", 4, round10k(1100000 * f), "Bensin dan parkir", 3],
        ["09", 7, round10k(700000 * f), "Langganan streaming dan bioskop", 3],
        ["11", 3, round10k(1200000 * f), "Pesan antar akhir pekan", 1],
        ["12", 2, round10k(3500000 * FREELANCE_FACTOR[i]), "Proyek desain landing page", 2]
      ];
      rows.forEach(function (r) {
        var category = DEFAULT_CATEGORIES[r[1] - 1];
        list.push({
          id: id++,
          date: month + "-" + r[0],
          type: category.type,
          categoryId: r[1],
          walletId: i === SEED_MONTHS.length - 1 ? r[4] : 2,
          amount: r[2],
          note: r[3],
          transferId: null
        });
      });
    });

    /* Biaya admin dari pindah dana contoh no. 2 (lihat seedTransfers) */
    list.push({
      id: id++, date: "2026-10-12", type: "expense", categoryId: 10, walletId: 2,
      amount: 2500, note: "Biaya admin: Isi saldo GoPay", transferId: 2
    });
    return list;
  }

  /* Pindah dana contoh: setor tunai ke BCA (tanpa biaya) dan isi saldo GoPay (biaya 2.500) */
  function seedTransfers() {
    return [
      { id: 1, fromWalletId: 1, toWalletId: 2, amount: 1000000, fee: 0, date: "2026-10-10", note: "Setor tunai ke BCA" },
      { id: 2, fromWalletId: 2, toWalletId: 3, amount: 500000, fee: 2500, date: "2026-10-12", note: "Isi saldo GoPay" }
    ];
  }

  /* ---------- Penyimpanan lokal (mode "local") ---------- */
  function readLocal(key) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return memory[key] || null;
    }
  }

  function writeLocal(key, value) {
    memory[key] = value;
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* abaikan: data tetap ada di memori selama halaman terbuka */
    }
  }

  function loadLocal(key, seedFn) {
    var data = readLocal(key);
    if (!Array.isArray(data)) {
      data = seedFn();
      writeLocal(key, data);
    }
    return data;
  }

  /* ---------- State di memori ---------- */
  var state = {
    mode: "local",
    dbError: false,
    user: null,
    viewing: null,      /* { id, name } pemilik yang sedang diamati, atau null */
    readOnly: false,
    observing: [],      /* daftar { id, name } yang boleh diamati akun ini */
    accessLost: null,   /* nama/keterangan bila akses pengamat baru saja dicabut */
    wallets: [],
    categories: [],
    transactions: [],
    transfers: []
  };

  function copyCategories() {
    return DEFAULT_CATEGORIES.map(function (c) { return Object.assign({}, c); });
  }

  function copyWallets() {
    return DEFAULT_WALLETS.map(function (w) { return Object.assign({}, w); });
  }

  function initLocal(dbError) {
    state.mode = "local";
    state.dbError = Boolean(dbError);
    state.wallets = loadLocal(KEYS.wallets, copyWallets);
    state.categories = loadLocal(KEYS.categories, copyCategories);
    state.transactions = loadLocal(KEYS.transactions, seedTransactions);
    state.transfers = loadLocal(KEYS.transfers, seedTransfers);
  }

  function persistLocal() {
    if (state.mode === "local") {
      writeLocal(KEYS.wallets, state.wallets);
      writeLocal(KEYS.categories, state.categories);
      writeLocal(KEYS.transactions, state.transactions);
      writeLocal(KEYS.transfers, state.transfers);
    }
  }

  /* ---------- Pemanggil API ---------- */
  function api(method, url, body) {
    var options = { method: method, cache: "no-store" };
    if (body) {
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(body);
    }
    return fetch(url, options).then(function (res) {
      if (res.status === 401) {
        /* belum login atau sesi berakhir: kembali ke halaman login */
        global.location.href = "../index.html";
        return new Promise(function () {});
      }
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var error = new Error(data.error || "Permintaan gagal (" + res.status + ").");
          error.status = res.status;
          throw error;
        }
        return data;
      });
    });
  }

  /* Ambil semua data dari server (dipakai saat awal dan setelah pindah dana).
     Bila sedang mengamati orang lain tetapi aksesnya sudah dicabut, kembali ke keuangan sendiri. */
  function loadFromApi() {
    var owner = readViewOwner();
    var url = "/api/bootstrap" + (owner ? "?owner=" + owner : "");
    return api("GET", url).catch(function (error) {
      if (owner && (error.status === 403 || error.status === 400)) {
        writeViewOwner(null);
        state.accessLost = error.message;
        return api("GET", "/api/bootstrap");
      }
      throw error;
    }).then(function (data) {
      state.user = data.user || null;
      state.viewing = data.viewing || null;
      state.readOnly = Boolean(data.readOnly);
      state.observing = data.observing || [];
      global.document.documentElement.classList.toggle("is-readonly", state.readOnly);
      state.wallets = data.wallets;
      state.categories = data.categories;
      state.transactions = data.transactions;
      state.transfers = data.transfers || [];
    });
  }

  function init() {
    if (global.location.protocol === "file:") {
      initLocal(false);
      return Promise.resolve();
    }
    return loadFromApi().then(function () {
      state.mode = "api";
      state.dbError = false;
    }).catch(function (error) {
      /* 404 = tidak ada server API (hosting statis): diam-diam pakai data lokal.
         Kesalahan lain = server ada tetapi database bermasalah: beri tanda. */
      writeViewOwner(null);
      global.document.documentElement.classList.remove("is-readonly");
      initLocal(Boolean(error.status) && error.status !== 404);
    });
  }

  /* Penjaga: di mode hanya lihat, semua penyimpanan dan penghapusan ditolak */
  function readOnlyError() {
    return Promise.reject(new Error("Mode hanya lihat: data " +
      (state.viewing ? state.viewing.name : "orang lain") + " tidak dapat diubah."));
  }

  function upsertById(list, item) {
    var found = false;
    var result = list.map(function (x) {
      if (x.id === item.id) {
        found = true;
        return item;
      }
      return x;
    });
    if (!found) {
      result.push(item);
    }
    return result;
  }

  function fallbackFor(category) {
    return state.categories.filter(function (c) {
      return c.locked && c.type === category.type && c.name !== FEE_CATEGORY_NAME;
    })[0] || null;
  }

  /* ---------- API publik ---------- */
  var store = {
    ready: null,

    mode: function () { return state.mode; },
    dbError: function () { return state.dbError; },

    /* Akun yang sedang login (mode "api"), atau null di mode demo lokal */
    user: function () { return state.user; },

    /* Pengamat: keuangan siapa yang ditampilkan dan apakah hanya lihat */
    viewing: function () { return state.viewing; },
    readOnly: function () { return state.readOnly; },
    observing: function () { return state.observing; },
    accessLost: function () { return state.accessLost; },

    /* Ganti keuangan yang ditampilkan (null = keuangan sendiri), lalu buka halaman tujuan */
    setView: function (ownerId, target) {
      writeViewOwner(ownerId ? Number(ownerId) : null);
      if (target) {
        global.location.href = target;
      } else {
        global.location.reload();
      }
    },

    /* Pemanggil API umum untuk halaman lain (mis. halaman Pengamat) */
    request: function (method, url, body) {
      return api(method, url, body);
    },

    wallets: function () { return state.wallets; },

    walletById: function (id) {
      return state.wallets.filter(function (w) { return w.id === Number(id); })[0] || null;
    },

    categories: function () { return state.categories; },

    categoryById: function (id) {
      return state.categories.filter(function (c) { return c.id === Number(id); })[0] || null;
    },

    transactions: function () { return state.transactions; },

    sortedTransactions: function () {
      return state.transactions.slice().sort(function (a, b) {
        if (a.date !== b.date) {
          return a.date < b.date ? 1 : -1;
        }
        return b.id - a.id;
      });
    },

    transactionById: function (id) {
      return state.transactions.filter(function (t) { return t.id === Number(id); })[0] || null;
    },

    countByCategory: function (categoryId) {
      return state.transactions.filter(function (t) { return t.categoryId === categoryId; }).length;
    },

    /* Tambah (tanpa id) atau perbarui (dengan id). Mengembalikan Promise<transaksi>. */
    saveTransaction: function (tx) {
      if (state.readOnly) {
        return readOnlyError();
      }
      if (state.mode === "api") {
        var request = tx.id
          ? api("PUT", "/api/transactions/" + tx.id, tx)
          : api("POST", "/api/transactions", tx);
        return request.then(function (saved) {
          state.transactions = upsertById(state.transactions, saved);
          return saved;
        });
      }
      var current = tx.id ? store.transactionById(tx.id) : null;
      if (current && current.transferId) {
        return Promise.reject(new Error("Transaksi ini adalah biaya pindah dana. Hapus lewat halaman Pindah dana."));
      }
      var item = Object.assign({}, tx, { transferId: null });
      if (!item.id) {
        item.id = state.transactions.reduce(function (max, t) { return Math.max(max, t.id); }, 0) + 1;
      }
      state.transactions = upsertById(state.transactions, item);
      persistLocal();
      return Promise.resolve(item);
    },

    deleteTransaction: function (id) {
      if (state.readOnly) {
        return readOnlyError();
      }
      id = Number(id);
      function removeLocal() {
        state.transactions = state.transactions.filter(function (t) { return t.id !== id; });
        persistLocal();
      }
      if (state.mode === "api") {
        return api("DELETE", "/api/transactions/" + id).then(removeLocal);
      }
      var current = store.transactionById(id);
      if (current && current.transferId) {
        return Promise.reject(new Error("Transaksi ini adalah biaya pindah dana. Hapus lewat halaman Pindah dana."));
      }
      removeLocal();
      return Promise.resolve();
    },

    /* Tambah (tanpa id) atau perbarui (dengan id). Mengembalikan Promise<kategori>. */
    saveCategory: function (category) {
      if (state.readOnly) {
        return readOnlyError();
      }
      if (state.mode === "api") {
        var request = category.id
          ? api("PUT", "/api/categories/" + category.id, { name: category.name, type: category.type })
          : api("POST", "/api/categories", { name: category.name, type: category.type });
        return request.then(function (saved) {
          state.categories = upsertById(state.categories, saved);
          return saved;
        });
      }
      var item;
      if (category.id && store.categoryById(category.id) && store.categoryById(category.id).locked) {
        return Promise.reject(new Error("Kategori bawaan tidak dapat diubah."));
      }
      if (category.id) {
        item = Object.assign({}, store.categoryById(category.id), { name: category.name, type: category.type });
      } else {
        var id = state.categories.reduce(function (max, c) { return Math.max(max, c.id); }, 0) + 1;
        item = {
          id: id, name: category.name, type: category.type,
          color: COLOR_PALETTE[id % COLOR_PALETTE.length], locked: false
        };
      }
      state.categories = upsertById(state.categories, item);
      persistLocal();
      return Promise.resolve(item);
    },

    /* Hapus kategori; transaksinya dipindah ke kategori cadangan sejenis. */
    deleteCategory: function (id) {
      if (state.readOnly) {
        return readOnlyError();
      }
      id = Number(id);
      var category = store.categoryById(id);
      var fallback = category ? fallbackFor(category) : null;

      function applyLocal() {
        if (fallback) {
          state.transactions = state.transactions.map(function (t) {
            if (t.categoryId === id) {
              t.categoryId = fallback.id;
            }
            return t;
          });
        }
        state.categories = state.categories.filter(function (c) { return c.id !== id; });
        persistLocal();
      }

      if (state.mode === "api") {
        return api("DELETE", "/api/categories/" + id).then(applyLocal);
      }
      applyLocal();
      return Promise.resolve();
    },

    countByWallet: function (walletId) {
      return state.transactions.filter(function (t) { return t.walletId === walletId; }).length;
    },

    /* Saldo satu dompet = saldo awal + pemasukan - pengeluaran dompet itu */
    walletBalance: function (walletId) {
      walletId = Number(walletId);
      var wallet = store.walletById(walletId);
      var balance = state.transactions.reduce(function (sum, t) {
        if (t.walletId !== walletId) {
          return sum;
        }
        return sum + (t.type === "income" ? t.amount : -t.amount);
      }, wallet ? wallet.openingBalance : 0);
      /* pindah dana: dana masuk menambah, dana keluar mengurangi (biaya admin sudah ada di transaksi) */
      return state.transfers.reduce(function (sum, t) {
        if (t.toWalletId === walletId) {
          sum += t.amount;
        }
        if (t.fromWalletId === walletId) {
          sum -= t.amount;
        }
        return sum;
      }, balance);
    },

    countTransfersByWallet: function (walletId) {
      return state.transfers.filter(function (t) {
        return t.fromWalletId === walletId || t.toWalletId === walletId;
      }).length;
    },

    /* Jumlah transaksi dan pindah dana yang memakai dompet ini */
    countActivityByWallet: function (walletId) {
      return store.countByWallet(walletId) + store.countTransfersByWallet(walletId);
    },

    transfers: function () {
      return state.transfers.slice().sort(function (a, b) {
        if (a.date !== b.date) {
          return a.date < b.date ? 1 : -1;
        }
        return b.id - a.id;
      });
    },

    transferById: function (id) {
      return state.transfers.filter(function (t) { return t.id === Number(id); })[0] || null;
    },

    /* Pindah dana antar dompet. Biaya admin (bila ada) dicatat sebagai pengeluaran
       kategori "Biaya admin" di dompet asal. Mengembalikan Promise. */
    saveTransfer: function (t) {
      if (state.readOnly) {
        return readOnlyError();
      }
      var payload = {
        fromWalletId: t.fromWalletId, toWalletId: t.toWalletId, amount: t.amount,
        fee: t.fee || 0, date: t.date, note: t.note || ""
      };
      if (state.mode === "api") {
        return api("POST", "/api/transfers", payload).then(loadFromApi);
      }

      if (payload.fromWalletId === payload.toWalletId) {
        return Promise.reject(new Error("Dompet asal dan tujuan tidak boleh sama."));
      }
      var available = store.walletBalance(payload.fromWalletId);
      if (payload.amount + payload.fee > available) {
        return Promise.reject(new Error("Saldo dompet asal tidak cukup."));
      }

      var transferId = state.transfers.reduce(function (max, x) { return Math.max(max, x.id); }, 0) + 1;
      state.transfers = state.transfers.concat([Object.assign({ id: transferId }, payload)]);

      if (payload.fee > 0) {
        var feeCategory = state.categories.filter(function (c) {
          return c.name.toLowerCase() === FEE_CATEGORY_NAME.toLowerCase();
        })[0];
        if (!feeCategory) {
          feeCategory = {
            id: state.categories.reduce(function (max, c) { return Math.max(max, c.id); }, 0) + 1,
            name: FEE_CATEGORY_NAME, type: "expense", color: "#94a3b8", locked: true
          };
          state.categories = state.categories.concat([feeCategory]);
        }
        state.transactions = state.transactions.concat([{
          id: state.transactions.reduce(function (max, x) { return Math.max(max, x.id); }, 0) + 1,
          date: payload.date, type: "expense", categoryId: feeCategory.id, walletId: payload.fromWalletId,
          amount: payload.fee, note: ("Biaya admin: " + (payload.note || "pindah dana")).slice(0, 120),
          transferId: transferId
        }]);
      }
      persistLocal();
      return Promise.resolve();
    },

    /* Hapus pindah dana beserta transaksi biaya adminnya */
    deleteTransfer: function (id) {
      if (state.readOnly) {
        return readOnlyError();
      }
      id = Number(id);
      if (state.mode === "api") {
        return api("DELETE", "/api/transfers/" + id).then(loadFromApi);
      }
      state.transfers = state.transfers.filter(function (t) { return t.id !== id; });
      state.transactions = state.transactions.filter(function (t) { return t.transferId !== id; });
      persistLocal();
      return Promise.resolve();
    },

    walletBalances: function () {
      return state.wallets.map(function (w) {
        return { wallet: w, balance: store.walletBalance(w.id) };
      });
    },

    /* Tambah (tanpa id) atau perbarui (dengan id). Mengembalikan Promise<dompet>. */
    saveWallet: function (wallet) {
      if (state.readOnly) {
        return readOnlyError();
      }
      var payload = { name: wallet.name, openingBalance: wallet.openingBalance };
      if (state.mode === "api") {
        var request = wallet.id
          ? api("PUT", "/api/wallets/" + wallet.id, payload)
          : api("POST", "/api/wallets", payload);
        return request.then(function (saved) {
          state.wallets = upsertById(state.wallets, saved);
          return saved;
        });
      }
      var item = Object.assign({}, payload);
      item.id = wallet.id || state.wallets.reduce(function (max, w) { return Math.max(max, w.id); }, 0) + 1;
      state.wallets = upsertById(state.wallets, item);
      persistLocal();
      return Promise.resolve(item);
    },

    /* Dompet yang masih punya transaksi atau yang terakhir tidak boleh dihapus. */
    deleteWallet: function (id) {
      if (state.readOnly) {
        return readOnlyError();
      }
      id = Number(id);
      function removeLocal() {
        state.wallets = state.wallets.filter(function (w) { return w.id !== id; });
        persistLocal();
      }
      if (state.mode === "api") {
        return api("DELETE", "/api/wallets/" + id).then(removeLocal);
      }
      if (store.countActivityByWallet(id) > 0) {
        return Promise.reject(new Error("Dompet masih punya transaksi atau pindah dana. Hapus dulu datanya."));
      }
      if (state.wallets.length <= 1) {
        return Promise.reject(new Error("Minimal harus ada satu dompet."));
      }
      removeLocal();
      return Promise.resolve();
    },

    /* Bulan yang punya transaksi, urut terbaru dulu (format YYYY-MM) */
    months: function () {
      var seen = {};
      state.transactions.forEach(function (t) { seen[t.date.slice(0, 7)] = true; });
      return Object.keys(seen).sort().reverse();
    },

    /* Bulan transaksi terbaru; akun tanpa transaksi memakai bulan berjalan */
    latestMonth: function () {
      var now = new Date();
      var month = now.getMonth() + 1;
      return store.months()[0] || now.getFullYear() + "-" + (month < 10 ? "0" + month : month);
    },

    summary: function (month) {
      var result = { income: 0, expense: 0 };
      state.transactions.forEach(function (t) {
        if (t.date.slice(0, 7) === month) {
          result[t.type] += t.amount;
        }
      });
      return result;
    },

    /* Total per kategori untuk satu bulan dan tipe tertentu, terbesar dulu */
    totalsByCategory: function (month, type) {
      var totals = {};
      state.transactions.forEach(function (t) {
        if (t.date.slice(0, 7) === month && t.type === type) {
          totals[t.categoryId] = (totals[t.categoryId] || 0) + t.amount;
        }
      });
      return Object.keys(totals).map(function (id) {
        return { category: store.categoryById(id), total: totals[id] };
      }).filter(function (row) { return row.category; })
        .sort(function (a, b) { return b.total - a.total; });
    },

    /* Total saldo = jumlah saldo semua dompet */
    balance: function () {
      return store.walletBalances().reduce(function (sum, row) { return sum + row.balance; }, 0);
    }
  };

  store.ready = init();

  global.FT = global.FT || {};
  global.FT.store = store;
})(window);
