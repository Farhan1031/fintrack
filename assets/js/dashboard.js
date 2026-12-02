/* FinTrack - Halaman Dashboard: kartu ringkasan, grafik Chart.js, transaksi terbaru */
FT.store.ready.then(function () {
  "use strict";

  var S = FT.store;
  var U = FT.ui;
  var month = S.latestMonth();
  var prevMonth = U.shiftMonth(month, -1);

  function deltaText(current, previous, label) {
    if (!previous) {
      return "Belum ada data bulan lalu";
    }
    var change = ((current - previous) / previous) * 100;
    var direction = change >= 0 ? "Naik " : "Turun ";
    return direction + U.percent(Math.abs(change)) + " dari bulan lalu" + (label || "");
  }

  function renderStats() {
    var now = S.summary(month);
    var before = S.summary(prevMonth);

    document.getElementById("periodText").textContent = "Ringkasan periode " + U.monthLabel(month) + ".";
    document.getElementById("statBalance").textContent = U.rupiah(S.balance());
    document.getElementById("statIncome").textContent = U.rupiah(now.income);
    document.getElementById("statExpense").textContent = U.rupiah(now.expense);
    document.getElementById("incomeDelta").textContent = deltaText(now.income, before.income);
    document.getElementById("expenseDelta").textContent = deltaText(now.expense, before.expense);
  }

  function renderWallets() {
    var rows = S.walletBalances();
    document.getElementById("balanceNote").textContent = "Gabungan " + rows.length + " dompet";
    document.getElementById("walletCards").innerHTML = rows.map(function (row) {
      return '<article class="card card--compact glass">' +
        '<h3 class="card__title">' + U.escape(row.wallet.name) + "</h3>" +
        '<p class="card__value' + (row.balance < 0 ? " card__value--expense" : "") + '">' + U.rupiah(row.balance) + "</p>" +
        '<p class="card__delta">Saldo awal ' + U.rupiah(row.wallet.openingBalance) + "</p></article>";
    }).join("");
  }

  function renderRecent() {
    var rows = S.sortedTransactions().slice(0, 5).map(function (t) {
      var category = S.categoryById(t.categoryId);
      var sign = t.type === "income" ? "+" : "-";
      return "<tr>" +
        "<td>" + U.date(t.date) + "</td>" +
        '<td><span class="cat"><span class="cat__dot" style="background:' + category.color + '"></span>' +
        U.escape(category.name) + "</span></td>" +
        "<td>" + U.escape(t.note) + "</td>" +
        '<td class="num amount--' + t.type + '">' + sign + U.rupiah(t.amount) + "</td>" +
        "</tr>";
    });
    document.getElementById("recentBody").innerHTML = rows.join("") ||
      '<tr><td class="table__empty" colspan="4">Belum ada transaksi.</td></tr>';
  }

  function renderLegend(rows, total) {
    document.getElementById("categoryLegend").innerHTML = rows.map(function (row) {
      var share = total ? (row.total / total) * 100 : 0;
      return '<li><span class="cat"><span class="cat__dot" style="background:' + row.category.color + '"></span>' +
        U.escape(row.category.name) + '</span><span class="legend__value">' +
        U.percent(share) + "</span></li>";
    }).join("");
  }

  function showChartFallback() {
    document.querySelectorAll(".chart-box").forEach(function (box) {
      box.innerHTML = '<p class="card__note">Grafik tidak dapat dimuat. Periksa koneksi internet.</p>';
    });
  }

  function renderCharts() {
    if (!window.Chart) {
      showChartFallback();
      return;
    }

    Chart.defaults.color = "rgba(255, 255, 255, 0.85)";
    Chart.defaults.font.family = '"Inter", system-ui, sans-serif';

    /* Tren 6 bulan */
    var months = [];
    for (var i = 5; i >= 0; i--) {
      months.push(U.shiftMonth(month, -i));
    }
    var summaries = months.map(function (m) { return S.summary(m); });
    var gridColor = "rgba(255, 255, 255, 0.14)";

    new Chart(document.getElementById("trendChart"), {
      type: "line",
      data: {
        labels: months.map(U.monthShort),
        datasets: [
          {
            label: "Pemasukan",
            data: summaries.map(function (s) { return s.income; }),
            borderColor: "#22c55e",
            backgroundColor: "rgba(34, 197, 94, 0.18)",
            fill: true,
            tension: 0.35,
            pointRadius: 3
          },
          {
            label: "Pengeluaran",
            data: summaries.map(function (s) { return s.expense; }),
            borderColor: "#f87171",
            backgroundColor: "rgba(248, 113, 113, 0.15)",
            fill: true,
            tension: 0.35,
            pointRadius: 3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { position: "bottom" },
          tooltip: {
            callbacks: {
              label: function (ctx) { return ctx.dataset.label + ": " + U.rupiah(ctx.parsed.y); }
            }
          }
        },
        scales: {
          x: { grid: { color: gridColor } },
          y: {
            beginAtZero: true,
            suggestedMax: 1000000, /* akun baru tanpa transaksi: sumbu tetap 0 - 1 jt */
            grid: { color: gridColor },
            ticks: {
              callback: function (v) {
                return (v / 1000000).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt";
              }
            }
          }
        }
      }
    });

    /* Pengeluaran per kategori */
    var rows = S.totalsByCategory(month, "expense");
    var total = rows.reduce(function (sum, r) { return sum + r.total; }, 0);

    new Chart(document.getElementById("categoryChart"), {
      type: "doughnut",
      data: {
        labels: rows.map(function (r) { return r.category.name; }),
        datasets: [{
          data: rows.map(function (r) { return r.total; }),
          backgroundColor: rows.map(function (r) { return r.category.color; }),
          borderColor: "rgba(255, 255, 255, 0.35)",
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) { return ctx.label + ": " + U.rupiah(ctx.parsed); }
            }
          }
        }
      }
    });
    renderLegend(rows, total);
  }

  /* Kartu dan tabel langsung tampil; grafik digambar setelah Chart.js (CDN) selesai dimuat */
  function whenPageLoaded(callback) {
    if (document.readyState === "complete") {
      callback();
    } else {
      window.addEventListener("load", callback);
    }
  }

  renderStats();
  renderWallets();
  renderRecent();
  whenPageLoaded(renderCharts);
});
