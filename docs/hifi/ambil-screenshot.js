/*
 * FinTrack - ambil screenshot High-Fidelity dari halaman asli.
 *
 * Cara pakai (server harus sudah jalan di http://localhost:3000):
 *   $env:FT_MEMBER_EMAIL='...'; $env:FT_MEMBER_PASS='...'
 *   $env:FT_ADMIN_EMAIL='...';  $env:FT_ADMIN_PASS='...'
 *   node docs\hifi\ambil-screenshot.js
 * Isi variabel di atas dengan akun demo yang tertulis di README.
 *
 * Skrip membuka Microsoft Edge tanpa jendela (headless), masuk sebagai
 * Pengguna atau Admin, lalu menyimpan gambar PNG ke assets/img/hifi-*.png.
 */
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const BASE = "http://localhost:3000";
const OUT = path.join(__dirname, "..", "..", "assets", "img");
const EDGE = process.env.FT_BROWSER || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9333;
const profile = path.join(os.tmpdir(), "fintrack-hifi-profile");

const shots = [
  { as: null, url: "/index.html", file: "hifi-login.png" },
  { as: "member", url: "/pages/dashboard.html", file: "hifi-dashboard.png" },
  { as: "member", url: "/pages/transaksi.html", file: "hifi-transaksi.png" },
  { as: "member", url: "/pages/data-master.html", file: "hifi-master.png" },
  { as: "member", url: "/pages/laporan.html", file: "hifi-laporan.png" },
  { as: "admin", url: "/pages/admin-ringkasan.html", file: "hifi-admin-ringkasan.png" },
  // Hanya tampilkan akun demo (@mail.com) lewat kotak cari bawaan halaman
  { as: "admin", url: "/pages/admin-pengguna.html", file: "hifi-admin-pengguna.png",
    script: "(() => { const i = document.getElementById('userSearch'); i.value = '@mail.com'; i.dispatchEvent(new Event('input', { bubbles: true })); })()" },
  { as: "member", url: "/pages/dashboard.html", file: "hifi-dashboard-mobile.png", mobile: true }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(email, password) {
  if (!email || !password) throw new Error("Variabel akun demo belum diisi (lihat komentar di atas).");
  const res = await fetch(BASE + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ email, password })
  });
  if (!res.ok) throw new Error("Gagal masuk sebagai " + email + " (status " + res.status + ")");
  return /ft_session=([^;]+)/.exec(res.headers.get("set-cookie"))[1];
}

async function main() {
  const tokens = {
    member: await login(process.env.FT_MEMBER_EMAIL, process.env.FT_MEMBER_PASS),
    admin: await login(process.env.FT_ADMIN_EMAIL, process.env.FT_ADMIN_PASS)
  };
  const browser = spawn(EDGE, ["--headless=new", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile,
    "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });
  try {
    let target;
    for (let i = 0; i < 40 && !target; i++) {
      await sleep(250);
      try {
        target = (await (await fetch("http://127.0.0.1:" + PORT + "/json/list")).json()).find((t) => t.type === "page");
      } catch (e) { /* browser belum siap */ }
    }
    if (!target) throw new Error("Browser tidak bisa dibuka.");

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    let id = 0;
    const pending = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, (msg) => (msg.error ? reject(new Error(method + ": " + msg.error.message)) : resolve(msg.result)));
      ws.send(JSON.stringify({ id: n, method: method, params: params }));
    });

    await send("Page.enable");
    await send("Network.enable");
    await send("Emulation.setEmulatedMedia", { features: [
      { name: "prefers-color-scheme", value: "light" },
      { name: "prefers-reduced-motion", value: "reduce" }
    ] });

    for (const s of shots) {
      await send("Network.clearBrowserCookies");
      if (s.as) await send("Network.setCookie", { name: "ft_session", value: tokens[s.as], url: BASE, httpOnly: true });
      await send("Emulation.setDeviceMetricsOverride", {
        width: s.mobile ? 390 : 1440, height: s.mobile ? 844 : 900,
        deviceScaleFactor: s.mobile ? 2 : 1, mobile: !!s.mobile
      });
      await send("Page.navigate", { url: BASE + s.url });
      await sleep(3000);
      if (s.script) {
        await send("Runtime.evaluate", { expression: s.script });
        await sleep(500);
      }
      const shot = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(OUT, s.file), Buffer.from(shot.data, "base64"));
      console.log("Tersimpan:", s.file);
    }
    ws.close();
  } finally {
    browser.kill();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
