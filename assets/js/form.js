/* FinTrack - Halaman Form Transaksi: tambah/edit dengan validasi JavaScript */
FT.store.ready.then(function () {
  "use strict";

  var S = FT.store;
  var U = FT.ui;

  var form = document.getElementById("txForm");
  var fields = {
    amount: document.getElementById("txAmount"),
    category: document.getElementById("txCategory"),
    wallet: document.getElementById("txWallet"),
    date: document.getElementById("txDate"),
    note: document.getElementById("txNote")
  };
  var errors = {
    amount: document.getElementById("errAmount"),
    category: document.getElementById("errCategory"),
    wallet: document.getElementById("errWallet"),
    date: document.getElementById("errDate"),
    note: document.getElementById("errNote")
  };
  var editId = new URLSearchParams(window.location.search).get("id");
  var editing = editId ? S.transactionById(editId) : null;
  var blockedTransferFee = Boolean(editing && editing.transferId);
  if (blockedTransferFee) {
    U.toast("Transaksi ini adalah biaya pindah dana dan tidak bisa diedit di sini.", "error");
    editing = null;
  }

  function currentType() {
    return form.elements.txType.value;
  }

  /* Ambil angka dari input (hanya digit) */
  function parseAmount(text) {
    var digits = String(text).replace(/\D/g, "");
    return digits ? Number(digits) : 0;
  }

  function fillCategories(selectedId) {
    var type = currentType();
    fields.category.innerHTML = '<option value="">Pilih kategori</option>' +
      S.categories().filter(function (c) { return c.type === type; }).map(function (c) {
        return '<option value="' + c.id + '">' + U.escape(c.name) + "</option>";
      }).join("");
    if (selectedId) {
      fields.category.value = String(selectedId);
    }
  }

  function fillWallets() {
    fields.wallet.innerHTML = '<option value="">Pilih dompet</option>' +
      S.wallets().map(function (w) {
        return '<option value="' + w.id + '">' + U.escape(w.name) + "</option>";
      }).join("");
  }

  /* ---------- Validasi ---------- */
  function setError(name, message) {
    errors[name].textContent = message || "";
    if (message) {
      fields[name].setAttribute("aria-invalid", "true");
    } else {
      fields[name].removeAttribute("aria-invalid");
    }
  }

  var rules = {
    amount: function () {
      var raw = fields.amount.value.trim();
      if (!raw) {
        return "Jumlah wajib diisi.";
      }
      if (/[^\d.\s]/.test(raw)) {
        return "Jumlah hanya boleh berisi angka.";
      }
      var value = parseAmount(raw);
      if (value <= 0) {
        return "Jumlah harus lebih dari 0.";
      }
      if (value > 1000000000) {
        return "Jumlah maksimal Rp 1.000.000.000.";
      }
      return "";
    },
    category: function () {
      return fields.category.value ? "" : "Pilih kategori transaksi.";
    },
    wallet: function () {
      return fields.wallet.value ? "" : "Pilih dompet yang dipakai.";
    },
    date: function () {
      if (!fields.date.value) {
        return "Tanggal wajib diisi.";
      }
      if (fields.date.value > U.today()) {
        return "Tanggal tidak boleh di masa depan.";
      }
      return "";
    },
    note: function () {
      return fields.note.value.length > 120 ? "Catatan maksimal 120 karakter." : "";
    }
  };

  function validateField(name) {
    var message = rules[name]();
    setError(name, message);
    return !message;
  }

  function validateAll() {
    var firstInvalid = null;
    Object.keys(rules).forEach(function (name) {
      if (!validateField(name) && !firstInvalid) {
        firstInvalid = fields[name];
      }
    });
    return firstInvalid;
  }

  /* ---------- Event ---------- */
  Object.keys(fields).forEach(function (name) {
    fields[name].addEventListener("blur", function () { validateField(name); });
    fields[name].addEventListener("input", function () {
      if (fields[name].getAttribute("aria-invalid")) {
        validateField(name);
      }
    });
  });

  fields.date.addEventListener("change", function () { validateField("date"); });

  form.querySelectorAll('input[name="txType"]').forEach(function (radio) {
    radio.addEventListener("change", function () {
      fillCategories();
      setError("category", "");
    });
  });

  /* Tampilkan angka dengan pemisah ribuan saat mengetik */
  fields.amount.addEventListener("input", function () {
    var digits = fields.amount.value.replace(/\D/g, "");
    fields.amount.value = digits ? new Intl.NumberFormat("id-ID").format(Number(digits)) : "";
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var firstInvalid = validateAll();
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    var tx = {
      id: editing ? editing.id : 0,
      date: fields.date.value,
      type: currentType(),
      categoryId: Number(fields.category.value),
      walletId: Number(fields.wallet.value),
      amount: parseAmount(fields.amount.value),
      note: fields.note.value.trim()
    };
    var submitBtn = document.getElementById("submitBtn");
    submitBtn.disabled = true;
    S.saveTransaction(tx).then(function () {
      window.location.href = "transaksi.html?saved=" + (editing ? "updated" : "created");
    }, function (error) {
      submitBtn.disabled = false;
      U.toast(error.message, "error");
    });
  });

  /* ---------- Init ---------- */
  fillWallets();
  fields.date.max = U.today();

  if (editing) {
    document.title = "Edit transaksi | FinTrack";
    document.getElementById("formTitle").textContent = "Edit transaksi";
    document.getElementById("formDesc").textContent = "Ubah data transaksi, lalu simpan perubahan.";
    document.getElementById("crumbCurrent").textContent = "Edit transaksi";
    document.getElementById("submitBtn").textContent = "Simpan perubahan";
    form.elements.txType.value = editing.type;
    fillCategories(editing.categoryId);
    fields.wallet.value = String(editing.walletId);
    fields.amount.value = new Intl.NumberFormat("id-ID").format(editing.amount);
    fields.date.value = editing.date;
    fields.note.value = editing.note;
  } else {
    if (editId && !blockedTransferFee) {
      U.toast("Transaksi tidak ditemukan. Form dibuka sebagai transaksi baru.", "error");
    }
    fillCategories();
    fields.date.value = U.today();
  }
});
