// ===== session.js — cek login, tampilkan user, dan keluar =====
import { getSesi } from "./tps-data.js";

const KEY_SESI = "smarttps_sesi"; // sama dengan yang ditulis auth.js

// Panggil di halaman yang butuh login. Mengembalikan true bila sudah login.
export function requireLogin() {
  if (getSesi()) return true;
  window.location.replace("index.html");
  return false;
}

export function tampilkanUser() {
  const sesi = getSesi();
  const el = document.getElementById("userEmail");
  if (sesi?.email && el) el.textContent = sesi.email;
}

export function logout() {
  // TODO Firebase: panggil signOut(auth) bila sesi.mode === "firebase"
  localStorage.removeItem(KEY_SESI);
  sessionStorage.removeItem(KEY_SESI);
  window.location.href = "index.html";
}

// Pintu masuk satu baris untuk tiap halaman:
// cek login → isi email → pasang tombol Keluar → jalankan fungsi awal halaman
export function mulai(init) {
  if (!requireLogin()) return;
  tampilkanUser();
  document.getElementById("btnLogout")?.addEventListener("click", logout);
  init();
}