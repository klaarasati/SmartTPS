
import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.12.2";
const PREVIEW = {
    email: "petugas@contoh.id",
    password: "kata-sandi-contoh"
};
const SESSION_KEY = "smarttps_sesi";
const NEXT_PAGE = "dashboard.html";

const $ = (id) => document.getElementById(id);

/* ---------- Firebase Auth ---------- */
async function getFirebaseAuth() {
    const { initializeApp, getApps } = await import(
        `${FIREBASE_SDK}/firebase-app.js`
    );

    const { getAuth } = await import(
        `${FIREBASE_SDK}/firebase-auth.js`
    );

    const app = getApps().length
        ? getApps()[0]
        : initializeApp(firebaseConfig);

    return getAuth(app);
}

/* ---------- Proses masuk ---------- */
async function signIn(email, password) {
    if (isFirebaseConfigured) {
        const {
            setPersistence,
            signInWithEmailAndPassword,
            browserSessionPersistence
        } = await import(`${FIREBASE_SDK}/firebase-auth.js`);

        const auth = await getFirebaseAuth();

        await setPersistence(auth, browserSessionPersistence);

        const cred = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        return {
            email: cred.user.email,
            mode: "firebase"
        };
    }

    // Mode demonstrasi
    if (
        email === PREVIEW.email &&
        password === PREVIEW.password
    ) {
        return {
            email,
            mode: "demo"
        };
    }

    const err = new Error("demo-invalid");
    err.code = "demo/invalid";
    throw err;
}

/* ---------- Pesan kesalahan ---------- */
function errorText(err) {
    switch (err.code) {
        case "demo/invalid":
            return "Akun asli belum dikonfigurasi. Gunakan Akun Pratinjau untuk mencoba.";

        case "auth/invalid-credential":
        case "auth/wrong-password":
        case "auth/user-not-found":
        case "auth/invalid-email":
            return "Email atau kata sandi salah.";

        case "auth/too-many-requests":
            return "Terlalu banyak percobaan. Coba lagi beberapa saat lagi.";

        case "auth/network-request-failed":
            return "Tidak dapat terhubung ke jaringan.";

        default:
            return "Gagal masuk. Silakan coba lagi.";
    }
}

/* ---------- Tampilan pesan ---------- */
function showError(text, offerPreview) {
    $("formError").textContent = text;
    $("formError").hidden = false;
    $("previewBtn").hidden = !(offerPreview && !isFirebaseConfigured);
    $("demoNote").hidden = true;
    $("formNote").hidden = false;
}

function clearError() {
    $("formError").hidden = true;
    $("previewBtn").hidden = true;

    ["email", "password"].forEach((id) => {
        $(id).classList.remove("invalid");
    });
}

/* ---------- Form login ---------- */
$("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearError();

    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || !password) {
        if (!email) $("email").classList.add("invalid");
        if (!password) $("password").classList.add("invalid");

        showError("Email dan kata sandi wajib diisi.", true);
        return;
    }

    const btn = $("submitBtn");
    btn.disabled = true;
    btn.textContent = "Memproses…";

    try {
        const session = await signIn(email, password);

        // Selalu gunakan sessionStorage.
        // Sesi berakhir ketika sesi browser ditutup.
        sessionStorage.setItem(
            SESSION_KEY,
            JSON.stringify({
                ...session,
                waktu: Date.now()
            })
        );

        // Bersihkan sesi lama yang mungkin tersimpan
        // dari fitur Ingat Saya versi sebelumnya.
        localStorage.removeItem(SESSION_KEY);

        window.location.href = NEXT_PAGE;

    } catch (err) {
        console.error("Login gagal:", err);
        showError(errorText(err), true);

        btn.disabled = false;
        btn.textContent = "Masuk";
    }
});

/* ---------- Akun pratinjau ---------- */
$("previewBtn").addEventListener("click", () => {
    clearError();

    $("email").value = PREVIEW.email;
    $("password").value = PREVIEW.password;

    $("demoNote").hidden = false;
    $("formNote").hidden = true;

    $("submitBtn").focus();
});

/* ---------- Ikon mata ---------- */
$("togglePw").addEventListener("click", () => {
    const show = $("password").type === "password";

    $("password").type = show ? "text" : "password";

    $("togglePw").setAttribute("aria-pressed", String(show));
    $("togglePw").setAttribute(
        "aria-label",
        show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
    );
});

/* ---------- Lupa kata sandi ---------- */
$("forgotBtn").addEventListener("click", async () => {
    clearError();

    const email = $("email").value.trim();

    if (!email) {
        $("email").classList.add("invalid");

        showError(
            "Masukkan email terlebih dahulu untuk mengatur ulang kata sandi.",
            false
        );

        $("email").focus();
        return;
    }

    if (!isFirebaseConfigured) {
        showError(
            "Fitur atur ulang kata sandi hanya tersedia untuk akun Firebase.",
            false
        );
        return;
    }

    const btn = $("forgotBtn");
    btn.disabled = true;

    try {
        const { sendPasswordResetEmail } = await import(
            `${FIREBASE_SDK}/firebase-auth.js`
        );

        const auth = await getFirebaseAuth();

        await sendPasswordResetEmail(auth, email);

        $("formError").hidden = true;
        $("previewBtn").hidden = true;

        $("formNote").hidden = false;
        $("demoNote").hidden = true;

        $("formNote").textContent =
            "Jika email terdaftar, tautan pengaturan ulang kata sandi akan dikirim ke email tersebut. Periksa kotak masuk atau spam.";

    } catch (err) {
        switch (err.code) {
            case "auth/invalid-email":
                showError("Format email tidak valid.", false);
                $("email").classList.add("invalid");
                break;

            case "auth/too-many-requests":
                showError(
                    "Terlalu banyak permintaan. Coba lagi beberapa saat.",
                    false
                );
                break;

            case "auth/network-request-failed":
                showError("Tidak dapat terhubung ke jaringan.", false);
                break;

            default:
                showError(
                    "Gagal mengirim permintaan reset kata sandi. Silakan coba lagi.",
                    false
                );
                break;
        }

    } finally {
        btn.disabled = false;
    }
});

/* ---------- Validasi input ---------- */
["email", "password"].forEach((id) => {
    $(id).addEventListener("input", () => {
        $(id).classList.remove("invalid");
    });
});