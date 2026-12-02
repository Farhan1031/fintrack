/* FinTrack - Pindah dana antar dompet (dengan pilihan biaya admin) */
FT.store.ready.then(function () {
  "use strict";

  var S = FT.store;
  var U = FT.ui;

  var form = document.getElementById("trForm");
  var fields = {
    from: document.getElementById("trFrom"),
    to: document.getElementById("trTo"),
    amount: document.getElementById("trAmount"),
    fee: document.getElementById("trFee"),
    date: document.getElementById("trDate"),
    note: document.getElementById("trNote")
  };
  var errors = {
    from: document.getElementById("errFrom"),
    to: document.getElementById("errTo"),
    amount: document.getElementById("errAmount"),
    fee: document.getElementById("errFee"),
    date: document.getElementById("errDate"),
    note: document.getElementById("errNote")
  };
  var feeField = document.getElementById("feeField");
  var preview = document.getElementById("trPreview");
  var historyBody = document.getElementById("trBody");

  function parseDigits(text) {
    var digits = String(text).replace(/\D/g, "");
    return digits ? Number(digits) : 0;
  }

  function formatNumber(value) {
    return new Intl.NumberFormat("id-ID").format(value);
  }

  function feeMode() {
    return form.elements.trFeeMode.value;
  }

  function currentFee() {
    return feeMode() === "fee" ? parseDigits(fields.fee.value) : 0;
  }

  /* ---------- Pilihan dompet (dengan saldo) ---------- */
  function fillWallets() {
    var keepFrom = fields.from.value;
    var keepTo = fields.to.value;
    [fields.from, fields.to].forEach(function (select) {
      select.innerHTML = '<option value="">Pilih dompet</option>' + S.walletBalances().map(function (row) {
        return '<option value="' + row.wallet.id + '">' + U.escape(row.wallet.name) +
          " (saldo " + U.rupiah(row.balance) + ")</option>";
      }).join("");
    });
    fields.from.value = keepFrom;
    fields.to.value = keepTo;
  }

  /* ---------- Ringkasan sebelum disimpan ---------- */
  function updatePreview() {
    var from = S.walletById(fields.from.value);
    var to = S.walletById(fields.to.value);
    var amount = parseDigits(fields.amount.value);
    var fee = currentFee();

    if (!from || !to || from.id === to.id || amount <= 0) {
      preview.textContent = "Pilih dompet asal, dompet tujuan, dan jumlah untuk melihat ringkasannya.";
      return;
    }
    var fromBefore = S.walletBalance(from.id);
    var toBefore = S.walletBalance(to.id);
    preview.textContent = from.name + " berkurang " + U.rupiah(amount + fee) +
      (fee > 0 ? " (termasuk biaya admin " + U.rupiah(fee) + ")" : "") + ": " +
      U.rupiah(fromBefore) + " menjadi " + U.rupiah(fromBefore - amount - fee) + ". " +
      to.name + " bertambah " + U.rupiah(amount) + ": " +
      U.rupiah(toBefore) + " menjadi " + U.rupiah(toBefore + amount) + ".";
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
    from: function () {
      return fields.from.value ? "" : "Pilih dompet asal.";
    },
    to: function () {
      if (!fields.to.value) {
        return "Pilih dompet tujuan.";
      }
      if (fields.to.value === fields.from.value) {
        return "Dompet tujuan harus berbeda dari dompet asal.";
      }
      return "";
    },
    amount: function () {
      var raw = fields.amount.value.trim();
      var amount = parseDigits(raw);
      if (!raw) {
        return "Jumlah wajib diisi.";
      }
      if (amount <= 0) {
        return "Jumlah harus lebih dari 0.";
      }
      if (amount > 1000000000) {
        return "Jumlah maksimal Rp 1.000.000.000.";
      }
      var from = S.walletById(fields.from.value);
      if (from) {
        var balance = S.walletBalance(from.id);
        if (amount + currentFee() > balance) {
          return "Saldo " + from.name + " tidak cukup (saldo " + U.rupiah(balance) + ").";
        }
      }
      return "";
    },
    fee: function () {
      if (feeMode() !== "fee") {
        return "";
      }
      var fee = parseDigits(fields.fee.value);
      if (!fields.fee.value.trim() || fee <= 0) {
        return "Isi biaya admin lebih dari 0, atau pilih Tanpa biaya.";
      }
      if (fee > 100000000) {
        return "Biaya admin maksimal Rp 100.000.000.";
      }
      return "";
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
      return fields.note.value.length > 100 ? "Catatan maksimal 100 karakter." : "";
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

  /* ---------- Event form ---------- */
  Object.keys(fields).forEach(function (name) {
    fields[name].addEventListener("blur", function () { validateField(name); });
    fields[name].addEventListener("change", function () {
      if (fields[name].getAttribute("aria-invalid")) {
        validateField(name);
      }
      if (name === "from" || name === "to") {
        /* jumlah bergantung pada saldo dompet asal, jadi ikut diperiksa ulang */
        if (fields.amount.getAttribute("aria-invalid")) {
          validateField("amount");
        }
        if (fields.to.getAttribute("aria-invalid")) {
          validateField("to");
        }
      }
      updatePreview();
    });
  });

  ["amount", "fee"].forEach(function (name) {
    fields[name].addEventListener("input", function () {
      var digits = fields[name].value.replace(/\D/g, "");
      fields[name].value = digits ? formatNumber(Number(digits)) : "";
      if (fields[name].getAttribute("aria-invalid")) {
        validateField(name);
      }
      if (name === "fee" && fields.amount.getAttribute("aria-invalid")) {
        validateField("amount");
      }
      updatePreview();
    });
  });

  fields.note.addEventListener("input", function () {
    if (fields.note.getAttribute("aria-invalid")) {
      validateField("note");
    }
  });

  form.querySelectorAll('input[name="trFeeMode"]').forEach(function (radio) {
    radio.addEventListener("change", function () {
      var withFee = feeMode() === "fee";
      feeField.classList.toggle("is-hidden", !withFee);
      if (!withFee) {
        fields.fee.value = "";
        setError("fee", "");
      } else {
        fields.fee.focus();
      }
      if (fields.amount.getAttribute("aria-invalid")) {
        validateField("amount");
      }
      updatePreview();
    });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var firstInvalid = validateAll();
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    var submitBtn = document.getElementById("trSubmit");
    submitBtn.disabled = true;

    S.saveTransfer({
      fromWalletId: Number(fields.from.value),
      toWalletId: Number(fields.to.value),
      amount: parseDigits(fields.amount.value),
      fee: currentFee(),
      date: fields.date.value,
      note: fields.note.value.trim()
    }).then(function () {
      U.toast("Dana berhasil dipindahkan.");
      resetForm();
      renderHistory();
    }, function (error) {
      U.toast(error.message, "error");
    }).then(function () {
      submitBtn.disabled = false;
    });
  });

  function resetForm() {
    form.reset();
    feeField.classList.add("is-hidden");
    Object.keys(fields).forEach(function (name) { setError(name, ""); });
    fields.date.value = U.today();
    fillWallets();
    updatePreview();
  }

  /* ---------- Riwayat ---------- */
  function renderHistory() {
    fillWallets();
    var list = S.transfers();
    document.getElementById("trCount").textContent = list.length + " pindah dana";

    historyBody.innerHTML = list.map(function (t) {
      var from = S.walletById(t.fromWalletId);
      var to = S.walletById(t.toWalletId);
      return "<tr>" +
        "<td>" + U.date(t.date) + "</td>" +
        "<td>" + U.escape(from ? from.name : "-") + "</td>" +
        "<td>" + U.escape(to ? to.name : "-") + "</td>" +
        '<td class="num">' + U.rupiah(t.amount) + "</td>" +
        '<td class="num">' + (t.fee > 0 ? U.rupiah(t.fee) : "-") + "</td>" +
        "<td>" + U.escape(t.note || "-") + "</td>" +
        '<td class="col-action"><div class="table__actions">' +
        '<button class="icon-btn icon-btn--sm icon-btn--danger" type="button" data-delete="' + t.id +
        '" aria-label="Hapus pindah dana ' + U.escape(t.note || U.date(t.date)) + '">' +
        '<svg class="icon"><use href="#i-trash"/></svg></button></div></td></tr>';
    }).join("") || '<tr><td class="table__empty" colspan="7">Belum ada pindah dana.</td></tr>';
  }

  historyBody.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-delete]");
    if (!btn) {
      return;
    }
    var transfer = S.transferById(btn.dataset.delete);
    if (!transfer) {
      return;
    }
    var from = S.walletById(transfer.fromWalletId);
    var to = S.walletById(transfer.toWalletId);
    U.confirm({
      title: "Hapus pindah dana ini?",
      message: U.rupiah(transfer.amount) + " dari " + (from ? from.name : "-") + " ke " + (to ? to.name : "-") +
        " akan dihapus" + (transfer.fee > 0 ? " beserta biaya admin " + U.rupiah(transfer.fee) : "") +
        ". Saldo kedua dompet kembali seperti sebelum dipindahkan.",
      okText: "Hapus"
    }).then(function (ok) {
      if (!ok) {
        return null;
      }
      return S.deleteTransfer(transfer.id).then(function () {
        renderHistory();
        updatePreview();
        U.toast("Pindah dana dihapus.");
      }, function (error) {
        U.toast(error.message, "error");
      });
    });
  });

  /* ---------- Init ---------- */
  fields.date.max = U.today();
  fields.date.value = U.today();
  renderHistory();
  updatePreview();
});
