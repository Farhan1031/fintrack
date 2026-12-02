/* FinTrack - Halaman Daftar Transaksi: filter, tabel, pagination, hapus dengan modal */
FT.store.ready.then(function () {
  "use strict";

  var S = FT.store;
  var U = FT.ui;
  var PAGE_SIZE = 8;
  var state = { type: "all", category: "", wallet: "", query: "", page: 1 };

  var body = document.getElementById("txBody");
  var info = document.getElementById("pageInfo");
  var prevBtn = document.getElementById("prevPage");
  var nextBtn = document.getElementById("nextPage");
  var categorySelect = document.getElementById("filterCategory");
  var walletSelect = document.getElementById("filterWallet");
  var queryInput = document.getElementById("filterQuery");

  function filtered() {
    var q = state.query.trim().toLowerCase();
    return S.sortedTransactions().filter(function (t) {
      if (state.type !== "all" && t.type !== state.type) {
        return false;
      }
      if (state.category && t.categoryId !== Number(state.category)) {
        return false;
      }
      if (state.wallet && t.walletId !== Number(state.wallet)) {
        return false;
      }
      if (q) {
        var category = S.categoryById(t.categoryId);
        var haystack = (t.note + " " + (category ? category.name : "")).toLowerCase();
        return haystack.indexOf(q) !== -1;
      }
      return true;
    });
  }

  function rowHtml(t) {
    var category = S.categoryById(t.categoryId);
    var wallet = S.walletById(t.walletId);
    var sign = t.type === "income" ? "+" : "-";
    return "<tr>" +
      "<td>" + U.date(t.date) + "</td>" +
      '<td><span class="cat"><span class="cat__dot" style="background:' + category.color + '"></span>' +
      U.escape(category.name) + "</span></td>" +
      "<td>" + U.escape(wallet ? wallet.name : "-") + "</td>" +
      "<td>" + U.escape(t.note || "-") + "</td>" +
      '<td class="num amount--' + t.type + '">' + sign + U.rupiah(t.amount) + "</td>" +
      (t.transferId
        ? '<td class="col-action"><a class="link" href="transfer.html">Pindah dana</a></td></tr>'
        : '<td class="col-action"><div class="table__actions">' +
      '<a class="icon-btn icon-btn--sm" href="form.html?id=' + t.id + '" aria-label="Edit transaksi ' + U.escape(t.note) + '">' +
      '<svg class="icon"><use href="#i-edit"/></svg></a>' +
      '<button class="icon-btn icon-btn--sm icon-btn--danger" type="button" data-delete="' + t.id +
      '" aria-label="Hapus transaksi ' + U.escape(t.note) + '"><svg class="icon"><use href="#i-trash"/></svg></button>' +
      "</div></td></tr>");
  }

  function render() {
    var list = filtered();
    var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    var start = (state.page - 1) * PAGE_SIZE;
    var slice = list.slice(start, start + PAGE_SIZE);

    body.innerHTML = slice.map(rowHtml).join("") ||
      '<tr><td class="table__empty" colspan="6">Tidak ada transaksi yang cocok. Ubah filter atau tambah transaksi baru.</td></tr>';

    info.textContent = list.length
      ? "Menampilkan " + (start + 1) + "-" + (start + slice.length) + " dari " + list.length + " transaksi"
      : "0 transaksi";
    prevBtn.disabled = state.page <= 1;
    nextBtn.disabled = state.page >= pages;
  }

  function fillWallets() {
    S.wallets().forEach(function (w) {
      var option = document.createElement("option");
      option.value = w.id;
      option.textContent = w.name;
      walletSelect.appendChild(option);
    });
  }

  function fillCategories() {
    S.categories().forEach(function (c) {
      var option = document.createElement("option");
      option.value = c.id;
      option.textContent = c.name;
      categorySelect.appendChild(option);
    });
  }

  /* ---------- Event ---------- */
  document.querySelectorAll("[data-type]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.type = btn.dataset.type;
      state.page = 1;
      document.querySelectorAll("[data-type]").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      render();
    });
  });

  categorySelect.addEventListener("change", function () {
    state.category = categorySelect.value;
    state.page = 1;
    render();
  });

  walletSelect.addEventListener("change", function () {
    state.wallet = walletSelect.value;
    state.page = 1;
    render();
  });

  queryInput.addEventListener("input", function () {
    state.query = queryInput.value;
    state.page = 1;
    render();
  });

  prevBtn.addEventListener("click", function () { state.page -= 1; render(); });
  nextBtn.addEventListener("click", function () { state.page += 1; render(); });

  body.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-delete]");
    if (!btn) {
      return;
    }
    var tx = S.transactionById(btn.dataset.delete);
    if (!tx) {
      return;
    }
    U.confirm({
      title: "Hapus transaksi ini?",
      message: "Transaksi \"" + tx.note + "\" sebesar " + U.rupiah(tx.amount) + " akan dihapus permanen.",
      okText: "Hapus"
    }).then(function (ok) {
      if (!ok) {
        return null;
      }
      return S.deleteTransaction(tx.id).then(function () {
        render();
        U.toast("Transaksi dihapus.");
      }, function (error) {
        U.toast(error.message, "error");
      });
    });
  });

  /* ---------- Init ---------- */
  fillCategories();
  fillWallets();

  var params = new URLSearchParams(window.location.search);
  if (params.get("q")) {
    state.query = params.get("q");
    queryInput.value = state.query;
  }
  if (params.get("saved")) {
    U.toast(params.get("saved") === "updated" ? "Perubahan disimpan." : "Transaksi ditambahkan.");
  }
  if (params.get("saved") || params.get("q") === "") {
    window.history.replaceState(null, "", window.location.pathname);
  }

  render();
});
