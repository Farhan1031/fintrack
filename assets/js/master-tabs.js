/* FinTrack - Tab Data Master: pindah antara Kategori dan Dompet (#dompet di URL membuka tab Dompet) */
(function () {
  "use strict";

  var sections = {
    category: document.getElementById("tabCategory"),
    wallet: document.getElementById("tabWallet")
  };
  var addButtons = {
    category: document.getElementById("addCategoryBtn"),
    wallet: document.getElementById("addWalletBtn")
  };
  var tabs = document.querySelectorAll("[data-tab]");

  function show(name) {
    Object.keys(sections).forEach(function (key) {
      sections[key].classList.toggle("is-hidden", key !== name);
      addButtons[key].classList.toggle("is-hidden", key !== name);
    });
    tabs.forEach(function (tab) {
      tab.setAttribute("aria-pressed", String(tab.dataset.tab === name));
    });
    window.history.replaceState(null, "", name === "wallet" ? "#dompet" : window.location.pathname);
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () { show(tab.dataset.tab); });
  });

  function fromHash() {
    show(window.location.hash === "#dompet" ? "wallet" : "category");
  }

  window.addEventListener("hashchange", fromHash);
  fromHash();
})();
