
import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2";

const form = document.getElementById("registrasiForm");
const btn = document.getElementById("daftarBtn");
const pesan = document.getElementById("pesan");

function tampilkanPesan(text, tipe) {
    pesan.textContent = text;
    pesan.className = `form-error ${tipe}`;
    pesan.hidden = false;
}

function teksError(error) {
    switch (error.code) {
        case "auth/email-already-in-use":
            return "Email sudah terdaftar.";

        case "auth/invalid-email":
            return "Format email tidak valid.";

        case "auth/weak-password":
            return "Kata sandi terlalu lemah.";

        case "auth/network-request-failed":
            return "Koneksi internet bermasalah.";

        case "PERMISSION_DENIED":
        case "permission-denied":
            return "Database menolak penyimpanan profil. Periksa Firebase Rules.";

        default:
            return error.message || "Registrasi gagal.";
    }
}

// Tampilkan/sembunyikan kata sandi
document.querySelectorAll(".toggle-password").forEach((button) => {
    button.addEventListener("click", () => {
        const input = document.getElementById(button.dataset.target);

        if (!input) return;

        input.type = input.type === "password" ? "text" : "password";

        button.setAttribute(
            "aria-label",
            input.type === "password"
                ? "Tampilkan kata sandi"
                : "Sembunyikan kata sandi"
        );
    });
});

// Proses registrasi
form.addEventListener("submit", async (e) => {
    e.preventDefault();
    pesan.hidden = true;

    const nama = document.getElementById("nama").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const konfirmasi = document.getElementById("konfirmasi").value;

    if (!nama || !email || !password || !konfirmasi) {
        tampilkanPesan("Semua data wajib diisi.", "error");
        return;
    }

    if (password.length < 6) {
        tampilkanPesan("Kata sandi minimal 6 karakter.", "error");
        return;
    }

    if (password !== konfirmasi) {
        tampilkanPesan("Konfirmasi kata sandi tidak cocok.", "error");
        return;
    }

    if (!isFirebaseConfigured) {
        tampilkanPesan("Konfigurasi Firebase belum tersedia.", "error");
        return;
    }

    btn.disabled = true;
    btn.textContent = "Memproses registrasi...";

    try {
        const { initializeApp, getApps } = await import(
            `${SDK}/firebase-app.js`
        );

        const {
            getAuth,
            createUserWithEmailAndPassword,
            signOut
        } = await import(`${SDK}/firebase-auth.js`);

        const {
            getDatabase,
            ref,
            set
        } = await import(`${SDK}/firebase-database.js`);

        const app = getApps().length
            ? getApps()[0]
            : initializeApp(firebaseConfig);

        const auth = getAuth(app);
        const database = getDatabase(app);

        const credential = await createUserWithEmailAndPassword(
            auth,
            email,
            password
        );

        const userBaru = credential.user;

        const profil = {
            nama,
            email,
            role: "petugas",
            waktu_registrasi: new Date().toISOString()
        };

        await set(
            ref(database, `profil/${userBaru.uid}`),
            profil
        );

        await signOut(auth);

        tampilkanPesan(
            "Registrasi berhasil. Silakan masuk menggunakan akun yang telah dibuat.",
            "success"
        );

        form.reset();

        setTimeout(() => {
            window.location.href = "index.html";
        }, 2000);

    } catch (error) {
        console.error("Registrasi gagal:", error);
        tampilkanPesan(teksError(error), "error");

    } finally {
        btn.disabled = false;
        btn.textContent = "Daftar";
    }
});