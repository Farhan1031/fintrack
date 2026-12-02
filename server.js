"use strict";

/* Titik masuk server FinTrack.
   Jalankan dengan: npm start  (lalu buka http://localhost:3000) */
const http = require("node:http");
const path = require("node:path");
const { load } = require("./server/env");

load(path.join(__dirname, ".env"));

const { createApp } = require("./server/app");
const { createRepo } = require("./server/repo");

const config = {
  server: process.env.DB_SERVER || "localhost",
  port: Number(process.env.DB_PORT || 1433),
  database: process.env.DB_NAME || "fintrack",
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  options: { encrypt: true, trustServerCertificate: true },
  pool: { max: 5, idleTimeoutMillis: 30000 }
};

if (!config.user || !config.password) {
  console.error("DB_USER dan DB_PASSWORD belum diisi. Salin .env.example menjadi .env lalu isi nilainya.");
  process.exit(1);
}

const repo = createRepo(config);
const port = Number(process.env.PORT || 3000);

/* Hanya menerima koneksi dari komputer ini (127.0.0.1). Cookie sesi dikirim lewat HTTP biasa,
   jadi jangan dibuka ke jaringan lain tanpa HTTPS. */
const server = http.createServer(createApp(repo));

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.log("Port " + port + " sudah dipakai. FinTrack kemungkinan sudah berjalan, jadi server kedua tidak dijalankan.");
    process.exit(0);
  }
  throw error;
});

server.listen(port, "127.0.0.1", () => {
  console.log("FinTrack berjalan di http://localhost:" + port);
});

repo.ping().then(
  () => console.log("Terhubung ke SQL Server (" + config.server + ":" + config.port + ", database " + config.database + ")."),
  (error) => {
    console.error("Gagal terhubung ke SQL Server: " + error.message);
    console.error("Periksa: service SQL Server berjalan, TCP/IP aktif di port " + config.port +
      ", mode autentikasi 'SQL Server and Windows', serta DB_USER/DB_PASSWORD di file .env.");
  }
);
