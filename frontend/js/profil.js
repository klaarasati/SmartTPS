
import { mulai, logout, perbaruiIdentitasTersimpan } from "./session.js";
import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.12.2";
const KEY_SESI = "smarttps_sesi";

const toast = document.getElementById("pfToast");

let auth = null;
let firebaseUser = null;
let db = null;

let getDatabaseRef = null;
let getDataFirebase = null;
let updateDataFirebase = null;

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

    // Tentukan nomor telepon
    const telepon =
        dataFirebase.nomor_hp ||
        dataFirebase.telepon ||
        profilLokal.telepon ||
        profilLokal.nomor_hp ||
        "";

    // Isi form informasi akun
    document.getElementById("inputNama").value = nama;
    document.getElementById("inputEmail").value = email;
    document.getElementById("inputTelepon").value = telepon;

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

// ===== 10. Tombol lihat password =====
document.querySelectorAll(".pf-eye").forEach((tombol) => {
    tombol.addEventListener("click", () => {
        const input = document.getElementById(tombol.dataset.target);

        if (!input) return;

        input.type = input.type === "password" ? "text" : "password";
    });
});

// ===== 11. Logout =====
document.getElementById("btnLogout")?.addEventListener("click", logout);

document.getElementById("btnLogoutProfil")?.addEventListener("click", logout);

// ===== 12. Simpan profil =====
document.getElementById("formAkun").addEventListener("submit", async (e) => {
    e.preventDefault();

    const nama = document.getElementById("inputNama").value.trim();
    const telepon = document.getElementById("inputTelepon").value.trim();

    setError("inputNama", "errNama", "");
    setError("inputTelepon", "errTelepon", "");

    let valid = true;

    if (!nama) {
        setError("inputNama", "errNama", "Nama tampilan tidak boleh kosong.");
        valid = false;
    }

    // Nomor telepon opsional
    if (telepon && !/^[0-9+()\-\s]{8,20}$/.test(telepon)) {
        setError(
            "inputTelepon",
            "errTelepon",
            "Nomor telepon tidak valid."
        );
        valid = false;
    }

    if (!valid) return;

    const sesi = ambilSesi();
    const email = firebaseUser?.email || sesi.email || "";

    try {
        // Simpan ke Firebase
        if (firebaseUser && db) {
            const { updateProfile } = await import(
                `${FIREBASE_SDK}/firebase-auth.js`
            );

            // Perbarui nama Firebase Authentication
            await updateProfile(firebaseUser, {
                displayName: nama,
            });

            // Perbarui data profil Firebase Realtime Database
            await updateDataFirebase(
                getDatabaseRef(db, `profil/${firebaseUser.uid}`),
                {
                    nama,
                    nomor_hp: telepon,
                    diperbaruiPada: new Date().toISOString(),
                }
            );
        }

        // Simpan ke lokal
        simpanProfilLokal(email, {
            nama,
            telepon,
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

// ===== 13. Ubah kata sandi =====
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

// ===== 14. Inisialisasi =====
mulai(async () => {
    try {
        await muatProfil();
    } catch (error) {
        console.error("Gagal memuat profil:", error);
        showToast("Gagal memuat data profil.", true);
    }
});
