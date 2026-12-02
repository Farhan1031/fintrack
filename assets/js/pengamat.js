/* FinTrack - Halaman Pengamat: kode undangan, daftar pengamat, dan keuangan yang diamati.
   Semua aksi di halaman ini berlaku untuk akun yang login (bukan keuangan yang sedang diamati). */
FT.store.ready.then(function () {
  "use strict";

  var S = FT.store;
  var U = FT.ui;
  var inviteBox = document.getElementById("inviteBox");
  var redeemForm = document.getElementById("redeemForm");
  var redeemInput = document.getElementById("redeemCode");
  var redeemError = document.getElementById("errRedeem");
  var redeemSubmit = document.getElementById("redeemSubmit");
  var observersBody = document.getElementById("observersBody");
  var observingBody = document.getElementById("observingBody");
  var CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;
  var sharing = { invitation: null, observers: [], observing: [] };

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  /* Waktu ISO UTC dari server -> waktu lokal, mis. "2 Des 2026, 14.30" */
  function localDate(iso) {
    var d = new Date(iso);
    return U.date(d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()));
  }

  function localDateTime(iso) {
    var d = new Date(iso);
    return localDate(iso) + ", " + pad(d.getHours()) + "." + pad(d.getMinutes());
  }

  function formatCode(code) {
    return code.slice(0, 4) + "-" + code.slice(4);
  }

  function normalizeCode(value) {
    return value.toUpperCase().replace(/[\s-]/g, "");
  }

  function showError(error) {
    U.toast(error.message || "Terjadi kesalahan. Coba lagi.", "error");
  }

  /* ---------- Tampilan ---------- */
  function renderInvite() {
    var invite = sharing.invitation;
    if (!invite) {
      inviteBox.innerHTML =
        '<button class="btn btn--primary" type="button" data-new>' +
        '<svg class="icon"><use href="#i-plus"/></svg><span>Buat kode undangan</span></button>';
      return;
    }
    inviteBox.innerHTML =
      '<p class="invite__code" id="inviteCode" aria-label="Kode undangan ' + invite.code.split("").join(" ") + '">' +
      formatCode(invite.code) + "</p>" +
      '<p class="invite__expiry">Berlaku sampai ' + localDateTime(invite.expiresAt) + " dan hanya bisa dipakai satu kali.</p>" +
      '<div class="invite__actions">' +
      '<button class="btn btn--primary" type="button" data-copy>Salin kode</button>' +
      '<button class="btn btn--ghost" type="button" data-new>Buat kode baru</button>' +
      '<button class="btn btn--ghost" type="button" data-cancel>Batalkan kode</button>' +
      "</div>";
  }

  function personRow(person, actions) {
    return "<tr><td>" + U.escape(person.name) + "</td><td>" + U.escape(person.email) + "</td>" +
      "<td>" + localDate(person.since) + "</td>" +
      '<td class="col-share"><div class="table__actions">' + actions + "</div></td></tr>";
  }

  function renderTables() {
    observersBody.innerHTML = sharing.observers.map(function (p) {
      return personRow(p,
        '<button class="btn btn--danger btn--sm" type="button" data-revoke="' + p.id + '">Hentikan akses</button>');
    }).join("") || '<tr><td class="table__empty" colspan="4">Belum ada yang mengamati keuangan Anda.</td></tr>';

    observingBody.innerHTML = sharing.observing.map(function (p) {
      return personRow(p,
        '<button class="btn btn--primary btn--sm" type="button" data-view="' + p.id + '">Lihat</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-stop="' + p.id + '">Berhenti mengamati</button>');
    }).join("") || '<tr><td class="table__empty" colspan="4">Anda belum mengamati keuangan siapa pun.</td></tr>';

    document.getElementById("observersCount").textContent = sharing.observers.length + " orang";
    document.getElementById("observingCount").textContent = sharing.observing.length + " orang";
  }

  function load() {
    return S.request("GET", "/api/sharing").then(function (data) {
      sharing = data;
      renderInvite();
      renderTables();
    });
  }

  function personById(list, id) {
    return list.filter(function (p) { return p.id === Number(id); })[0] || null;
  }

  /* ---------- Mode demo tanpa server ---------- */
  if (S.mode() !== "api") {
    inviteBox.innerHTML = '<p class="card__note">Fitur Pengamat membutuhkan server FinTrack (npm start) dan login.</p>';
    redeemInput.disabled = true;
    redeemSubmit.disabled = true;
    renderTables();
    return;
  }

  /* ---------- Kode undangan milik sendiri ---------- */
  inviteBox.addEventListener("click", function (event) {
    if (event.target.closest("[data-new]")) {
      var replacing = Boolean(sharing.invitation);
      S.request("POST", "/api/sharing/invitation").then(function (data) {
        sharing.invitation = data.invitation;
        renderInvite();
        U.toast(replacing ? "Kode baru dibuat. Kode lama tidak berlaku lagi." : "Kode undangan dibuat.");
      }).catch(showError);
    } else if (event.target.closest("[data-copy]")) {
      var text = formatCode(sharing.invitation.code);
      var copy = navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error("clipboard"));
      copy.then(function () {
        U.toast("Kode " + text + " disalin.");
      }).catch(function () {
        U.toast("Salin manual: pilih kode lalu tekan Ctrl+C.", "error");
      });
    } else if (event.target.closest("[data-cancel]")) {
      U.confirm({
        title: "Batalkan kode undangan?",
        message: "Kode " + formatCode(sharing.invitation.code) + " tidak bisa dipakai lagi.",
        okText: "Batalkan kode"
      }).then(function (ok) {
        if (!ok) {
          return;
        }
        return S.request("DELETE", "/api/sharing/invitation").then(function () {
          sharing.invitation = null;
          renderInvite();
          U.toast("Kode undangan dibatalkan.");
        });
      }).catch(showError);
    }
  });

  /* ---------- Hentikan akses seorang pengamat ---------- */
  observersBody.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-revoke]");
    if (!btn) {
      return;
    }
    var person = personById(sharing.observers, btn.dataset.revoke);
    if (!person) {
      return;
    }
    U.confirm({
      title: "Hentikan akses " + person.name + "?",
      message: person.name + " tidak akan bisa melihat keuangan Anda lagi. Untuk memberi akses lagi, buat kode undangan baru.",
      okText: "Hentikan akses"
    }).then(function (ok) {
      if (!ok) {
        return;
      }
      return S.request("DELETE", "/api/sharing/observers/" + person.id).then(function () {
        U.toast("Akses " + person.name + " dihentikan.");
        return load();
      });
    }).catch(showError);
  });

  /* ---------- Keuangan yang diamati: lihat atau berhenti ---------- */
  observingBody.addEventListener("click", function (event) {
    var viewBtn = event.target.closest("[data-view]");
    var stopBtn = event.target.closest("[data-stop]");
    if (viewBtn) {
      S.setView(viewBtn.dataset.view, "dashboard.html");
      return;
    }
    if (!stopBtn) {
      return;
    }
    var person = personById(sharing.observing, stopBtn.dataset.stop);
    if (!person) {
      return;
    }
    U.confirm({
      title: "Berhenti mengamati " + person.name + "?",
      message: "Anda tidak akan bisa melihat keuangan " + person.name + " lagi sampai ia memberi kode undangan baru.",
      okText: "Berhenti mengamati"
    }).then(function (ok) {
      if (!ok) {
        return;
      }
      return S.request("DELETE", "/api/sharing/observing/" + person.id).then(function () {
        U.flash("Anda berhenti mengamati keuangan " + person.name + ".");
        var viewing = S.viewing();
        /* muat ulang agar pemilih keuangan di header ikut diperbarui */
        S.setView(viewing && viewing.id === person.id ? null : (viewing ? viewing.id : null));
      });
    }).catch(showError);
  });

  /* ---------- Masukkan kode undangan dari orang lain ---------- */
  function validateCode() {
    var code = normalizeCode(redeemInput.value);
    var message = "";
    if (!code) {
      message = "Kode undangan wajib diisi.";
    } else if (!CODE_PATTERN.test(code)) {
      message = "Kode undangan terdiri dari 8 huruf/angka, contoh: K7M2-QX9P.";
    }
    redeemError.textContent = message;
    if (message) {
      redeemInput.setAttribute("aria-invalid", "true");
    } else {
      redeemInput.removeAttribute("aria-invalid");
    }
    return message ? "" : code;
  }

  redeemForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var code = validateCode();
    if (!code) {
      redeemInput.focus();
      return;
    }
    redeemSubmit.disabled = true;
    S.request("POST", "/api/sharing/redeem", { code: code }).then(function (data) {
      U.flash("Sekarang Anda dapat melihat keuangan " + data.owner.name + " (hanya lihat).");
      S.setView(data.owner.id, "dashboard.html");
    }).catch(function (error) {
      redeemSubmit.disabled = false;
      redeemError.textContent = error.message;
      redeemInput.setAttribute("aria-invalid", "true");
      redeemInput.focus();
    });
  });

  load().catch(showError);
});
