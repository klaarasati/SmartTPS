// ===== session.js — cek login, tampilkan user, dan keluar =====
import { getSesi } from "./tps-data.js";
import { firebaseConfig } from "./firebase-config.js";

const KEY_SESI = "smarttps_sesi";
const KEY_IDENTITAS = "smarttps_identitas_"; // BARU: ditambah email, dipakai sebagai cache nama
const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.12.2";

export function requireLogin() {
  if (getSesi()) return true;

  window.location.replace("index.html");
  return false;
}

// ---------- BARU: cache nama ----------
function bacaCache(email) {
  try {
    return JSON.parse(localStorage.getItem(KEY_IDENTITAS + email)) || {};
  } catch {
    return {};
  }
}

function simpanCache(email, nama) {
  try {
    localStorage.setItem(KEY_IDENTITAS + email, JSON.stringify({ nama }));
  } catch {}
}

function simpanNamaDiSesi(nama) {
  const penyimpan = localStorage.getItem(KEY_SESI)
    ? localStorage
    : sessionStorage.getItem(KEY_SESI)
      ? sessionStorage
      : null;
  if (!penyimpan) return;

  try {
    const sesi = JSON.parse(penyimpan.getItem(KEY_SESI));
    sesi.nama = nama;
    penyimpan.setItem(KEY_SESI, JSON.stringify(sesi));
  } catch {}
}

// Dipanggil dari profil.js setelah nama diubah, supaya halaman lain langsung ikut
export function perbaruiIdentitasTersimpan(email, nama) {
  simpanCache(email, nama);
  simpanNamaDiSesi(nama);
}

// BARU: aturan inisial sama persis dengan profil.js
function ambilInisial(nama) {
  const kata = nama.trim().split(/\s+/).filter(Boolean);

  if (kata.length === 0) return "PT";
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase();
  return (kata[0][0] + kata[1][0]).toUpperCase();
}

function tampilkanIdentitas(nama, email) {
  const namaFinal = nama || "Petugas TPS";
  const emailFinal = email || "-";

  document.querySelectorAll(".user-name, #userName, #userNama")
    .forEach((el) => (el.textContent = namaFinal));

  document.querySelectorAll(".user-email, #userEmail")
    .forEach((el) => (el.textContent = emailFinal));

  const inisial = ambilInisial(namaFinal);
  document.querySelectorAll(".user-avatar")
    .forEach((el) => (el.textContent = inisial));
  
  document.documentElement.classList.add("identitas-siap");
}

export async function tampilkanUser() {
  const sesi = getSesi();
  if (!sesi) return;

  const email = sesi.email || "";

  // BARU: tampil seketika dari sesi atau cache, tanpa menunggu Firebase
  const namaAwal = sesi.nama || bacaCache(email).nama || "";
  tampilkanIdentitas(namaAwal, email);

  // Segarkan dari Firebase di belakang layar
  try {
    const { initializeApp, getApps } =
      await import(`${FIREBASE_SDK}/firebase-app.js`);

    const { getAuth, onAuthStateChanged } =
      await import(`${FIREBASE_SDK}/firebase-auth.js`);

    const { getDatabase, ref, get } =
      await import(`${FIREBASE_SDK}/firebase-database.js`);

    const app = getApps().length
      ? getApps()[0]
      : initializeApp(firebaseConfig);

    const auth = getAuth(app);
    const db = getDatabase(app);

    const user = auth.currentUser || await new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, (pengguna) => {
        unsubscribe();
        resolve(pengguna);
      });
    });

    if (!user) return;

    const snapshot = await get(ref(db, `profil/${user.uid}`));
    const data = snapshot.val();

    const namaBaru = data?.nama || user.displayName || sesi.nama;

    tampilkanIdentitas(namaBaru, data?.email || user.email || sesi.email);

    // BARU: simpan supaya halaman berikutnya langsung benar
    if (namaBaru) {
      simpanCache(email, namaBaru);
      simpanNamaDiSesi(namaBaru);
    }
  } catch (error) {
    console.error("Gagal memuat identitas petugas:", error);
  }
}

export async function logout() {
  const sesi = getSesi();

  try {
    if (sesi?.mode === "firebase") {
      const { initializeApp, getApps } =
        await import(`${FIREBASE_SDK}/firebase-app.js`);

      const { getAuth, signOut } =
        await import(`${FIREBASE_SDK}/firebase-auth.js`);

      const app = getApps().length
        ? getApps()[0]
        : initializeApp(firebaseConfig);

      const auth = getAuth(app);

      await signOut(auth);
    }
  } catch (error) {
    console.error("Gagal mengakhiri sesi Firebase:", error);
  } finally {
    localStorage.removeItem(KEY_SESI);
    sessionStorage.removeItem(KEY_SESI);

    window.location.replace("index.html");
  }
}

export function mulai(init) {
  if (!requireLogin()) return;

  tampilkanUser();

  ["btnLogout", "btnLogoutProfil"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", logout);
  });

  init();
}