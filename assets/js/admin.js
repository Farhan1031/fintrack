/* FinTrack - Panel Admin: ringkasan sistem, kelola pengguna, kategori bawaan.
   Admin hanya memakai /api/admin/...; tidak ada data keuangan pengguna yang dimuat di sini. */
(function () {
  "use strict";

  var U = FT.ui;
  var me = null;

  function request(method, url, body) {
    return fetch(url, {
      method: method,
      cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      if (res.status === 401) {
        window.location.replace("../index.html");
        return new Promise(function () {}); /* berhenti di sini, halaman berpindah */
      }
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          throw new Error(data.error || "Terjadi kesalahan. Coba lagi.");
        }
        return data;
      });
    });
  }

  function showError(error) {
    U.toast(error.message || "Terjadi kesalahan. Coba lagi.", "error");
  }

  function showUser(user) {
    var initials = user.name.split(" ").filter(Boolean).slice(0, 2).map(function (word) {
      return word.charAt(0).toUpperCase();
    }).join("");
    document.querySelectorAll(".sidebar__user-name").forEach(function (el) { el.textContent = user.name; });
    document.querySelectorAll(".sidebar__user-role").forEach(function (el) { el.textContent = user.email; });
    document.querySelectorAll(".sidebar__user .avatar, .header__avatar").forEach(function (el) {
      el.textContent = initials;
      if (el.getAttribute("role") === "img") {
        el.setAttribute("aria-label", user.name);
      }
    });
  }

  function number(n) {
    return new Intl.NumberFormat("id-ID").format(n);
  }

  /* ================= Ringkasan sistem ================= */
  function initSummary() {
    request("GET", "/api/admin/summary").then(function (s) {
      document.getElementById("statMembers").textContent = number(s.members);
      document.getElementById("statNew").textContent = s.newThisMonth + " akun baru bulan ini";
      document.getElementById("statActive").textContent = number(s.active);
      document.getElementById("statInactive").textContent = s.inactive + " akun dinonaktifkan";
      document.getElementById("statObservers").textContent = number(s.observers);
      document.getElementById("statTransactions").textContent = number(s.transactions);
      document.getElementById("statCategories").textContent = number(s.defaultCategories);
      document.getElementById("statNewMonth").textContent = number(s.newThisMonth);

      var current = U.today().slice(0, 7);
      var months = [];
      for (var i = 5; i >= 0; i--) {
        months.push(U.shiftMonth(current, -i));
      }
      var counts = months.map(function (m) {
        var found = s.transactionsPerMonth.filter(function (row) { return row.month === m; })[0];
        return found ? found.count : 0;
      });

      if (typeof Chart === "undefined") {
        return; /* Chart.js gagal dimuat (offline): angka di kartu tetap tampil */
      }
      Chart.defaults.color = "rgba(255, 255, 255, 0.85)";
      Chart.defaults.font.family = '"Inter", system-ui, sans-serif';
      var gridColor = "rgba(255, 255, 255, 0.14)";
      new Chart(document.getElementById("txChart"), {
        type: "bar",
        data: {
          labels: months.map(U.monthShort),
          datasets: [{
            label: "Jumlah transaksi",
            data: counts,
            backgroundColor: "rgba(167, 139, 250, 0.6)",
            borderColor: "#a78bfa",
            borderWidth: 1,
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: function (items) { return U.monthLabel(months[items[0].dataIndex]); },
                label: function (ctx) { return number(ctx.parsed.y) + " transaksi"; }
              }
            }
          },
          scales: {
            x: { grid: { color: gridColor } },
            y: { beginAtZero: true, suggestedMax: 10, grid: { color: gridColor }, ticks: { precision: 0 } }
          }
        }
      });
    }).catch(showError);
  }

  /* ================= Kelola pengguna ================= */
  function initUsers() {
    var body = document.getElementById("usersBody");
    var search = document.getElementById("userSearch");
    var filter = document.getElementById("userFilter");
    var passwordDialog = document.getElementById("passwordDialog");
    var users = [];

    function render() {
      var q = search.value.trim().toLowerCase();
      var status = filter.value;
      var list = users.filter(function (u) {
        var matchText = !q || u.name.toLowerCase().indexOf(q) !== -1 || u.email.toLowerCase().indexOf(q) !== -1;
        var matchStatus = !status || (status === "active") === u.active;
        return matchText && matchStatus;
      });
      var members = users.filter(function (u) { return u.role === "member"; }).length;
      document.getElementById("usersCount").textContent = members + " pengguna";

      body.innerHTML = list.map(function (u) {
        var isAdmin = u.role === "admin";
        var actions = isAdmin
          ? '<span class="card__note">' + (me && u.id === me.id ? "Akun Anda" : "-") + "</span>"
          : '<button class="btn btn--sm ' + (u.active ? "btn--danger" : "btn--primary") + '" type="button" data-toggle="' + u.id + '">' +
            (u.active ? "Nonaktifkan" : "Aktifkan") + "</button>" +
            '<button class="btn btn--ghost btn--sm" type="button" data-reset="' + u.id + '">Reset kata sandi</button>';
        return '<tr class="' + (u.active ? "" : "is-inactive") + '">' +
          "<td>" + U.escape(u.name) + "</td>" +
          "<td>" + U.escape(u.email) + "</td>" +
          '<td><span class="badge ' + (isAdmin ? "badge--admin" : "badge--muted") + '">' + (isAdmin ? "Admin" : "Pengguna") + "</span></td>" +
          '<td><span class="badge ' + (u.active ? "badge--income" : "badge--expense") + '">' + (u.active ? "Aktif" : "Nonaktif") + "</span></td>" +
          '<td class="nowrap">' + U.date(u.created) + "</td>" +
          '<td class="col-action"><div class="table__actions">' + actions + "</div></td></tr>";
      }).join("") || '<tr><td class="table__empty" colspan="6">Tidak ada akun yang cocok.</td></tr>';
    }

    function load() {
      return request("GET", "/api/admin/users").then(function (data) {
        users = data.users;
        render();
      });
    }

    function userById(id) {
      return users.filter(function (u) { return u.id === Number(id); })[0] || null;
    }

    search.addEventListener("input", render);
    filter.addEventListener("change", render);

    body.addEventListener("click", function (event) {
      var toggleBtn = event.target.closest("[data-toggle]");
      var resetBtn = event.target.closest("[data-reset]");
      var user = toggleBtn ? userById(toggleBtn.dataset.toggle) : resetBtn ? userById(resetBtn.dataset.reset) : null;
      if (!user) {
        return;
      }

      if (toggleBtn) {
        var activate = !user.active;
        U.confirm({
          title: (activate ? "Aktifkan" : "Nonaktifkan") + " akun " + user.name + "?",
          message: activate
            ? user.name + " bisa masuk dan memakai FinTrack lagi."
            : user.name + " akan langsung keluar dari semua perangkat dan tidak bisa masuk. Datanya tetap disimpan, dan pengamatnya tidak bisa melihat keuangannya selama akun nonaktif.",
          okText: activate ? "Aktifkan" : "Nonaktifkan"
        }).then(function (ok) {
          if (!ok) {
            return;
          }
          return request("PUT", "/api/admin/users/" + user.id + "/status", { active: activate }).then(function () {
            U.toast("Akun " + user.name + (activate ? " diaktifkan." : " dinonaktifkan."));
            return load();
          });
        }).catch(showError);
      }

      if (resetBtn) {
        U.confirm({
          title: "Reset kata sandi " + user.name + "?",
          message: "Kata sandi lama tidak berlaku lagi dan " + user.name + " keluar dari semua perangkat. Anda akan mendapat kata sandi sementara untuk diberikan kepadanya.",
          okText: "Reset kata sandi"
        }).then(function (ok) {
          if (!ok) {
            return;
          }
          return request("POST", "/api/admin/users/" + user.id + "/reset-password").then(function (data) {
            document.getElementById("passwordFor").textContent = "Untuk " + data.user.name + " (" + data.user.email + "):";
            document.getElementById("tempPassword").textContent = data.password;
            passwordDialog.showModal();
          });
        }).catch(showError);
      }
    });

    document.getElementById("copyPassword").addEventListener("click", function () {
      var text = document.getElementById("tempPassword").textContent;
      var copy = navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error("clipboard"));
      copy.then(function () {
        U.toast("Kata sandi sementara disalin.");
      }).catch(function () {
        U.toast("Salin manual: pilih teksnya lalu tekan Ctrl+C.", "error");
      });
    });

    /* Kata sandi sementara tidak dibiarkan tertinggal di halaman */
    passwordDialog.addEventListener("close", function () {
      document.getElementById("tempPassword").textContent = "";
    });

    load().catch(showError);
  }

  /* ================= Kategori bawaan ================= */
  function initDefaults() {
    var body = document.getElementById("defaultsBody");
    var dialog = document.getElementById("defaultDialog");
    var form = document.getElementById("defaultForm");
    var nameInput = document.getElementById("defName");
    var nameError = document.getElementById("defNameError");
    var colorInput = document.getElementById("defColor");
    var categories = [];
    var editingId = null;

    function render() {
      document.getElementById("defaultsCount").textContent = categories.length + " kategori";
      body.innerHTML = categories.map(function (c, index) {
        var label = c.type === "income" ? "Pemasukan" : "Pengeluaran";
        var lockNote = c.locked ? ' disabled title="Kategori ini dipakai aplikasi"' : "";
        return "<tr>" +
          "<td>" + (index + 1) + "</td>" +
          '<td><span class="cat"><span class="cat__dot" style="background:' + c.color + '"></span>' + U.escape(c.name) + "</span></td>" +
          '<td><span class="badge badge--' + c.type + '">' + label + "</span></td>" +
          "<td>" + (c.locked ? '<span class="badge badge--muted">&#128274; Dipakai aplikasi</span>' : "") + "</td>" +
          '<td class="col-action"><div class="table__actions">' +
          '<button class="icon-btn icon-btn--sm" type="button" data-edit="' + c.id + '"' + lockNote +
          ' aria-label="Edit kategori ' + U.escape(c.name) + '"><svg class="icon"><use href="#i-edit"/></svg></button>' +
          '<button class="icon-btn icon-btn--sm icon-btn--danger" type="button" data-delete="' + c.id + '"' + lockNote +
          ' aria-label="Hapus kategori ' + U.escape(c.name) + '"><svg class="icon"><use href="#i-trash"/></svg></button>' +
          "</div></td></tr>";
      }).join("") || '<tr><td class="table__empty" colspan="5">Belum ada kategori bawaan.</td></tr>';
    }

    function load() {
      return request("GET", "/api/admin/categories").then(function (data) {
        categories = data.categories;
        render();
      });
    }

    function byId(id) {
      return categories.filter(function (c) { return c.id === Number(id); })[0] || null;
    }

    function setNameError(message) {
      nameError.textContent = message || "";
      if (message) {
        nameInput.setAttribute("aria-invalid", "true");
      } else {
        nameInput.removeAttribute("aria-invalid");
      }
    }

    function validateName() {
      var value = nameInput.value.trim();
      var message = "";
      if (!value) {
        message = "Nama kategori wajib diisi.";
      } else if (value.length < 3) {
        message = "Nama kategori minimal 3 karakter.";
      } else if (value.length > 30) {
        message = "Nama kategori maksimal 30 karakter.";
      } else if (categories.some(function (c) {
        return c.id !== editingId && c.name.toLowerCase() === value.toLowerCase();
      })) {
        message = "Nama kategori sudah dipakai.";
      }
      setNameError(message);
      return !message;
    }

    function openForm(category) {
      editingId = category ? category.id : null;
      document.getElementById("defaultDialogTitle").textContent = category ? "Edit kategori bawaan" : "Tambah kategori bawaan";
      nameInput.value = category ? category.name : "";
      form.elements.defType.value = category ? category.type : "expense";
      colorInput.value = category ? category.color : "#38bdf8";
      setNameError("");
      dialog.showModal();
      nameInput.focus();
    }

    nameInput.addEventListener("blur", validateName);
    nameInput.addEventListener("input", function () {
      if (nameInput.getAttribute("aria-invalid")) {
        validateName();
      }
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!validateName()) {
        nameInput.focus();
        return;
      }
      var wasEditing = Boolean(editingId);
      var saveBtn = form.querySelector('button[type="submit"]');
      saveBtn.disabled = true;
      var payload = { name: nameInput.value.trim(), type: form.elements.defType.value, color: colorInput.value };
      var call = wasEditing
        ? request("PUT", "/api/admin/categories/" + editingId, payload)
        : request("POST", "/api/admin/categories", payload);
      call.then(function () {
        dialog.close();
        U.toast(wasEditing ? "Kategori bawaan diperbarui." : "Kategori bawaan ditambahkan.");
        return load();
      }, function (error) {
        setNameError(error.message);
      }).then(function () {
        saveBtn.disabled = false;
      });
    });

    document.getElementById("cancelDefault").addEventListener("click", function () {
      dialog.close();
    });
    document.getElementById("addDefaultBtn").addEventListener("click", function () {
      openForm(null);
    });

    body.addEventListener("click", function (event) {
      var editBtn = event.target.closest("[data-edit]");
      var deleteBtn = event.target.closest("[data-delete]");
      if (editBtn && !editBtn.disabled) {
        openForm(byId(editBtn.dataset.edit));
      }
      if (deleteBtn && !deleteBtn.disabled) {
        var category = byId(deleteBtn.dataset.delete);
        U.confirm({
          title: "Hapus kategori bawaan?",
          message: category.name + " tidak lagi diberikan kepada akun baru. Kategori akun yang sudah ada tidak berubah.",
          okText: "Hapus"
        }).then(function (ok) {
          if (!ok) {
            return;
          }
          return request("DELETE", "/api/admin/categories/" + category.id).then(function () {
            U.toast("Kategori bawaan dihapus.");
            return load();
          });
        }).catch(showError);
      }
    });

    load().catch(showError);
  }

  /* ================= Mulai ================= */
  if (window.location.protocol === "file:") {
    U.toast("Panel Admin membutuhkan server FinTrack (npm start) dan login Admin.", "error");
    return;
  }

  request("GET", "/api/auth/me").then(function (data) {
    if (!data.user || data.user.role !== "admin") {
      window.location.replace("dashboard.html");
      return;
    }
    me = data.user;
    showUser(me);
    if (document.getElementById("txChart")) {
      initSummary();
    } else if (document.getElementById("usersBody")) {
      initUsers();
    } else if (document.getElementById("defaultsBody")) {
      initDefaults();
    }
  }).catch(showError);
})();
