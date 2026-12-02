/* FinTrack - Data Master Dompet: tambah, edit, hapus, saldo per dompet dan total */
FT.store.ready.then(function () {
  "use strict";

  var S = FT.store;
  var U = FT.ui;

  var body = document.getElementById("walletBody");
  var foot = document.getElementById("walletFoot");
  var dialog = document.getElementById("walletDialog");
  var form = document.getElementById("walletForm");
  var nameInput = document.getElementById("walletName");
  var openingInput = document.getElementById("walletOpening");
  var nameError = document.getElementById("walletNameError");
  var openingError = document.getElementById("walletOpeningError");
  var titleEl = document.getElementById("walletDialogTitle");
  var editingId = null;

  function formatNumber(value) {
    return new Intl.NumberFormat("id-ID").format(value);
  }

  function parseDigits(text) {
    var digits = String(text).replace(/\D/g, "");
    return digits ? Number(digits) : 0;
  }

  function render() {
    var rows = S.walletBalances();
    var total = 0;
    document.getElementById("walletCount").textContent = rows.length + " dompet";

    body.innerHTML = rows.map(function (row, index) {
      var w = row.wallet;
      var used = S.countActivityByWallet(w.id);
      total += row.balance;

      var blockReason = "";
      if (used > 0) {
        blockReason = "Dompet masih punya transaksi atau pindah dana";
      } else if (rows.length <= 1) {
        blockReason = "Minimal harus ada satu dompet";
      }

      return "<tr>" +
        "<td>" + (index + 1) + "</td>" +
        "<td>" + U.escape(w.name) + "</td>" +
        '<td class="num">' + U.rupiah(w.openingBalance) + "</td>" +
        '<td class="num ' + (row.balance < 0 ? "amount--expense" : "amount--income") + '">' + U.rupiah(row.balance) + "</td>" +
        '<td class="num">' + used + "</td>" +
        '<td class="col-action"><div class="table__actions">' +
        '<button class="icon-btn icon-btn--sm" type="button" data-edit="' + w.id +
        '" aria-label="Edit dompet ' + U.escape(w.name) + '"><svg class="icon"><use href="#i-edit"/></svg></button>' +
        '<button class="icon-btn icon-btn--sm icon-btn--danger" type="button" data-delete="' + w.id + '"' +
        (blockReason ? ' disabled title="' + blockReason + '"' : "") +
        ' aria-label="Hapus dompet ' + U.escape(w.name) + '"><svg class="icon"><use href="#i-trash"/></svg></button>' +
        "</div></td></tr>";
    }).join("");

    foot.innerHTML = '<tr><th scope="row" colspan="3">Total saldo semua dompet</th>' +
      '<td class="num ' + (total < 0 ? "amount--expense" : "amount--income") + '"><strong>' + U.rupiah(total) + "</strong></td>" +
      '<td colspan="2"></td></tr>';
  }

  /* ---------- Validasi ---------- */
  function setError(input, errorEl, message) {
    errorEl.textContent = message || "";
    if (message) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
    return !message;
  }

  function validateName() {
    var value = nameInput.value.trim();
    var message = "";
    if (!value) {
      message = "Nama dompet wajib diisi.";
    } else if (value.length < 3) {
      message = "Nama dompet minimal 3 karakter.";
    } else if (value.length > 30) {
      message = "Nama dompet maksimal 30 karakter.";
    } else if (S.wallets().some(function (w) {
      return w.id !== editingId && w.name.toLowerCase() === value.toLowerCase();
    })) {
      message = "Nama dompet sudah dipakai.";
    }
    return setError(nameInput, nameError, message);
  }

  function validateOpening() {
    var raw = openingInput.value.trim();
    var message = "";
    if (!raw) {
      message = "Saldo awal wajib diisi. Isi 0 bila dompet kosong.";
    } else if (parseDigits(raw) > 10000000000) {
      message = "Saldo awal maksimal Rp 10.000.000.000.";
    }
    return setError(openingInput, openingError, message);
  }

  /* ---------- Modal form ---------- */
  function openForm(wallet) {
    editingId = wallet ? wallet.id : null;
    titleEl.textContent = wallet ? "Edit dompet" : "Tambah dompet";
    nameInput.value = wallet ? wallet.name : "";
    openingInput.value = wallet ? formatNumber(wallet.openingBalance) : "0";
    setError(nameInput, nameError, "");
    setError(openingInput, openingError, "");
    dialog.showModal();
    nameInput.focus();
  }

  nameInput.addEventListener("blur", validateName);
  nameInput.addEventListener("input", function () {
    if (nameInput.getAttribute("aria-invalid")) {
      validateName();
    }
  });
  openingInput.addEventListener("input", function () {
    var digits = openingInput.value.replace(/\D/g, "");
    openingInput.value = digits ? formatNumber(Number(digits)) : "";
    if (openingInput.getAttribute("aria-invalid")) {
      validateOpening();
    }
  });
  openingInput.addEventListener("blur", validateOpening);

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var nameOk = validateName();
    var openingOk = validateOpening();
    if (!nameOk) {
      nameInput.focus();
      return;
    }
    if (!openingOk) {
      openingInput.focus();
      return;
    }

    var wasEditing = Boolean(editingId);
    var saveBtn = form.querySelector('button[type="submit"]');
    saveBtn.disabled = true;

    S.saveWallet({
      id: editingId,
      name: nameInput.value.trim(),
      openingBalance: parseDigits(openingInput.value)
    }).then(function () {
      dialog.close();
      render();
      U.toast(wasEditing ? "Dompet diperbarui." : "Dompet ditambahkan.");
    }, function (error) {
      setError(nameInput, nameError, error.message);
    }).then(function () {
      saveBtn.disabled = false;
    });
  });

  document.getElementById("cancelWallet").addEventListener("click", function () {
    dialog.close();
  });
  document.getElementById("addWalletBtn").addEventListener("click", function () {
    openForm(null);
  });

  /* ---------- Aksi tabel ---------- */
  body.addEventListener("click", function (event) {
    var editBtn = event.target.closest("[data-edit]");
    var deleteBtn = event.target.closest("[data-delete]");

    if (editBtn) {
      openForm(S.walletById(editBtn.dataset.edit));
    }

    if (deleteBtn && !deleteBtn.disabled) {
      var wallet = S.walletById(deleteBtn.dataset.delete);
      U.confirm({
        title: "Hapus dompet ini?",
        message: "Dompet " + wallet.name + " (saldo " + U.rupiah(S.walletBalance(wallet.id)) +
          ") akan dihapus. Dompet ini belum punya transaksi atau pindah dana.",
        okText: "Hapus"
      }).then(function (ok) {
        if (!ok) {
          return null;
        }
        return S.deleteWallet(wallet.id).then(function () {
          render();
          U.toast("Dompet dihapus.");
        }, function (error) {
          U.toast(error.message, "error");
        });
      });
    }
  });

  render();
});
