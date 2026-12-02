/* FinTrack - Interaksi layout: toggle sidebar dan penanda menu aktif */
(function () {
  "use strict";

  var body = document.body;
  var sidebar = document.getElementById("sidebar");
  var toggleBtn = document.getElementById("sidebarToggle");
  var bottomMenuBtn = document.getElementById("bottomMenuBtn");
  var scrim = document.getElementById("scrim");
  var drawerQuery = window.matchMedia("(max-width: 1023px)");

  /* ---------- Sidebar (drawer di tablet dan mobile) ---------- */
  function setSidebar(open) {
    body.classList.toggle("sidebar-open", open);
    toggleBtn.setAttribute("aria-expanded", String(open));
    toggleBtn.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
    if (bottomMenuBtn) {
      bottomMenuBtn.setAttribute("aria-expanded", String(open));
    }
    if (open) {
      var firstLink = sidebar.querySelector("a, summary");
      if (firstLink) {
        firstLink.focus();
      }
    }
  }

  function toggleSidebar() {
    setSidebar(!body.classList.contains("sidebar-open"));
  }

  toggleBtn.addEventListener("click", toggleSidebar);
  if (bottomMenuBtn) {
    bottomMenuBtn.addEventListener("click", toggleSidebar);
  }
  scrim.addEventListener("click", function () {
    setSidebar(false);
    toggleBtn.focus();
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && body.classList.contains("sidebar-open")) {
      setSidebar(false);
      toggleBtn.focus();
    }
  });

  /* Tutup drawer saat layar membesar ke desktop */
  drawerQuery.addEventListener("change", function (event) {
    if (!event.matches) {
      setSidebar(false);
    }
  });

  /* Tutup drawer setelah memilih menu */
  sidebar.addEventListener("click", function (event) {
    if (event.target.closest("a") && drawerQuery.matches) {
      setSidebar(false);
    }
  });

  /* ---------- Penanda menu aktif berdasarkan nama file ---------- */
  function currentFile() {
    var parts = window.location.pathname.split("/");
    return parts[parts.length - 1] || "index.html";
  }

  function markActiveLinks() {
    var file = currentFile();
    var links = document.querySelectorAll(
      ".menu__link[href], .menu__sublink, .bottom-nav__link[href]"
    );

    links.forEach(function (link) {
      var target = link.getAttribute("href").split("/").pop();
      if (target !== file) {
        return;
      }
      link.setAttribute("aria-current", "page");

      /* Buka grup submenu yang berisi halaman aktif */
      var group = link.closest("details");
      if (group) {
        group.open = true;
        group.querySelector("summary").setAttribute("aria-current", "true");
      }
    });
  }

  markActiveLinks();

  /* ---------- Keluar: akhiri sesi di server, lalu kembali ke halaman login ---------- */
  document.querySelectorAll('.menu__link[href="../index.html"]').forEach(function (link) {
    link.addEventListener("click", function (event) {
      if (window.location.protocol === "file:") {
        return; /* mode demo tanpa server */
      }
      event.preventDefault();
      try {
        sessionStorage.removeItem("fintrack.viewOwner"); /* lupakan keuangan yang sedang diamati */
      } catch (error) {
        /* abaikan */
      }
      fetch("/api/auth/logout", { method: "POST", cache: "no-store" })
        .catch(function () { /* tetap kembali ke login walau server tidak menjawab */ })
        .then(function () {
          window.location.replace(link.href);
        });
    });
  });
})();
