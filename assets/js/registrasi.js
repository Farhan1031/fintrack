/* FinTrack - Halaman Registrasi: validasi form, lalu buat akun di server.
   Aturan validasi sama dengan yang diperiksa server (server/app.js). */
(function () {
  "use strict";

  var form = document.getElementById("registerForm");
  var alertBox = document.getElementById("registerAlert");
  var submitBtn = document.getElementById("registerSubmit");
  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  var fields = {
    name: { input: document.getElementById("regName"), error: document.getElementById("errName") },
    email: { input: document.getElementById("regEmail"), error: document.getElementById("errRegEmail") },
    password: { input: document.getElementById("regPassword"), error: document.getElementById("errRegPassword") },
    confirm: { input: document.getElementById("regConfirm"), error: document.getElementById("errRegConfirm") },
    invite: { input: document.getElementById("regInvite"), error: document.getElementById("errRegInvite") }
  };
  var CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;

  function normalizeCode(value) {
    return value.toUpperCase().replace(/[\s-]/g, "");
  }

  /* Kode bisa diisi otomatis lewat tautan: registrasi.html?kode=K7M2QX9P */
  var codeFromUrl = new URLSearchParams(window.location.search).get("kode");
  if (codeFromUrl) {
    fields.invite.input.value = codeFromUrl.slice(0, 9);
  }

  var rules = {
    name: function (value) {
      value = value.trim();
      if (!value) {
        return "Nama wajib diisi.";
      }
      return value.length < 2 ? "Nama minimal 2 karakter." : "";
    },
    email: function (value) {
      value = value.trim();
      if (!value) {
        return "Email wajib diisi.";
      }
      return EMAIL_PATTERN.test(value) ? "" : "Format email belum benar, contoh: nama@email.com.";
    },
    password: function (value) {
      if (!value) {
        return "Kata sandi wajib diisi.";
      }
      if (value.length < 8) {
        return "Kata sandi minimal 8 karakter.";
      }
      if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
        return "Kata sandi harus berisi huruf dan angka.";
      }
      return "";
    },
    confirm: function (value) {
      if (!value) {
        return "Ulangi kata sandi Anda.";
      }
      return value === fields.password.input.value ? "" : "Kata sandi tidak sama.";
    },
    invite: function (value) {
      var code = normalizeCode(value);
      if (!code) {
        return ""; /* opsional */
      }
      return CODE_PATTERN.test(code) ? "" : "Kode undangan terdiri dari 8 huruf/angka, contoh: K7M2-QX9P.";
    }
  };

  function validate(key) {
    var field = fields[key];
    var message = rules[key](field.input.value);
    field.error.textContent = message;
    if (message) {
      field.input.setAttribute("aria-invalid", "true");
    } else {
      field.input.removeAttribute("aria-invalid");
    }
    return !message;
  }

  function showAlert(message) {
    alertBox.textContent = message;
    alertBox.hidden = !message;
  }

  function setBusy(busy) {
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "Membuat akun..." : "Daftar";
  }

  Object.keys(fields).forEach(function (key) {
    fields[key].input.addEventListener("blur", function () {
      if (fields[key].input.value) {
        validate(key);
      }
    });
  });

  /* Pesan untuk halaman berikutnya (ditampilkan oleh ui.js) */
  function flash(message, type) {
    try {
      sessionStorage.setItem("fintrack.flash", JSON.stringify({ message: message, type: type || "" }));
    } catch (error) {
      /* abaikan */
    }
  }

  /* Pendaftar dengan kode undangan langsung melihat keuangan yang ia amati */
  function finishRegistration(data) {
    if (data.observing) {
      try {
        sessionStorage.setItem("fintrack.viewOwner", String(data.observing.id));
      } catch (error) {
        /* abaikan: tetap masuk ke keuangan sendiri */
      }
      flash("Akun dibuat. Sekarang Anda dapat melihat keuangan " + data.observing.name + " (hanya lihat).");
      window.location.replace("dashboard.html");
      return;
    }
    if (data.inviteError) {
      flash("Akun dibuat, tetapi " + data.inviteError.charAt(0).toLowerCase() + data.inviteError.slice(1), "error");
      window.location.replace("pengamat.html");
      return;
    }
    flash("Selamat datang di FinTrack, " + data.user.name + "!");
    window.location.replace("dashboard.html");
  }

  function register() {
    if (window.location.protocol === "file:") {
      showAlert("Registrasi membutuhkan server FinTrack (npm start).");
      return;
    }
    setBusy(true);
    fetch("/api/auth/register", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: fields.name.input.value.trim(),
        email: fields.email.input.value.trim(),
        password: fields.password.input.value,
        inviteCode: normalizeCode(fields.invite.input.value)
      })
    }).then(function (res) {
      if (res.status === 404 || res.status === 405) {
        setBusy(false);
        showAlert("Registrasi membutuhkan server FinTrack. Versi demo ini hanya bisa dipakai lewat halaman Masuk.");
        return;
      }
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.ok) {
          finishRegistration(data);
          return;
        }
        setBusy(false);
        showAlert(data.error || "Gagal membuat akun. Coba lagi.");
        if (/kode undangan/i.test(data.error || "")) {
          fields.invite.input.setAttribute("aria-invalid", "true");
          fields.invite.input.focus();
        }
      });
    }).catch(function () {
      setBusy(false);
      showAlert("Tidak dapat terhubung ke server. Pastikan server FinTrack sudah berjalan.");
    });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    showAlert("");
    var firstInvalid = null;
    Object.keys(fields).forEach(function (key) {
      if (!validate(key) && !firstInvalid) {
        firstInvalid = fields[key].input;
      }
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }
    register();
  });
})();
