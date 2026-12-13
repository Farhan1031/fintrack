/* FinTrack - Helper UI bersama: format angka/tanggal, toast, dialog konfirmasi */
(function (global) {
  "use strict";

  var MONTHS_FULL = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
    "Agustus", "September", "Oktober", "November", "Desember"];
  var MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

  var rupiahFormat = new Intl.NumberFormat("id-ID");

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  var ui = {
    rupiah: function (value) {
      return (value < 0 ? "-Rp " : "Rp ") + rupiahFormat.format(Math.abs(value));
    },

    /* "2026-10-12" -> "12 Okt 2026" */
    date: function (iso) {
      var p = iso.split("-");
      return Number(p[2]) + " " + MONTHS_SHORT[Number(p[1]) - 1] + " " + p[0];
    },

    /* "2026-10" -> "Oktober 2026" */
    monthLabel: function (ym) {
      var p = ym.split("-");
      return MONTHS_FULL[Number(p[1]) - 1] + " " + p[0];
    },

    monthShort: function (ym) {
      return MONTHS_SHORT[Number(ym.split("-")[1]) - 1];
    },

    /* Geser bulan: shiftMonth("2026-01", -1) -> "2025-12" */
    shiftMonth: function (ym, delta) {
      var p = ym.split("-");
      var d = new Date(Number(p[0]), Number(p[1]) - 1 + delta, 1);
      return d.getFullYear() + "-" + pad(d.getMonth() + 1);
    },

    today: function () {
      var d = new Date();
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    },

    percent: function (value) {
      return value.toFixed(1).replace(".", ",") + "%";
    },

    escape: function (text) {
      return String(text).replace(/[&<>"']/g, function (ch) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
      });
    },

    toast: function (message, type) {
      var region = document.getElementById("toastRegion");
      if (!region) {
        return;
      }
      var el = document.createElement("div");
      el.className = "toast" + (type === "error" ? " toast--error" : "");
      el.textContent = message;
      region.appendChild(el);
      setTimeout(function () {
        el.remove();
      }, 3500);
    },

    /* Dialog konfirmasi. Mengembalikan Promise<boolean>. */
    confirm: function (options) {
      var dialog = document.getElementById("confirmDialog");
      document.getElementById("confirmTitle").textContent = options.title;
      document.getElementById("confirmMessage").textContent = options.message;
      document.getElementById("confirmOk").textContent = options.okText || "Hapus";
      dialog.returnValue = "";

      return new Promise(function (resolve) {
        function onClose() {
          dialog.removeEventListener("close", onClose);
          resolve(dialog.returnValue === "ok");
        }
        dialog.addEventListener("close", onClose);
        dialog.showModal();
        /* Fokus ke tombol Hapus supaya cukup menekan Enter untuk mengonfirmasi (Esc = batal) */
        document.getElementById("confirmOk").focus();
      });
    }
  };

  /* Dialog konfirmasi: petunjuk tombol, dan abaikan Enter yang ditahan (key repeat)
     agar satu tekanan panjang tidak langsung menghapus tanpa sengaja. */
  (function setupConfirmDialog() {
    var dialog = document.getElementById("confirmDialog");
    if (!dialog) {
      return;
    }
    var hint = document.createElement("p");
    hint.className = "modal__hint";
    hint.textContent = "Tekan Enter untuk menghapus, Esc untuk membatalkan.";
    dialog.querySelector("form").appendChild(hint);

    dialog.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && event.repeat) {
        event.preventDefault();
      }
    });
  })();

  /* Tampilkan sumber data di footer (berguna saat demo) */
  function showDataMode() {
    var el = document.getElementById("dataMode");
    var store = global.FT.store;
    if (!el || !store) {
      return;
    }
    if (store.mode() === "api") {
      el.textContent = "Sumber data: database MySQL";
    } else if (store.dbError()) {
      el.textContent = "Database tidak terhubung, memakai data demo lokal.";
    } else {
      el.textContent = "Sumber data: demo lokal (localStorage)";
    }
  }

  /* Nama dan inisial akun yang login di sidebar dan header */
  function showUser() {
    var user = global.FT.store && global.FT.store.user();
    if (!user) {
      return; /* mode demo lokal: biarkan nama contoh di HTML */
    }
    var initials = user.name.split(" ").filter(Boolean).slice(0, 2).map(function (word) {
      return word.charAt(0).toUpperCase();
    }).join("");
    document.querySelectorAll(".sidebar__user-name").forEach(function (el) {
      el.textContent = user.name;
    });
    document.querySelectorAll(".sidebar__user-role").forEach(function (el) {
      el.textContent = user.email;
    });
    document.querySelectorAll(".sidebar__user .avatar, .header__avatar").forEach(function (el) {
      el.textContent = initials;
      if (el.getAttribute("role") === "img") {
        el.setAttribute("aria-label", user.name);
      }
    });
  }

  /* ---------- Pesan sekali tampil setelah pindah halaman ---------- */
  var FLASH_KEY = "fintrack.flash";

  ui.flash = function (message, type) {
    try {
      global.sessionStorage.setItem(FLASH_KEY, JSON.stringify({ message: message, type: type || "" }));
    } catch (error) {
      /* abaikan: pesan tidak penting */
    }
  };

  function showFlash() {
    var raw = null;
    try {
      raw = global.sessionStorage.getItem(FLASH_KEY);
      global.sessionStorage.removeItem(FLASH_KEY);
    } catch (error) {
      return;
    }
    if (raw) {
      try {
        var flash = JSON.parse(raw);
        ui.toast(flash.message, flash.type);
      } catch (error) {
        /* abaikan pesan rusak */
      }
    }
  }

  /* ---------- Pengamat: pemilih keuangan dan banner "Hanya lihat" ---------- */

  /* Tombol "Kembali ke menu Pengamat" di banner: kembali ke keuangan sendiri, di halaman Pengamat.
     (Memilih "Keuangan saya" di pemilih header tetap di halaman yang sedang dibuka.) */
  function leaveViewing() {
    var viewing = global.FT.store.viewing();
    if (viewing) {
      ui.flash("Selesai melihat keuangan " + viewing.name + ". Sekarang menampilkan keuangan Anda.");
    }
    global.FT.store.setView(null, "pengamat.html");
  }

  function showContext() {
    var store = global.FT.store;
    if (!store || store.mode() !== "api") {
      return;
    }
    var viewing = store.viewing();
    var observing = store.observing();

    if (store.accessLost()) {
      ui.toast(store.accessLost() + " Kembali ke keuangan Anda.", "error");
    }

    /* Halaman form transaksi tidak ada gunanya di mode hanya lihat */
    if (viewing && /\/form\.html$/.test(global.location.pathname)) {
      global.location.replace("transaksi.html");
      return;
    }

    var actions = document.querySelector(".header__actions");
    if (actions && observing.length) {
      var wrap = document.createElement("label");
      wrap.className = "context-switch";
      var options = '<option value="">Keuangan saya</option><optgroup label="Yang saya amati">' +
        observing.map(function (p) {
          return '<option value="' + p.id + '"' + (viewing && viewing.id === p.id ? " selected" : "") + ">" +
            ui.escape(p.name) + "</option>";
        }).join("") + "</optgroup>";
      wrap.innerHTML = '<span class="sr-only">Keuangan yang ditampilkan</span>' +
        '<select class="select context-switch__select" id="contextSelect">' + options + "</select>";
      actions.insertBefore(wrap, actions.firstChild);
      wrap.querySelector("select").addEventListener("change", function (event) {
        store.setView(event.target.value || null); /* tetap di halaman ini */
      });
    }

    var content = document.getElementById("konten");
    if (viewing && content) {
      var banner = document.createElement("div");
      banner.className = "readonly-banner";
      banner.setAttribute("role", "status");
      banner.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-eye"/></svg>' +
        '<p><strong>Hanya lihat</strong> &ndash; Anda sedang melihat keuangan ' + ui.escape(viewing.name) +
        '. Data ini tidak dapat diubah.</p>' +
        '<button class="btn btn--ghost btn--sm" type="button">Kembali ke menu Pengamat</button>';
      banner.querySelector("button").addEventListener("click", leaveViewing);
      content.insertBefore(banner, content.firstChild);
    }
  }

  /* ---------- Ganti kata sandi (tautan di bawah nama akun di sidebar) ---------- */
  function setupPasswordChange() {
    var userBox = document.querySelector(".sidebar__user");
    if (!userBox || global.location.protocol === "file:") {
      return;
    }
    var openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "sidebar__password link";
    openBtn.textContent = "Ganti kata sandi";
    userBox.insertAdjacentElement("afterend", openBtn);

    var dialog = document.createElement("dialog");
    dialog.className = "modal";
    dialog.id = "passwordChangeDialog";
    dialog.setAttribute("aria-labelledby", "pwTitle");
    dialog.innerHTML =
      '<form class="modal__body" id="pwForm" novalidate>' +
      '<h2 class="modal__title" id="pwTitle">Ganti kata sandi</h2>' +
      '<p class="form-alert" id="pwAlert" role="alert" hidden></p>' +
      field("pwCurrent", "Kata sandi saat ini", "current-password", "") +
      field("pwNew", "Kata sandi baru", "new-password", "Minimal 8 karakter, berisi huruf dan angka.") +
      field("pwConfirm", "Ulangi kata sandi baru", "new-password", "") +
      '<p class="field__hint">Setelah diganti, akun ini dikeluarkan dari perangkat lain.</p>' +
      '<div class="modal__actions">' +
      '<button class="btn btn--ghost" type="button" id="pwCancel">Batal</button>' +
      '<button class="btn btn--primary" type="submit" id="pwSubmit">Simpan</button>' +
      "</div></form>";
    document.body.appendChild(dialog);

    function field(id, label, autocomplete, hint) {
      return '<div class="field">' +
        '<label class="field__label" for="' + id + '">' + label + "</label>" +
        '<input class="input" id="' + id + '" type="password" maxlength="128" autocomplete="' + autocomplete + '"' +
        ' aria-describedby="' + id + 'Error' + (hint ? " " + id + "Hint" : "") + '">' +
        (hint ? '<p class="field__hint" id="' + id + 'Hint">' + hint + "</p>" : "") +
        '<p class="field__error" id="' + id + 'Error" role="alert"></p></div>';
    }

    var form = dialog.querySelector("form");
    var inputs = {
      current: document.getElementById("pwCurrent"),
      next: document.getElementById("pwNew"),
      confirm: document.getElementById("pwConfirm")
    };
    var alertBox = document.getElementById("pwAlert");
    var submitBtn = document.getElementById("pwSubmit");

    function setError(input, message) {
      document.getElementById(input.id + "Error").textContent = message;
      if (message) {
        input.setAttribute("aria-invalid", "true");
      } else {
        input.removeAttribute("aria-invalid");
      }
      return !message;
    }

    function validate() {
      var current = inputs.current.value;
      var next = inputs.next.value;
      var ok = setError(inputs.current, current ? "" : "Kata sandi saat ini wajib diisi.");
      var nextMessage = "";
      if (!next) {
        nextMessage = "Kata sandi baru wajib diisi.";
      } else if (next.length < 8) {
        nextMessage = "Kata sandi minimal 8 karakter.";
      } else if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) {
        nextMessage = "Kata sandi harus berisi huruf dan angka.";
      } else if (next === current) {
        nextMessage = "Kata sandi baru harus berbeda dari kata sandi saat ini.";
      }
      ok = setError(inputs.next, nextMessage) && ok;
      ok = setError(inputs.confirm, inputs.confirm.value === next ? "" : "Kata sandi tidak sama.") && ok;
      return ok;
    }

    openBtn.addEventListener("click", function () {
      form.reset();
      alertBox.hidden = true;
      Object.keys(inputs).forEach(function (key) { setError(inputs[key], ""); });
      dialog.showModal();
      inputs.current.focus();
    });

    document.getElementById("pwCancel").addEventListener("click", function () {
      dialog.close();
    });

    /* Kata sandi tidak dibiarkan tertinggal di form setelah dialog ditutup */
    dialog.addEventListener("close", function () {
      form.reset();
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      alertBox.hidden = true;
      if (!validate()) {
        form.querySelector('[aria-invalid="true"]').focus();
        return;
      }
      submitBtn.disabled = true;
      fetch("/api/auth/password", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: inputs.current.value, newPassword: inputs.next.value })
      }).then(function (res) {
        if (res.status === 401) {
          global.location.replace(global.location.pathname.indexOf("/pages/") !== -1 ? "../index.html" : "index.html");
          return;
        }
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) {
            throw new Error(data.error || "Gagal mengganti kata sandi.");
          }
          dialog.close();
          ui.toast("Kata sandi diganti. Perangkat lain sudah dikeluarkan.");
        });
      }).catch(function (error) {
        alertBox.textContent = error.message === "Failed to fetch"
          ? "Tidak dapat terhubung ke server." : error.message;
        alertBox.hidden = false;
      }).then(function () {
        submitBtn.disabled = false;
      });
    });
  }

  global.FT = global.FT || {};
  global.FT.ui = ui;
  showFlash();
  if (global.FT.store) {
    global.FT.store.ready.then(showDataMode);
    global.FT.store.ready.then(showUser);
    global.FT.store.ready.then(showContext);
    global.FT.store.ready.then(function () {
      if (global.FT.store.mode() === "api") {
        setupPasswordChange(); /* mode demo lokal tidak punya kata sandi sungguhan */
      }
    });
  } else {
    setupPasswordChange(); /* halaman Admin */
  }
})(window);
