/* FinTrack - Pembuat wireframe low-fidelity (SVG).
   Jalankan: node docs/wireframe/buat-wireframe.js
   Hasil: assets/img/wireframe-*.svg (dirujuk dari docs/perancangan.md bagian 6).
   Wireframe sengaja hitam-putih: fokus pada tata letak dan isi, bukan warna. */
"use strict";
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(__dirname, "../../assets/img");
const W = 1280;
const H = 820;
const C = {
  bg: "#f4f4f5", panel: "#ffffff", line: "#52525b", soft: "#a1a1aa", fill: "#e4e4e7",
  dark: "#3f3f46", text: "#18181b", muted: "#71717a", note: "#2563eb", warn: "#fef3c7"
};
const FONT = "font-family=\"Arial, Helvetica, sans-serif\"";

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/* ---------- Elemen dasar ---------- */
const text = (x, y, s, o = {}) =>
  `<text x="${x}" y="${y}" ${FONT} font-size="${o.size || 14}" font-weight="${o.weight || 400}" fill="${o.color || C.text}"` +
  `${o.anchor ? ` text-anchor="${o.anchor}"` : ""}${o.italic ? " font-style=\"italic\"" : ""}>${esc(s)}</text>`;
const rect = (x, y, w, h, o = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r === undefined ? 8 : o.r}" fill="${o.fill || C.panel}" ` +
  `stroke="${o.stroke || C.line}" stroke-width="${o.sw || 1.5}"${o.dash ? " stroke-dasharray=\"6 4\"" : ""}/>`;
const bar = (x, y, w, h = 10) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${C.fill}"/>`;
const line = (x1, y1, x2, y2, o = {}) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.color || C.soft}" stroke-width="${o.sw || 1}"${o.dash ? " stroke-dasharray=\"5 4\"" : ""}/>`;
const circle = (cx, cy, r, o = {}) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${o.fill || "none"}" stroke="${o.stroke || C.line}" stroke-width="${o.sw || 1.5}"/>`;

function button(x, y, w, label, primary) {
  return rect(x, y, w, 36, { fill: primary ? C.dark : C.panel, r: 8 }) +
    text(x + w / 2, y + 23, label, { anchor: "middle", size: 13, weight: 600, color: primary ? "#ffffff" : C.text });
}
function input(x, y, w, label, placeholder) {
  return (label ? text(x, y - 8, label, { size: 13, weight: 600 }) : "") +
    rect(x, y, w, 38, { r: 6 }) + (placeholder ? text(x + 12, y + 24, placeholder, { size: 13, color: C.soft }) : "");
}
function select(x, y, w, label, value) {
  return input(x, y, w, label, value) + text(x + w - 22, y + 25, "▾", { size: 14, color: C.muted });
}
function segmented(x, y, items, active) {
  let out = "";
  let cx = x;
  items.forEach((item, i) => {
    const w = item.length * 8 + 28;
    out += rect(cx, y, w, 34, { r: 6, fill: i === active ? C.dark : C.panel }) +
      text(cx + w / 2, y + 22, item, { anchor: "middle", size: 13, color: i === active ? "#fff" : C.text });
    cx += w + 6;
  });
  return out;
}
function badge(x, y, label) {
  const w = label.length * 7 + 18;
  return rect(x, y - 14, w, 20, { r: 10, fill: C.fill, stroke: C.soft, sw: 1 }) +
    text(x + w / 2, y, label, { anchor: "middle", size: 11, color: C.dark });
}
function iconBtn(x, y, glyph) {
  return rect(x, y, 30, 30, { r: 6 }) + text(x + 15, y + 20, glyph, { anchor: "middle", size: 13 });
}
/* Kotak bersilang = tempat gambar/grafik */
function placeholder(x, y, w, h, label) {
  return rect(x, y, w, h, { fill: "#fafafa", stroke: C.soft, dash: true, r: 6 }) +
    line(x, y, x + w, y + h) + line(x + w, y, x, y + h) +
    text(x + w / 2, y + h / 2 + 5, label, { anchor: "middle", size: 13, color: C.muted, italic: true });
}
function note(x, y, s) {
  return text(x, y, "※ " + s, { size: 12, color: C.note, italic: true });
}
function card(x, y, w, h, title) {
  return rect(x, y, w, h, { r: 12 }) + (title ? text(x + 20, y + 32, title, { size: 15, weight: 700 }) : "");
}
function table(x, y, w, cols, rows, opts = {}) {
  /* cols: [{label, w}] lebar relatif; rows: array of array teks atau "~" untuk garis isi */
  const total = cols.reduce((s, c) => s + c.w, 0);
  const xs = [];
  let cx = x;
  cols.forEach((c) => { xs.push(cx); cx += (c.w / total) * w; });
  let out = line(x, y + 36, x + w, y + 36, { color: C.line });
  cols.forEach((c, i) => { out += text(xs[i] + 8, y + 24, c.label, { size: 12, weight: 700, color: C.muted }); });
  rows.forEach((row, r) => {
    const ry = y + 36 + r * 44;
    row.forEach((cell, i) => {
      const cw = (cols[i].w / total) * w;
      if (cell === "~") {
        out += bar(xs[i] + 8, ry + 17, Math.max(30, cw * 0.6));
      } else if (cell === "[aksi]") {
        out += iconBtn(xs[i] + cw - 74, ry + 7, "✎") + iconBtn(xs[i] + cw - 38, ry + 7, "🗑");
      } else if (typeof cell === "object") {
        out += cell.html(xs[i] + 8, ry + 27, cw);
      } else {
        out += text(xs[i] + 8, ry + 27, cell, { size: 13 });
      }
    });
    out += line(x, ry + 44, x + w, ry + 44, { color: C.fill });
  });
  if (opts.footer) {
    out += text(x + 8, y + 36 + rows.length * 44 + 28, opts.footer, { size: 12, color: C.muted });
  }
  return out;
}
const cellBadge = (label) => ({ html: (x, y) => badge(x, y - 4, label) });
const cellButtons = (labels) => ({
  html: (x, y, w) => {
    let out = "";
    let bx = x + w - 16;
    labels.slice().reverse().forEach((l, i) => {
      const bw = l.length * 7 + 22;
      bx -= bw;
      out += rect(bx, y - 21, bw, 28, { r: 6, fill: i === labels.length - 1 && labels.length > 1 ? C.panel : C.panel }) +
        text(bx + bw / 2, y - 3, l, { anchor: "middle", size: 12, weight: 600 });
      bx -= 6;
    });
    return out;
  }
});

/* ---------- Kerangka aplikasi ---------- */
const MEMBER_MENU = ["Dashboard", "Transaksi ▾", "   Daftar transaksi", "   Tambah transaksi", "   Pindah dana",
  "Laporan", "Data master", "Pengamat", "Keluar"];
const ADMIN_MENU = ["Ringkasan sistem", "Kelola pengguna", "Kategori bawaan", "Keluar"];

function svgDoc(title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">\n` +
    `<title>${esc(title)}</title>\n<rect width="${W}" height="${H}" fill="${C.bg}"/>\n${body}\n</svg>\n`;
}

function sidebar(menu, active, opts = {}) {
  let out = rect(16, 16, 232, H - 32, { r: 14 });
  out += rect(32, 36, 36, 36, { r: 8, fill: C.fill });
  out += text(80, 52, "FinTrack", { size: 17, weight: 700 }) + text(80, 68, opts.tagline || "Keuangan pribadi", { size: 11, color: C.muted });
  menu.forEach((item, i) => {
    const y = 104 + i * 40;
    const sub = item.startsWith("   ");
    if (i === active) {
      out += rect(28, y - 4, 208, 34, { r: 8, fill: C.dark, stroke: C.dark });
    }
    if (!sub) {
      out += rect(40, y + 6, 14, 14, { r: 3, fill: i === active ? "#fff" : C.fill, stroke: i === active ? "#fff" : C.soft, sw: 1 });
    }
    out += text(sub ? 70 : 64, y + 18, item.trim(), { size: 14, color: i === active ? "#fff" : C.text, weight: i === active ? 700 : 400 });
  });
  out += rect(28, H - 116, 208, 60, { r: 10, fill: "#fafafa" }) + circle(56, H - 86, 16, { fill: C.fill }) +
    text(80, H - 90, opts.user || "Nama Pengguna", { size: 13, weight: 700 }) + text(80, H - 72, opts.email || "nama@email.com", { size: 11, color: C.muted });
  out += text(36, H - 34, "Ganti kata sandi", { size: 12, color: C.note });
  return out;
}

function header(opts = {}) {
  let out = rect(264, 16, W - 280, 60, { r: 14 });
  out += rect(280, 30, 32, 32, { r: 8 }) + text(296, 51, "≡", { anchor: "middle", size: 16 });
  if (opts.admin) {
    out += text(328, 52, "🛡 Panel admin", { size: 15, weight: 700 });
  } else {
    out += rect(328, 30, 380, 32, { r: 8 }) + text(344, 51, "🔍  Cari transaksi atau kategori...", { size: 13, color: C.soft });
  }
  let x = W - 40;
  out += circle(x - 16, 46, 16, { fill: C.fill });
  x -= 44;
  if (!opts.admin && !opts.noCta) {
    out += button(x - 160, 28, 160, "+ Tambah transaksi", true);
    x -= 172;
  }
  if (opts.context) {
    out += select(x - 190, 27, 190, "", opts.context);
  }
  return out;
}

function pageHead(crumb, title, desc, action) {
  let out = text(272, 108, crumb, { size: 12, color: C.muted });
  out += text(272, 140, title, { size: 24, weight: 700 });
  if (desc) {
    out += text(272, 164, desc, { size: 13, color: C.muted });
  }
  if (action) {
    out += button(W - 32 - action.w, 120, action.w, action.label, true);
  }
  return out;
}

function memberPage(title, active, body, opts = {}) {
  return svgDoc(title, sidebar(MEMBER_MENU, active, opts) + header(opts) + body);
}
function adminPage(title, active, body) {
  return svgDoc(title, sidebar(ADMIN_MENU, active, { tagline: "Panel admin", user: "Admin FinTrack", email: "admin@mail.com" }) +
    header({ admin: true }) + body);
}

/* ---------- Halaman ---------- */
const pages = {};
const L = 272;              /* tepi kiri konten */
const R = W - 32;           /* tepi kanan konten */
const CW = R - L;           /* lebar konten */

pages["login"] = svgDoc("Wireframe Login",
  rect(440, 110, 400, 560, { r: 16 }) +
  rect(610, 140, 60, 60, { r: 14, fill: C.fill }) +
  text(640, 236, "Masuk ke FinTrack", { anchor: "middle", size: 22, weight: 700 }) +
  text(640, 260, "Catat dan pantau keuanganmu", { anchor: "middle", size: 13, color: C.muted }) +
  input(480, 310, 320, "Alamat email", "nama@email.com") +
  input(480, 390, 320, "Kata sandi", "••••••••") +
  rect(480, 446, 320, 34, { r: 6, fill: "#fee2e2", stroke: "#f87171", dash: true }) +
  text(640, 468, "Pesan galat: Email atau kata sandi salah.", { anchor: "middle", size: 12, color: "#b91c1c" }) +
  button(480, 500, 320, "Masuk", true) +
  text(640, 570, "Belum punya akun? Daftar sekarang", { anchor: "middle", size: 13, color: C.note }) +
  note(880, 330, "Satu halaman login untuk semua aktor.") +
  note(880, 352, "Admin diarahkan ke Ringkasan sistem,") +
  note(880, 374, "Pengguna/Pengamat ke Dashboard.") +
  note(880, 466, "Muncul hanya bila login gagal.")
);

pages["registrasi"] = svgDoc("Wireframe Registrasi",
  rect(440, 40, 400, 740, { r: 16 }) +
  text(640, 96, "Buat akun FinTrack", { anchor: "middle", size: 22, weight: 700 }) +
  input(480, 150, 320, "Nama lengkap", "Nama Anda") +
  input(480, 230, 320, "Alamat email", "nama@email.com") +
  input(480, 310, 320, "Kata sandi", "Minimal 8 karakter, huruf dan angka") +
  input(480, 390, 320, "Ulangi kata sandi", "") +
  rect(480, 452, 320, 1, { r: 0, stroke: C.fill }) +
  input(480, 500, 320, "Kode undangan (opsional)", "Contoh: K7M2-QX9P") +
  text(480, 556, "Isi bila ingin langsung menjadi Pengamat.", { size: 12, color: C.muted }) +
  button(480, 590, 320, "Daftar", true) +
  text(640, 660, "Sudah punya akun? Masuk", { anchor: "middle", size: 13, color: C.note }) +
  note(880, 520, "Kode undangan dari Pengguna lain.") +
  note(880, 542, "Bisa terisi otomatis lewat tautan ?kode=...") +
  note(880, 564, "Kode salah = akun tidak dibuat.") +
  note(880, 170, "Akun baru otomatis mendapat kategori") +
  note(880, 192, "bawaan dan dompet \"Dompet tunai\".")
);

function statCards(y, items) {
  const w = (CW - 32) / 3;
  return items.map((it, i) => card(L + i * (w + 16), y, w, 110, it[0]) +
    text(L + i * (w + 16) + 20, y + 72, it[1], { size: 24, weight: 700 }) +
    text(L + i * (w + 16) + 20, y + 96, it[2], { size: 12, color: C.muted })).join("");
}

function dashboardBody(y0) {
  let out = statCards(y0, [["Total saldo", "Rp 12.450.000", "Semua dompet"], ["Pemasukan bulan ini", "Rp 6.000.000", "▲ dibanding bulan lalu"], ["Pengeluaran bulan ini", "Rp 2.350.000", "▼ dibanding bulan lalu"]]);
  const wy = y0 + 130;
  out += text(L, wy + 18, "Saldo per dompet", { size: 15, weight: 700 }) + text(R, wy + 18, "Pindah dana   Kelola dompet", { size: 12, color: C.note, anchor: "end" });
  for (let i = 0; i < 3; i++) {
    out += card(L + i * 236, wy + 32, 220, 76) + text(L + i * 236 + 16, wy + 60, ["Dompet tunai", "Rekening BCA", "E-wallet"][i], { size: 13, weight: 700 }) + bar(L + i * 236 + 16, wy + 76, 120, 12);
  }
  const cy = wy + 126;
  out += card(L, cy, CW * 0.58, 230, "Tren keuangan 6 bulan") + placeholder(L + 20, cy + 48, CW * 0.58 - 40, 166, "Grafik garis: pemasukan vs pengeluaran");
  out += card(L + CW * 0.58 + 16, cy, CW * 0.42 - 16, 230, "Pengeluaran per kategori") +
    circle(L + CW * 0.58 + 110, cy + 130, 64, { sw: 18, stroke: C.fill }) +
    [0, 1, 2, 3].map((i) => bar(L + CW * 0.58 + 200, cy + 80 + i * 28, 150, 10)).join("");
  return out;
}

pages["dashboard"] = memberPage("Wireframe Dashboard", 0,
  pageHead("FinTrack / Dashboard", "Ringkasan keuangan", "Oktober 2026") + dashboardBody(184) +
  note(L, 806, "Tabel \"Transaksi terbaru\" berada di bawah grafik (gulir)."),
  { context: "Keuangan saya" });

pages["hanya-lihat"] = memberPage("Wireframe Mode Hanya lihat (Pengamat)", 0,
  rect(L, 92, CW, 52, { r: 10, fill: C.warn, stroke: "#d97706" }) +
  text(L + 18, 123, "👁  Hanya lihat – Anda sedang melihat keuangan Budi. Data ini tidak dapat diubah.", { size: 14, weight: 600 }) +
  button(R - 210, 100, 194, "Kembali ke keuangan saya", false) +
  text(L, 176, "Ringkasan keuangan", { size: 24, weight: 700 }) +
  dashboardBody(196).replace(/Pindah dana {3}Kelola dompet/, "") +
  note(L, 806, "Tombol tambah/edit/hapus disembunyikan di semua halaman; server juga menolak perubahan."),
  { context: "Budi (diamati)", noCta: true });

pages["transaksi"] = memberPage("Wireframe Daftar Transaksi", 2,
  pageHead("FinTrack / Transaksi", "Daftar transaksi", "Filter, cari, dan kelola semua transaksi.", { w: 170, label: "+ Tambah transaksi" }) +
  card(L, 184, CW, 600) +
  segmented(L + 20, 204, ["Semua", "Pemasukan", "Pengeluaran"], 0) +
  select(L + 330, 202, 160, "", "Semua kategori") + select(L + 502, 202, 150, "", "Semua dompet") +
  select(L + 664, 202, 140, "", "Oktober 2026") + input(L + 816, 202, 140, "", "🔍 Cari...") +
  table(L + 20, 260, CW - 40,
    [{ label: "Tanggal", w: 1.2 }, { label: "Kategori", w: 2 }, { label: "Dompet", w: 1.5 }, { label: "Catatan", w: 2.5 }, { label: "Jumlah", w: 1.5 }, { label: "Aksi", w: 1 }],
    Array.from({ length: 9 }, () => ["~", "~", "~", "~", "~", "[aksi]"]), { footer: "Menampilkan 1–10 dari 55 transaksi" }) +
  [0, 1, 2, 3].map((i) => rect(R - 200 + i * 44, 732, 36, 32, { r: 6, fill: i === 0 ? C.dark : C.panel })).join("") +
  note(L + 20, 806, "Klik 🗑 membuka modal konfirmasi hapus.")
);

pages["form"] = memberPage("Wireframe Form Transaksi", 3,
  pageHead("FinTrack / Transaksi / Tambah", "Tambah transaksi", "Isi data lalu simpan. Kolom bertanda wajib harus diisi.") +
  card(L, 184, 640, 600) +
  text(L + 24, 222, "Tipe", { size: 13, weight: 600 }) + segmented(L + 24, 232, ["Pengeluaran", "Pemasukan"], 0) +
  input(L + 24, 310, 290, "Jumlah (wajib)", "Rp 0") + input(L + 330, 310, 286, "Tanggal (wajib)", "dd/mm/yyyy") +
  select(L + 24, 390, 290, "Kategori (wajib)", "Pilih kategori") + select(L + 330, 390, 286, "Dompet (wajib)", "Pilih dompet") +
  input(L + 24, 470, 592, "Catatan (opsional)", "Maks. 120 karakter") +
  text(L + 24, 538, "Pesan galat tampil di bawah kolom yang salah.", { size: 12, color: "#b91c1c" }) +
  button(L + 24, 720, 120, "Batal", false) + button(L + 156, 720, 160, "Simpan transaksi", true) +
  note(L + 680, 330, "Validasi JavaScript di browser dan diulang di server:") +
  note(L + 680, 352, "jumlah > 0, tanggal tidak di masa depan,") +
  note(L + 680, 374, "kategori sesuai tipe.") +
  note(L + 680, 420, "Halaman yang sama dipakai untuk edit.") +
  note(L + 680, 442, "Tidak tersedia di mode Hanya lihat.")
);

pages["transfer"] = memberPage("Wireframe Pindah Dana", 4,
  pageHead("FinTrack / Transaksi / Pindah dana", "Pindah dana", "Pindahkan uang antar dompet, misalnya setor tunai ke bank.") +
  card(L, 184, 400, 600, "Pindah dana baru") +
  select(L + 20, 256, 360, "Dari dompet", "Dompet tunai (saldo Rp ...)") +
  select(L + 20, 336, 360, "Ke dompet", "Rekening BCA") +
  input(L + 20, 416, 360, "Jumlah", "Rp 0") +
  text(L + 20, 482, "Biaya admin", { size: 13, weight: 600 }) + segmented(L + 20, 492, ["Tanpa biaya", "Ada biaya"], 0) +
  input(L + 20, 566, 170, "Tanggal", "dd/mm/yyyy") + input(L + 206, 566, 174, "Catatan", "Opsional") +
  button(L + 20, 720, 360, "Pindahkan dana", true) +
  card(L + 416, 184, CW - 416, 600, "Riwayat pindah dana") +
  table(L + 436, 230, CW - 456,
    [{ label: "Tanggal", w: 1.2 }, { label: "Dari → Ke", w: 2.4 }, { label: "Jumlah", w: 1.4 }, { label: "Biaya", w: 1 }, { label: "Aksi", w: 0.8 }],
    Array.from({ length: 7 }, () => ["~", "~", "~", "~", { html: (x, y, w) => iconBtn(x + w - 38, y - 20, "🗑") }])) +
  note(L + 436, 760, "Biaya admin dicatat sebagai pengeluaran; jumlah yang dipindah tidak dihitung.")
);

pages["master"] = memberPage("Wireframe Data Master", 6,
  pageHead("FinTrack / Data master", "Data master", "Kelola kategori dan dompet yang dipakai di semua transaksi.", { w: 160, label: "+ Tambah kategori" }) +
  segmented(L, 184, ["Kategori", "Dompet"], 0) +
  card(L, 232, CW, 552, "Daftar kategori") + badge(L + 160, 264, "10 kategori") +
  table(L + 20, 284, CW - 40,
    [{ label: "No", w: 0.5 }, { label: "Nama kategori", w: 3 }, { label: "Tipe", w: 1.5 }, { label: "Transaksi", w: 1 }, { label: "Aksi", w: 1 }],
    Array.from({ length: 10 }, (_, i) => [String(i + 1), "~", cellBadge(i % 3 ? "Pengeluaran" : "Pemasukan"), "~", "[aksi]"]).slice(0, 10)) +
  note(L, 808, "Tambah/edit membuka modal form (nama + tipe). Tab Dompet: nama, saldo awal, saldo saat ini.")
);

pages["modal-hapus"] = svgDoc("Wireframe Modal Konfirmasi Hapus",
  sidebar(MEMBER_MENU, 2) + header() +
  pageHead("FinTrack / Transaksi", "Daftar transaksi", "") + card(L, 184, CW, 600) +
  table(L + 20, 204, CW - 40, [{ label: "Tanggal", w: 1 }, { label: "Kategori", w: 2 }, { label: "Catatan", w: 3 }, { label: "Jumlah", w: 1 }, { label: "Aksi", w: 1 }],
    Array.from({ length: 10 }, () => ["~", "~", "~", "~", "[aksi]"])) +
  `<rect width="${W}" height="${H}" fill="#18181b" opacity="0.45"/>` +
  rect(440, 250, 400, 290, { r: 16 }) +
  circle(640, 302, 26, { fill: "#fee2e2", stroke: "#f87171" }) + text(640, 310, "!", { anchor: "middle", size: 22, weight: 700, color: "#b91c1c" }) +
  text(640, 360, "Hapus data ini?", { anchor: "middle", size: 20, weight: 700 }) +
  text(640, 388, "Transaksi Makan siang Rp 35.000 akan dihapus", { anchor: "middle", size: 13, color: C.muted }) +
  text(640, 408, "dan tidak dapat dikembalikan.", { anchor: "middle", size: 13, color: C.muted }) +
  button(480, 440, 150, "Batal", false) + rect(650, 440, 150, 36, { r: 8, fill: "#b91c1c", stroke: "#b91c1c" }) +
  text(725, 463, "Hapus", { anchor: "middle", size: 13, weight: 600, color: "#fff" }) +
  text(640, 510, "Tekan Enter untuk menghapus, Esc untuk membatalkan.", { anchor: "middle", size: 11, color: C.muted }) +
  rect(440, 566, 400, 34, { r: 8, fill: "#eff6ff", stroke: C.note }) +
  text(640, 588, "※ Dialog yang sama dipakai untuk hentikan akses, nonaktifkan akun, dll.", { anchor: "middle", size: 12, color: C.note, italic: true })
);

pages["laporan"] = memberPage("Wireframe Laporan", 5,
  pageHead("FinTrack / Laporan", "Laporan", "Rekap per kategori dan per bulan.", { w: 120, label: "🖨 Cetak" }) +
  segmented(L, 184, ["Per kategori", "Per bulan"], 0) + select(L + 260, 182, 200, "", "Oktober 2026") +
  card(L, 236, CW * 0.5 - 8, 548, "Pengeluaran per kategori") +
  [0, 1, 2, 3, 4, 5, 6].map((i) => text(L + 20, 300 + i * 62, ["Makanan", "Transportasi", "Belanja", "Tagihan", "Hiburan", "Lainnya", "Biaya admin"][i], { size: 13 }) +
    bar(L + 20, 312 + i * 62, (CW * 0.5 - 48) * (0.9 - i * 0.11), 14)).join("") +
  card(L + CW * 0.5 + 8, 236, CW * 0.5 - 8, 548, "Rincian") +
  table(L + CW * 0.5 + 28, 266, CW * 0.5 - 48, [{ label: "Kategori", w: 2 }, { label: "Transaksi", w: 1 }, { label: "Jumlah", w: 1.5 }, { label: "%", w: 0.8 }],
    Array.from({ length: 9 }, () => ["~", "~", "~", "~"]), { footer: "Total pengeluaran: Rp ..." })
);

pages["pengamat"] = memberPage("Wireframe Pengamat", 7,
  pageHead("FinTrack / Pengamat", "Pengamat", "Izinkan orang lain melihat keuangan Anda, atau amati keuangan orang lain.") +
  card(L, 184, CW * 0.6 - 8, 220, "Undang pengamat") +
  text(L + 20, 236, "Kode berlaku 24 jam dan hanya bisa dipakai satu kali.", { size: 12, color: C.muted }) +
  rect(L + 20, 252, 260, 60, { r: 10, fill: "#fafafa", dash: true }) + text(L + 150, 292, "K7M2-QX9P", { anchor: "middle", size: 28, weight: 700 }) +
  text(L + 20, 334, "Berlaku sampai 2 Des 2026, 14.30", { size: 12, color: C.muted }) +
  button(L + 20, 348, 120, "Salin kode", true) + button(L + 150, 348, 140, "Buat kode baru", false) + button(L + 300, 348, 140, "Batalkan kode", false) +
  card(L + CW * 0.6 + 8, 184, CW * 0.4 - 8, 220, "Masukkan kode undangan") +
  input(L + CW * 0.6 + 28, 262, CW * 0.4 - 48, "Kode undangan", "Contoh: K7M2-QX9P") +
  button(L + CW * 0.6 + 28, 340, 170, "Mulai mengamati", true) +
  card(L, 420, CW, 176, "Pengamat saya") +
  table(L + 20, 444, CW - 40, [{ label: "Nama", w: 2 }, { label: "Email", w: 2.5 }, { label: "Sejak", w: 1.2 }, { label: "Aksi", w: 1.5 }],
    [["Ayah", "~", "~", cellButtons(["Hentikan akses"])], ["Konsultan", "~", "~", cellButtons(["Hentikan akses"])]]) +
  card(L, 612, CW, 176, "Yang saya amati") +
  table(L + 20, 636, CW - 40, [{ label: "Nama", w: 2 }, { label: "Email", w: 2.5 }, { label: "Sejak", w: 1.2 }, { label: "Aksi", w: 1.5 }],
    [["Budi", "~", "~", cellButtons(["Lihat", "Berhenti mengamati"])], ["Sari", "~", "~", cellButtons(["Lihat", "Berhenti mengamati"])]]) +
  note(L, 808, "\"Undang pengamat\" dan \"Pengamat saya\" = peran Pengguna; \"Masukkan kode\" dan \"Yang saya amati\" = peran Pengamat."),
  { context: "Keuangan saya" });

pages["admin-ringkasan"] = adminPage("Wireframe Admin - Ringkasan Sistem", 0,
  pageHead("Admin / Ringkasan sistem", "Ringkasan sistem", "Angka gabungan seluruh aplikasi. Admin tidak dapat melihat nominal atau isi keuangan pengguna.") +
  statCards(184, [["Akun pengguna", "128", "12 akun baru bulan ini"], ["Akun aktif", "124", "4 akun dinonaktifkan"], ["Hubungan pengamat", "37", "Pasangan pengguna dan pengamatnya"]]) +
  card(L, 314, CW * 0.6 - 8, 470, "Jumlah transaksi per bulan") +
  [0.5, 0.65, 0.55, 0.8, 0.7, 0.9].map((v, i) => rect(L + 40 + i * 88, 750 - 360 * v, 50, 360 * v, { r: 4, fill: C.fill })).join("") +
  line(L + 30, 752, L + CW * 0.6 - 40, 752, { color: C.line }) +
  ["Mei", "Jun", "Jul", "Agu", "Sep", "Okt"].map((m, i) => text(L + 65 + i * 88, 772, m, { anchor: "middle", size: 12, color: C.muted })).join("") +
  card(L + CW * 0.6 + 8, 314, CW * 0.4 - 8, 470, "Data aplikasi") +
  ["Total transaksi tercatat", "Kategori bawaan untuk akun baru", "Akun baru bulan ini"].map((t, i) =>
    text(L + CW * 0.6 + 28, 374 + i * 50, t, { size: 13, color: C.muted }) + bar(R - 80, 364 + i * 50, 50, 12) +
    line(L + CW * 0.6 + 28, 390 + i * 50, R - 20, 390 + i * 50, { color: C.fill })).join("") +
  note(L + CW * 0.6 + 28, 540, "Hanya banyaknya data, tanpa nominal uang.")
);

pages["admin-pengguna"] = adminPage("Wireframe Admin - Kelola Pengguna", 1,
  pageHead("Admin / Kelola pengguna", "Kelola pengguna", "Nonaktifkan akun bermasalah atau buatkan kata sandi sementara.") +
  card(L, 184, CW, 600, "Daftar akun") + badge(L + 130, 216, "128 pengguna") +
  input(L + 20, 240, 340, "", "Cari nama atau email...") + select(L + 372, 240, 180, "", "Semua status") +
  table(L + 20, 296, CW - 40,
    [{ label: "Nama", w: 1.6 }, { label: "Email", w: 2.2 }, { label: "Peran", w: 1 }, { label: "Status", w: 1 }, { label: "Terdaftar", w: 1.1 }, { label: "Aksi", w: 2.4 }],
    [["Admin FinTrack", "~", cellBadge("Admin"), cellBadge("Aktif"), "~", { html: (x, y, w) => text(x + w - 16, y, "Akun Anda", { anchor: "end", size: 12, color: C.muted }) }]]
      .concat(Array.from({ length: 8 }, (_, i) => ["~", "~", cellBadge("Pengguna"), cellBadge(i === 2 ? "Nonaktif" : "Aktif"), "~",
        cellButtons([i === 2 ? "Aktifkan" : "Nonaktifkan", "Reset kata sandi"])]))) +
  note(L + 20, 808, "Reset kata sandi menampilkan kata sandi sementara satu kali dalam modal. Akun admin tidak bisa diubah.")
);

pages["admin-kategori"] = adminPage("Wireframe Admin - Kategori Bawaan", 2,
  pageHead("Admin / Kategori bawaan", "Kategori bawaan", "Disalin ke setiap akun baru saat registrasi. Akun lama tidak berubah.", { w: 160, label: "+ Tambah kategori" }) +
  card(L, 184, CW * 0.66 - 8, 600, "Daftar kategori bawaan") +
  table(L + 20, 220, CW * 0.66 - 48,
    [{ label: "No", w: 0.5 }, { label: "Nama kategori", w: 2.6 }, { label: "Tipe", w: 1.4 }, { label: "Keterangan", w: 1.8 }, { label: "Aksi", w: 1 }],
    Array.from({ length: 10 }, (_, i) => [String(i + 1), "~", cellBadge(i < 2 || i === 8 ? "Pemasukan" : "Pengeluaran"),
      i >= 7 ? cellBadge("🔒 Dipakai aplikasi") : "", "[aksi]"])) +
  card(L + CW * 0.66 + 8, 184, CW * 0.34 - 8, 360, "Modal tambah / edit") +
  input(L + CW * 0.66 + 28, 256, CW * 0.34 - 48, "Nama kategori (wajib)", "") +
  text(L + CW * 0.66 + 28, 326, "Tipe", { size: 13, weight: 600 }) + segmented(L + CW * 0.66 + 28, 336, ["Pengeluaran", "Pemasukan"], 0) +
  text(L + CW * 0.66 + 28, 404, "Warna", { size: 13, weight: 600 }) + rect(L + CW * 0.66 + 28, 414, 60, 36, { r: 6, fill: C.fill }) +
  button(L + CW * 0.66 + 28, 480, 90, "Batal", false) + button(L + CW * 0.66 + 128, 480, 90, "Simpan", true) +
  note(L + CW * 0.66 + 8, 580, "Kategori 🔒 tidak bisa diubah/dihapus") +
  note(L + CW * 0.66 + 8, 602, "karena dipakai aplikasi.")
);

fs.mkdirSync(OUT, { recursive: true });
Object.keys(pages).forEach((name) => {
  fs.writeFileSync(path.join(OUT, "wireframe-" + name + ".svg"), pages[name]);
  console.log("ditulis wireframe-" + name + ".svg");
});
