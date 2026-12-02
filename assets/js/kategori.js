/* FinTrack - Data Master Kategori: tabel + tambah/edit (modal form) + hapus (modal konfirmasi) */
FT.store.ready.then(function () {
  "use strict";

  var S = FT.store;
  var U = FT.ui;

  var body = document.getElementById("catBody");
  var dialog = document.getElementById("categoryDialog");
  var form = document.getElementById("categoryForm");
  var nameInput = document.getElementById("catName");
  var nameError = document.getElementById("catNameError");
  var typeHint = document.getElementById("catTypeHint");
  var titleEl = document.getElementById("categoryDialogTitle");
  var editingId = null;

  function render() {
    var list = S.categories();
    document.getElementById("catCount").textContent = list.length + " kategori";

    body.innerHTML = list.map(function (c, index) {
      var used = S.countByCategory(c.id);
      var label = c.type === "income" ? "Pemasukan" : "Pengeluaran";
      return "<tr>" +
        "<td>" + (index + 1) + "</td>" +
        '<td><span class="cat"><span class="cat__dot" style="background:' + c.color + '"></span>' +
        U.escape(c.name) + "</span></td>" +
        '<td><span class="badge badge--' + c.type + '">' + label + "</span></td>" +
        '<td class="num">' + used + "</td>" +
        '<td class="col-action"><div class="table__actions">' +
        '<button class="icon-btn icon-btn--sm" type="button" data-edit="' + c.id + '"' +
        (c.locked ? ' disabled title="Kategori bawaan tidak dapat diubah"' : "") +
        ' aria-label="Edit kategori ' + U.escape(c.name) + '"><svg class="icon"><use href="#i-edit"/></svg></button>' +
        '<button class="icon-btn icon-btn--sm icon-btn--danger" type="button" data-delete="' + c.id + '"' +
        (c.locked ? ' disabled title="Kategori bawaan tidak dapat dihapus"' : "") +
        ' aria-label="Hapus kategori ' + U.escape(c.name) + '"><svg class="icon"><use href="#i-trash"/></svg></button>' +
        "</div></td></tr>";
    }).join("");
  }

  /* ---------- Modal form ---------- */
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
    } else {
      var duplicate = S.categories().some(function (c) {
        return c.id !== editingId && c.name.toLowerCase() === value.toLowerCase();
      });
      if (duplicate) {
        message = "Nama kategori sudah dipakai.";
      }
    }
    setNameError(message);
    return !message;
  }

  function openForm(category) {
    editingId = category ? category.id : null;
    titleEl.textContent = category ? "Edit kategori" : "Tambah kategori";
    nameInput.value = category ? category.name : "";
    form.elements.catType.value = category ? category.type : "expense";
    setNameError("");

    /* Tipe dikunci bila kategori sudah dipakai transaksi */
    var locked = category && S.countByCategory(category.id) > 0;
    form.querySelectorAll('input[name="catType"]').forEach(function (radio) {
      radio.disabled = Boolean(locked);
    });
    typeHint.textContent = locked ? "Tipe tidak dapat diubah karena sudah dipakai transaksi." : "";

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

    S.saveCategory({
      id: editingId,
      name: nameInput.value.trim(),
      type: form.elements.catType.value
    }).then(function () {
      dialog.close();
      render();
      U.toast(wasEditing ? "Kategori diperbarui." : "Kategori ditambahkan.");
    }, function (error) {
      setNameError(error.message);
    }).then(function () {
      saveBtn.disabled = false;
    });
  });

  document.getElementById("cancelCategory").addEventListener("click", function () {
    dialog.close();
  });
  document.getElementById("addCategoryBtn").addEventListener("click", function () {
    openForm(null);
  });

  /* ---------- Aksi tabel ---------- */
  body.addEventListener("click", function (event) {
    var editBtn = event.target.closest("[data-edit]");
    var deleteBtn = event.target.closest("[data-delete]");

    if (editBtn) {
      openForm(S.categoryById(editBtn.dataset.edit));
    }

    if (deleteBtn && !deleteBtn.disabled) {
      var category = S.categoryById(deleteBtn.dataset.delete);
      var fallback = S.categories().filter(function (c) {
        return c.locked && c.type === category.type;
      })[0];
      var used = S.countByCategory(category.id);
      var message = "Kategori " + category.name + " akan dihapus.";
      if (used > 0 && fallback) {
        message += " " + used + " transaksi terkait akan dipindahkan ke " + fallback.name + ".";
      }

      U.confirm({ title: "Hapus kategori ini?", message: message, okText: "Hapus" }).then(function (ok) {
        if (!ok) {
          return null;
        }
        return S.deleteCategory(category.id).then(function () {
          render();
          U.toast("Kategori dihapus.");
        }, function (error) {
          U.toast(error.message, "error");
        });
      });
    }
  });

  render();
});
