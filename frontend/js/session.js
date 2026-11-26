
import { getSesi } from "./tps-data.js";
import { firebaseConfig } from "./firebase-config.js";

const KEY_SESI = "smarttps_sesi";
const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.12.2";

export function requireLogin() {
  if (getSesi()) return true;

  window.location.replace("index.html");
  return false;
}

export async function tampilkanUser() {
  const sesi = getSesi();
  if (!sesi) return;

  const namaDefault = "Petugas TPS";
  const emailDefault = sesi.email || "-";

  function tampilkanIdentitas(nama, email) {
    const namaFinal = nama || namaDefault;
    const emailFinal = email || emailDefault;

    // Nama pada semua halaman
    document.querySelectorAll(".user-name, #userName, #userNama")
      .forEach(el => el.textContent = namaFinal);

    // Email pada semua halaman
    document.querySelectorAll(".user-email, #userEmail")
      .forEach(el => el.textContent = emailFinal);

    // Inisial avatar otomatis dari nama
    const inisial = namaFinal
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(kata => kata[0].toUpperCase())
      .join("");

    document.querySelectorAll(".user-avatar")
      .forEach(el => el.textContent = inisial);
  }

  // Tampilkan sementara dari sesi
  tampilkanIdentitas(sesi.nama, sesi.email);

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

    const user = auth.currentUser || await new Promise(resolve => {
      const unsubscribe = onAuthStateChanged(auth, pengguna => {
        unsubscribe();
        resolve(pengguna);
      });
    });

    if (!user) return;

    const snapshot = await get(ref(db, `profil/${user.uid}`));
    const data = snapshot.val();

    tampilkanIdentitas(
      data?.nama || user.displayName || sesi.nama,
      data?.email || user.email || sesi.email
    );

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
