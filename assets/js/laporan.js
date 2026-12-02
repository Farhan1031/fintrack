/* FinTrack - Halaman Laporan: ringkasan per kategori / per bulan, siap cetak */
FT.store.ready.then(function () {
  "use strict";

  var S = FT.store;
  var U = FT.ui;

  var monthSelect = document.getElementById("reportMonth");
  var views = {
    category: document.getElementById("viewCategory"),
    month: document.getElementById("viewMonth")
  };
  var currentView = "category";

  function renderSummary(month) {
    var s = S.summary(month);
    var net = s.income - s.expense;
    document.getElementById("sumIncome").textContent = U.rupiah(s.income);
    document.getElementById("sumExpense").textContent = U.rupiah(s.expense);
    var netEl = document.getElementById("sumNet");
    netEl.textContent = (net > 0 ? "+" : "") + U.rupiah(net);
    netEl.className = "card__value " + (net >= 0 ? "card__value--income" : "card__value--expense");
    document.getElementById("sumNote").textContent = s.income
      ? "Sisa " + U.percent((net / s.income) * 100) + " dari pemasukan"
      : "Belum ada pemasukan";
  }

  function barsHtml(rows, type, total) {
    if (!rows.length) {
      return '<p class="card__note">Belum ada data.</p>';
    }
    var max = rows[0].total;
    return rows.map(function (row) {
      var width = max ? (row.total / max) * 100 : 0;
      return '<li class="bars__row"><div class="bars__meta"><span class="cat">' +
        '<span class="cat__dot" style="background:' + row.category.color + '"></span>' +
        U.escape(row.category.name) + "</span><span>" + U.rupiah(row.total) + "</span></div>" +
        '<div class="bars__track"><div class="bars__fill bars__fill--' + type + '" style="width:' + width.toFixed(1) + '%"></div></div></li>';
    }).join("");
  }

  function renderCategory(month) {
    var income = S.totalsByCategory(month, "income");
    var expense = S.totalsByCategory(month, "expense");
    var incomeTotal = income.reduce(function (s, r) { return s + r.total; }, 0);
    var expenseTotal = expense.reduce(function (s, r) { return s + r.total; }, 0);

    document.getElementById("barsIncome").innerHTML = barsHtml(income, "income", incomeTotal);
    document.getElementById("barsExpense").innerHTML = barsHtml(expense, "expense", expenseTotal);

    var rows = income.map(function (r) { return { r: r, type: "income", total: incomeTotal }; })
      .concat(expense.map(function (r) { return { r: r, type: "expense", total: expenseTotal }; }));

    document.getElementById("detailBody").innerHTML = rows.map(function (item) {
      var label = item.type === "income" ? "Pemasukan" : "Pengeluaran";
      return "<tr><td>" + U.escape(item.r.category.name) + "</td>" +
        '<td><span class="badge badge--' + item.type + '">' + label + "</span></td>" +
        '<td class="num">' + U.rupiah(item.r.total) + "</td>" +
        '<td class="num">' + U.percent((item.r.total / item.total) * 100) + "</td></tr>";
    }).join("") || '<tr><td class="table__empty" colspan="4">Tidak ada transaksi pada bulan ini.</td></tr>';
  }

  function renderMonthly() {
    document.getElementById("monthlyBody").innerHTML = S.months().map(function (m) {
      var s = S.summary(m);
      var net = s.income - s.expense;
      return "<tr><td>" + U.monthLabel(m) + "</td>" +
        '<td class="num amount--income">' + U.rupiah(s.income) + "</td>" +
        '<td class="num amount--expense">' + U.rupiah(s.expense) + "</td>" +
        '<td class="num amount--' + (net >= 0 ? "income" : "expense") + '">' + (net > 0 ? "+" : "") + U.rupiah(net) + "</td></tr>";
    }).join("");
  }

  function renderAll() {
    var month = monthSelect.value;
    var label = U.monthLabel(month);
    document.getElementById("periodText").textContent = "Periode " + label;
    document.getElementById("printPeriod").textContent = "Periode " + label;
    renderSummary(month);
    renderCategory(month);
  }

  function setView(name) {
    currentView = name;
    Object.keys(views).forEach(function (key) {
      views[key].classList.toggle("is-hidden", key !== name);
    });
    document.querySelectorAll("[data-view]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.dataset.view === name));
    });
    monthSelect.disabled = name === "month";
  }

  /* ---------- Init ---------- */
  S.months().forEach(function (m) {
    var option = document.createElement("option");
    option.value = m;
    option.textContent = U.monthLabel(m);
    monthSelect.appendChild(option);
  });

  monthSelect.addEventListener("change", renderAll);
  document.querySelectorAll("[data-view]").forEach(function (btn) {
    btn.addEventListener("click", function () { setView(btn.dataset.view); });
  });
  document.getElementById("printBtn").addEventListener("click", function () {
    window.print();
  });

  renderMonthly();
  renderAll();
  setView(currentView);
});
