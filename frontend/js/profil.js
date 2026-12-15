
import {
    mulai,
    logout,
    perbaruiIdentitasTersimpan
} from "./session.js";

import {
    firebaseConfig,
    isFirebaseConfigured
} from "./firebase-config.js";

const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.12.2";
const KEY_SESI = "smarttps_sesi";

const API_BASE_URL =
    "https://smarttps-backend.aisyahnurulwafa2.workers.dev";

const toast = document.getElementById("pfToast");

let auth = null;
let firebaseUser = null;
let db = null;

let getDatabaseRef = null;
let getDataFirebase = null;
let updateDataFirebase = null;

// Elemen Telegram
const telegramStatus = document.getElementById("telegramStatus");
const telegramDescription = document.getElementById("telegramDescription");
const btnTelegramConnect = document.getElementById("btnTelegramConnect");

// ===== 1. Tanggal header =====

const todayDate = document.getElementById("todayDate");

if (todayDate) {
    todayDate.textContent = new Date().toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

// ===== 2. Toast =====

let toastTimer;

function showToast(pesan, isError = false) {
    if (!toast) return;

    toast.textContent = pesan;
    toast.classList.toggle("error", isError);
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

// ===== 3. Firebase =====

async function siapkanFirebase() {
    if (!isFirebaseConfigured) return;

    const { initializeApp, getApps } = await import(
        `${FIREBASE_SDK}/firebase-app.js`
    );

    const {
        getAuth,
        onAuthStateChanged,
    } = await import(`${FIREBASE_SDK}/firebase-auth.js`);

    const {
        getDatabase,
        ref,
        get,
        update,
    } = await import(`${FIREBASE_SDK}/firebase-database.js`);

    const app = getApps().length
        ? getApps()[0]
        : initializeApp(firebaseConfig);

    auth = getAuth(app);
    db = getDatabase(app);

    getDatabaseRef = ref;
    getDataFirebase = get;
    updateDataFirebase = update;

    firebaseUser = await new Promise((resolve) => {
        let unsubscribe = null;

        unsubscribe = onAuthStateChanged(auth, (user) => {
            if (unsubscribe) unsubscribe();
            resolve(user);
        });
    });
}

// ===== 4. Penyimpanan profil lokal =====

function ambilProfilLokal(email) {
    try {
        return JSON.parse(
            localStorage.getItem(`smarttps_profil_${email}`) || "{}"
        );
    } catch {
        return {};
    }
}

function simpanProfilLokal(email, data) {
    localStorage.setItem(
        `smarttps_profil_${email}`,
        JSON.stringify(data)
    );
}

// ===== 5. Sesi =====

function ambilSesi() {
    try {
        return JSON.parse(
            localStorage.getItem(KEY_SESI) ||
            sessionStorage.getItem(KEY_SESI) ||
            "{}"
        );
    } catch {
        return {};
    }
}

function simpanNamaSesi(nama) {
    const sesi = ambilSesi();
    sesi.nama = nama;

    if (localStorage.getItem(KEY_SESI)) {
        localStorage.setItem(KEY_SESI, JSON.stringify(sesi));
    } else if (sessionStorage.getItem(KEY_SESI)) {
        sessionStorage.setItem(KEY_SESI, JSON.stringify(sesi));
    }
}

// ===== 6. Inisial avatar =====

function ambilInisial(nama) {
    const kata = nama.trim().split(/\s+/).filter(Boolean);

    if (kata.length === 0) return "PT";

    if (kata.length === 1) {
        return kata[0].slice(0, 2).toUpperCase();
    }

    return (kata[0][0] + kata[1][0]).toUpperCase();
}

function perbaruiAvatar(nama) {
    const inisial = ambilInisial(nama);

    document.querySelectorAll(".user-avatar").forEach((el) => {
        el.textContent = inisial;
    });

    const bigAvatar = document.getElementById("bigAvatar");

    if (bigAvatar) {
        bigAvatar.textContent = inisial;
    }
}

// ===== 7. Format waktu login =====

function formatWaktuLogin(waktu) {
    if (!waktu) return "Belum tersedia";

    const tanggal = new Date(waktu);

    if (Number.isNaN(tanggal.getTime())) {
        return "Belum tersedia";
    }

    return tanggal.toLocaleString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
    }) + " WIB";
}

// ===== 8. Error validasi =====

function setError(inputId, errId, pesan) {
    const errorEl = document.getElementById(errId);
    const inputEl = document.getElementById(inputId);

    if (errorEl) errorEl.textContent = pesan;

    if (inputEl) {
        inputEl.classList.toggle("pf-invalid", pesan !== "");
    }
}

// ===== 9. Tampilkan profil =====

async function muatProfil() {
    await siapkanFirebase();

    const sesi = ambilSesi();
    const email = firebaseUser?.email || sesi.email || "";

    const profilLokal = ambilProfilLokal(email);
    let dataFirebase = {};

    // Ambil profil dari Firebase
    if (firebaseUser && db) {
        const snapshot = await getDataFirebase(
            getDatabaseRef(db, `profil/${firebaseUser.uid}`)
        );

        if (snapshot.exists()) {
            dataFirebase = snapshot.val();
        }
    }

    // Tentukan nama pengguna
    const nama =
        dataFirebase.nama ||
        firebaseUser?.displayName ||
        sesi.nama ||
        profilLokal.nama ||
        email.split("@")[0] ||
        "Petugas";

    // Isi form informasi akun
    document.getElementById("inputNama").value = nama;
    document.getElementById("inputEmail").value = email;

    // Isi kartu profil
    document.getElementById("profileName").textContent = nama;
    document.getElementById("profileEmail").textContent = email;

    // Isi informasi sidebar
    document.getElementById("userName").textContent = nama;
    document.getElementById("userEmail").textContent = email;

    // Avatar
    perbaruiAvatar(nama);

    // Waktu login
    const waktuLogin =
        firebaseUser?.metadata?.lastSignInTime ||
        (sesi.waktu ? new Date(sesi.waktu) : null);

    document.getElementById("lastLogin").textContent =
        formatWaktuLogin(waktuLogin);
}

// ===== 10. API Telegram =====

async function requestTelegram(path, method = "GET") {
    if (!firebaseUser) {
        throw new Error(
            "Koneksi Telegram hanya tersedia untuk akun Firebase."
        );
    }

    const idToken = await firebaseUser.getIdToken();

    const response = await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${idToken}`,
            "Content-Type": "application/json",
        },
    });

    let hasil;

    try {
        hasil = await response.json();
    } catch {
        throw new Error("Respons backend tidak valid.");
    }

    if (!response.ok || !hasil.success) {
        throw new Error(
            hasil.message || `Permintaan gagal (${response.status}).`
        );
    }

    return hasil;
}

// ===== 11. Tampilan status Telegram =====


function aturStatusTelegram(status, deskripsi, jenis = "") {
    if (!telegramStatus) return;

    telegramStatus.className = "pf-telegram-status";

    if (jenis) {
        telegramStatus.classList.add(jenis);
    }

    telegramStatus.replaceChildren();

    const dot = document.createElement("span");
    dot.className = "pf-status-dot";

    telegramStatus.appendChild(dot);
    telegramStatus.appendChild(document.createTextNode(status));

    // Deskripsi hanya diperbarui jika elemennya tersedia.
    if (telegramDescription) {
        telegramDescription.textContent = deskripsi;
    }
}

function aturTombolTelegram(teks, disabled) {
    if (!btnTelegramConnect) return;

    btnTelegramConnect.textContent = teks;
    btnTelegramConnect.disabled = disabled;
}

// ===== 12. Periksa koneksi Telegram =====

async function periksaKoneksiTelegram() {
    if (!firebaseUser) {
        aturStatusTelegram(
            "Tidak tersedia",
            "Hubungkan Telegram memerlukan akun yang terdaftar melalui Firebase Authentication. Akun demo tidak mendukung fitur ini.",
            "error"
        );

        aturTombolTelegram("Tidak tersedia", true);
        return;
    }

    aturStatusTelegram(
        "Memeriksa koneksi...",
        "Sedang memeriksa status akun Telegram."
    );

    aturTombolTelegram("Memeriksa...", true);

    try {
        const hasil = await requestTelegram(
            "/api/telegram/link-status"
        );

        if (hasil.connected) {
            const username = hasil.telegram?.username;

            aturStatusTelegram(
                "Telegram Terhubung",
                username
                    ? `Akun Telegram @${username} sudah terhubung dengan SmartTPS.`
                    : "Akun Telegram sudah terhubung dengan SmartTPS.",
                "connected"
            );

            aturTombolTelegram("Telegram Terhubung", true);
        } else {
            aturStatusTelegram(
                "Belum Terhubung",
                "Hubungkan akun Telegram untuk menerima notifikasi SmartTPS.",
                "disconnected"
            );

            aturTombolTelegram("Hubungkan Telegram", false);
        }
    } catch (error) {
        console.error("Gagal memeriksa koneksi Telegram:", error);

        aturStatusTelegram(
            "Gagal Memeriksa",
            error.message || "Tidak dapat memeriksa koneksi Telegram.",
            "error"
        );

        aturTombolTelegram("Coba Lagi", false);
    }
}

// ===== 13. Hubungkan akun Telegram =====

async function hubungkanTelegram() {
    if (!firebaseUser) {
        showToast(
            "Fitur ini hanya tersedia untuk akun Firebase.",
            true
        );
        return;
    }

    // Buka tab kosong saat klik masih dalam interaksi pengguna.
    // Ini menghindari pemblokiran popup oleh browser.
    const tabTelegram = window.open("about:blank", "_blank");

    aturTombolTelegram("Menghubungkan...", true);

    try {
        const hasil = await requestTelegram(
            "/api/telegram/link",
            "POST"
        );

        if (!hasil.link) {
            throw new Error("Tautan Telegram tidak diterima dari backend.");
        }

        if (tabTelegram) {
            tabTelegram.location.href = hasil.link;
        } else {
            // Jika browser memblokir popup, arahkan tab saat ini.
            window.location.href = hasil.link;
            return;
        }

        aturStatusTelegram(
            "Menunggu konfirmasi Telegram",
            "Buka bot Telegram yang muncul, lalu tekan tombol Start. Tautan berlaku selama 10 menit.",
            "disconnected"
        );

        aturTombolTelegram("Menunggu konfirmasi...", true);

        showToast("Tautan Telegram berhasil dibuat.");

        // Periksa status berkala selama 2 menit.
        // Pemeriksaan berhenti lebih awal jika sudah terhubung.
        for (let percobaan = 0; percobaan < 12; percobaan++) {
            await new Promise((resolve) => setTimeout(resolve, 10000));

            const status = await requestTelegram(
                "/api/telegram/link-status"
            );

            if (status.connected) {
                const username = status.telegram?.username;

                aturStatusTelegram(
                    "Telegram Terhubung",
                    username
                        ? `Akun Telegram @${username} sudah terhubung dengan SmartTPS.`
                        : "Akun Telegram sudah berhasil terhubung dengan SmartTPS.",
                    "connected"
                );

                aturTombolTelegram("Telegram Terhubung", true);

                showToast("Akun Telegram berhasil dihubungkan.");
                return;
            }
        }

        aturStatusTelegram(
            "Belum Terhubung",
            "Belum ada konfirmasi dari Telegram. Jika tautan masih berlaku, tekan Start di bot lalu klik Coba Lagi untuk memeriksa status.",
            "disconnected"
        );

        aturTombolTelegram("Coba Lagi", false);

    } catch (error) {
        console.error("Gagal menghubungkan Telegram:", error);

        if (tabTelegram && !tabTelegram.closed) {
            tabTelegram.close();
        }

        aturStatusTelegram(
            "Gagal Menghubungkan",
            error.message || "Terjadi kesalahan saat menghubungkan Telegram.",
            "error"
        );

        aturTombolTelegram("Coba Lagi", false);

        showToast(error.message || "Gagal menghubungkan Telegram.", true);
    }
}

btnTelegramConnect?.addEventListener("click", async () => {
    // Jika sudah terhubung, tombol memang dinonaktifkan.
    // Jika status gagal diperiksa, klik akan memeriksa ulang.
    if (btnTelegramConnect.textContent === "Coba Lagi") {
        await periksaKoneksiTelegram();
        return;
    }

    await hubungkanTelegram();
});

// ===== 14. Tombol lihat password =====

document.querySelectorAll(".pf-eye").forEach((tombol) => {
    tombol.addEventListener("click", () => {
        const input = document.getElementById(tombol.dataset.target);

        if (!input) return;

        input.type = input.type === "password" ? "text" : "password";
    });
});

// ===== 15. Logout =====

document.getElementById("btnLogout")?.addEventListener("click", logout);

document.getElementById("btnLogoutProfil")?.addEventListener("click", logout);

// ===== 16. Simpan profil =====

document.getElementById("formAkun").addEventListener("submit", async (e) => {
    e.preventDefault();

    const nama = document.getElementById("inputNama").value.trim();

    setError("inputNama", "errNama", "");

    if (!nama) {
        setError(
            "inputNama",
            "errNama",
            "Nama tampilan tidak boleh kosong."
        );
        return;
    }

    const sesi = ambilSesi();
    const email = firebaseUser?.email || sesi.email || "";

    try {
        // Simpan ke Firebase
        if (firebaseUser && db) {
            const { updateProfile } = await import(
                `${FIREBASE_SDK}/firebase-auth.js`
            );

            await updateProfile(firebaseUser, {
                displayName: nama,
            });

            await updateDataFirebase(
                getDatabaseRef(db, `profil/${firebaseUser.uid}`),
                {
                    nama,
                    diperbaruiPada: new Date().toISOString(),
                }
            );
        }

        // Simpan ke lokal
        simpanProfilLokal(email, {
            nama,
        });

        // Perbarui sesi
        simpanNamaSesi(nama);
        perbaruiIdentitasTersimpan(email, nama);

        // Perbarui tampilan profil
        document.getElementById("profileName").textContent = nama;
        document.getElementById("userName").textContent = nama;

        perbaruiAvatar(nama);

        showToast("Profil berhasil diperbarui.");
    } catch (error) {
        console.error("Gagal memperbarui profil:", error);
        showToast("Gagal memperbarui profil.", true);
    }
});

// ===== 17. Ubah kata sandi =====

document.getElementById("formSandi").addEventListener("submit", async (e) => {
    e.preventDefault();

    const lama = document.getElementById("sandiLama").value;
    const baru = document.getElementById("sandiBaru").value;
    const ulang = document.getElementById("sandiUlang").value;

    setError("sandiLama", "errSandiLama", "");
    setError("sandiBaru", "errSandiBaru", "");
    setError("sandiUlang", "errSandiUlang", "");

    let valid = true;

    if (!lama) {
        setError(
            "sandiLama",
            "errSandiLama",
            "Masukkan kata sandi saat ini."
        );
        valid = false;
    }

    if (baru.length < 6) {
        setError(
            "sandiBaru",
            "errSandiBaru",
            "Kata sandi minimal 6 karakter."
        );
        valid = false;
    } else if (baru === lama) {
        setError(
            "sandiBaru",
            "errSandiBaru",
            "Kata sandi baru harus berbeda."
        );
        valid = false;
    }

    if (ulang !== baru) {
        setError(
            "sandiUlang",
            "errSandiUlang",
            "Kata sandi tidak sama."
        );
        valid = false;
    }

    if (!valid) {
        showToast("Periksa kembali isian kata sandi.", true);
        return;
    }

    if (!firebaseUser) {
        showToast(
            "Ubah password hanya tersedia untuk akun Firebase.",
            true
        );
        return;
    }

    try {
        const {
            EmailAuthProvider,
            reauthenticateWithCredential,
            updatePassword,
        } = await import(`${FIREBASE_SDK}/firebase-auth.js`);

        const credential = EmailAuthProvider.credential(
            firebaseUser.email,
            lama
        );

        await reauthenticateWithCredential(firebaseUser, credential);
        await updatePassword(firebaseUser, baru);

        e.target.reset();

        showToast("Kata sandi berhasil diubah.");
    } catch (error) {
        console.error("Gagal mengubah kata sandi:", error);

        if (
            error.code === "auth/invalid-credential" ||
            error.code === "auth/wrong-password"
        ) {
            setError(
                "sandiLama",
                "errSandiLama",
                "Kata sandi lama salah."
            );
        } else if (error.code === "auth/weak-password") {
            setError(
                "sandiBaru",
                "errSandiBaru",
                "Kata sandi terlalu lemah."
            );
        } else if (error.code === "auth/requires-recent-login") {
            showToast(
                "Silakan login ulang sebelum mengubah password.",
                true
            );
        } else {
            showToast("Gagal mengubah kata sandi.", true);
        }
    }
});

// ===== 18. Inisialisasi =====

mulai(async () => {
    try {
        await muatProfil();
        await periksaKoneksiTelegram();
    } catch (error) {
        console.error("Gagal memuat profil:", error);
        showToast("Gagal memuat data profil.", true);
    }
});
