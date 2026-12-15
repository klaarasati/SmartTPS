
import { mulai } from "./session.js";

// ---------- ELEMEN HALAMAN ----------

const $ = id => document.getElementById(id);

// ---------- TANGGAL ----------

function tampilkanTanggal() {
  const tanggal = $("todayDate");

  if (!tanggal) return;

  tanggal.textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta"
  });
}

// ---------- INIT ----------

function init() {
  tampilkanTanggal();
}

// Tetap menggunakan sistem autentikasi SmartTPS.
mulai(init);
