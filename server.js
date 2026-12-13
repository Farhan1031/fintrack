"use strict";

/* Titik masuk server FinTrack.
   Jalankan dengan: npm start  (lalu buka http://localhost:3000) */
const http = require("node:http");
const path = require("node:path");
const { load } = require("./Server/env");

load(path.join(__dirname, ".env"));

const { createApp } = require("./Server/app");
const { createRepo } = require("./Server/repo");

const config = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || "fintrack",
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD
};

if (!config.user || !config.password) {
  console.error("DB_USER dan DB_PASSWORD belum diisi. Salin .env.example menjadi .env lalu isi nilainya.");
  process.exit(1);
}

const repo = createRepo(config);
const port = Number(process.env.PORT || 3000);

/* Secara bawaan hanya menerima koneksi dari komputer ini (127.0.0.1).
   Di hosting, alamatnya diberikan penyedia lewat variabel IP (alwaysdata) atau HOST.
   Bila dibuka ke jaringan lain, pakai HTTPS dan isi COOKIE_SECURE=true. */
const listenHost = process.env.IP || process.env.HOST || "127.0.0.1";
const server = http.createServer(createApp(repo));

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.log("Port " + port + " sudah dipakai. FinTrack kemungkinan sudah berjalan, jadi server kedua tidak dijalankan.");
    process.exit(0);
  }
  throw error;
});

server.listen(port, listenHost, () => {
  console.log("FinTrack berjalan di http://localhost:" + port + " (alamat " + listenHost + ")");
});

repo.ping().then(
  () => console.log("Terhubung ke MySQL (" + config.host + ":" + config.port + ", database " + config.database + ")."),
  (error) => {
    console.error("Gagal terhubung ke MySQL: " + error.message);
    console.error("Periksa: service MariaDB/MySQL berjalan di port " + config.port +
      ", database " + config.database + " sudah dibuat, serta DB_USER/DB_PASSWORD di file .env.");
  }
);
