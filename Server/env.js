"use strict";

/* Pembaca file .env sederhana (tanpa paket tambahan).
   Variabel yang sudah ada di environment tidak ditimpa. */
const fs = require("node:fs");

function load(filePath) {
  let text;
  try {
    text = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    return; /* file .env tidak wajib ada */
  }

  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }
    const index = trimmed.indexOf("=");
    if (index === -1) {
      return;
    }
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (/^(".*"|'.*')$/.test(value)) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  });
}

module.exports = { load };
