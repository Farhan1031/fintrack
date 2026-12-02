/* FinTrack - Halaman Login: validasi form, lalu login ke server.
   Tanpa server (dibuka sebagai file atau di hosting statis) tetap masuk ke mode demo lokal. */
(function () {
  "use strict";

  var form = document.getElementById("loginForm");
  var email = document.getElementById("loginEmail");
  var password = document.getElementById("loginPassword");
  var emailError = document.getElementById("errEmail");
  var passwordError = document.getElementById("errPassword");
  var alertBox = document.getElementById("loginAlert");
  var submitBtn = document.getElementById("loginSubmit");
  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var DASHBOARD = "pages/dashboard.html";

  function setError(input, errorEl, message) {
    errorEl.textContent = message;
    if (message) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
    return !message;
  }

  function showAlert(message) {
    alertBox.textContent = message;
    alertBox.hidden = !message;
  }

  function validateEmail() {
    var value = email.value.trim();
    var message = "";
    if (!value) {
      message = "Email wajib diisi.";
    } else if (!EMAIL_PATTERN.test(value)) {
      message = "Format email belum benar, contoh: nama@email.com.";
    }
    return setError(email, emailError, message);
  }

  function validatePassword() {
    var message = password.value ? "" : "Kata sandi wajib diisi.";
    return setError(password, passwordError, message);
  }

  function setBusy(busy) {
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "Memeriksa..." : "Masuk";
  }

  function login() {
    if (window.location.protocol === "file:") {
      window.location.href = DASHBOARD;
      return;
    }
    setBusy(true);
    fetch("/api/auth/login", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.value.trim(), password: password.value })
    }).then(function (res) {
      if (res.status === 404 || res.status === 405) {
        /* tidak ada server API (hosting statis): mode demo lokal */
        window.location.href = DASHBOARD;
        return;
      }
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.ok) {
          try {
            sessionStorage.removeItem("fintrack.viewOwner"); /* mulai dari keuangan sendiri */
          } catch (error) {
            /* abaikan */
          }
          var isAdmin = data.user && data.user.role === "admin";
          window.location.replace(isAdmin ? "pages/admin-ringkasan.html" : DASHBOARD);
          return;
        }
        setBusy(false);
        showAlert(data.error || "Gagal masuk. Coba lagi.");
        password.value = "";
        password.focus();
      });
    }).catch(function () {
      setBusy(false);
      showAlert("Tidak dapat terhubung ke server. Pastikan server FinTrack sudah berjalan.");
    });
  }

  email.addEventListener("blur", validateEmail);
  password.addEventListener("blur", validatePassword);

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    showAlert("");
    var emailOk = validateEmail();
    var passwordOk = validatePassword();
    if (!emailOk) {
      email.focus();
    } else if (!passwordOk) {
      password.focus();
    } else {
      login();
    }
  });
})();
