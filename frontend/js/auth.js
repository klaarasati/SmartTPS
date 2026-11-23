/* =========================================
   SMART TPS - AUTENTIKASI (HALAMAN MASUK)
   - Firebase belum dikonfigurasi  → MODE DEMONSTRASI (akun pratinjau).
   - Firebase sudah dikonfigurasi  → Firebase Authentication (email + kata sandi).
   Dimuat sebagai module: <script type="module" src="js/auth.js">
   ========================================= */

import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';

const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/10.12.2'; // samakan dengan versi di Firebase Console
const PREVIEW = { email: 'petugas@contoh.id', password: 'kata-sandi-contoh' };
const SESSION_KEY = 'smarttps_sesi';
const NEXT_PAGE = 'dashboard.html';

const $ = (id) => document.getElementById(id);

/* ---------- Proses masuk ---------- */
async function signIn(email, password, remember) {
    if (isFirebaseConfigured) {
        const { initializeApp } = await import(`${FIREBASE_SDK}/firebase-app.js`);
        const { getAuth, setPersistence, signInWithEmailAndPassword, browserLocalPersistence, browserSessionPersistence } =
            await import(`${FIREBASE_SDK}/firebase-auth.js`);

        const auth = getAuth(initializeApp(firebaseConfig));
        await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
        const cred = await signInWithEmailAndPassword(auth, email, password);
        return { email: cred.user.email, mode: 'firebase' };
    }

    // Mode demonstrasi: hanya akun pratinjau yang diterima
    if (email === PREVIEW.email && password === PREVIEW.password) {
        return { email, mode: 'demo' };
    }
    const err = new Error('demo-invalid');
    err.code = 'demo/invalid';
    throw err;
}

function errorText(err) {
    switch (err.code) {
        case 'demo/invalid':
            return 'Akun asli belum dikonfigurasi. Gunakan Akun Pratinjau untuk mencoba.';
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
        case 'auth/invalid-email':
            return 'Email atau kata sandi salah.';
        case 'auth/too-many-requests':
            return 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.';
        case 'auth/network-request-failed':
            return 'Tidak dapat terhubung ke jaringan.';
        default:
            return 'Gagal masuk. Silakan coba lagi.';
    }
}

/* ---------- Tampilan pesan ---------- */
function showError(text, offerPreview) {
    $('formError').textContent = text;
    $('formError').hidden = false;
    $('previewBtn').hidden = !(offerPreview && !isFirebaseConfigured);
    $('demoNote').hidden = true;
    $('formNote').hidden = false;
}

function clearError() {
    $('formError').hidden = true;
    $('previewBtn').hidden = true;
    ['email', 'password'].forEach((id) => $(id).classList.remove('invalid'));
}

/* ---------- Form ---------- */
$('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const email = $('email').value.trim();
    const password = $('password').value;

    if (!email || !password) {
        if (!email) $('email').classList.add('invalid');
        if (!password) $('password').classList.add('invalid');
        showError('Email dan kata sandi wajib diisi.', true);
        return;
    }

    const btn = $('submitBtn');
    btn.disabled = true;
    btn.textContent = 'Memproses…';

    try {
        const session = await signIn(email, password, $('remember').checked);
        const store = $('remember').checked ? localStorage : sessionStorage;
        store.setItem(SESSION_KEY, JSON.stringify({ ...session, waktu: Date.now() }));
        window.location.href = NEXT_PAGE;
    } catch (err) {
        showError(errorText(err), true);
        btn.disabled = false;
        btn.textContent = 'Masuk';
    }
});

// Akun pratinjau: isi kolom otomatis, lalu pengguna menekan Masuk
$('previewBtn').addEventListener('click', () => {
    clearError();
    $('email').value = PREVIEW.email;
    $('password').value = PREVIEW.password;
    $('demoNote').hidden = false;
    $('formNote').hidden = true;
    $('submitBtn').focus();
});

// Ikon mata
$('togglePw').addEventListener('click', () => {
    const show = $('password').type === 'password';
    $('password').type = show ? 'text' : 'password';
    $('togglePw').setAttribute('aria-pressed', String(show));
    $('togglePw').setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
});

// Lupa kata sandi
$('forgotBtn').addEventListener('click', () => {
    // TODO Firebase: panggil sendPasswordResetEmail(auth, email) bila isFirebaseConfigured
    $('formError').hidden = true;
    $('previewBtn').hidden = true;
    $('formNote').hidden = false;
    $('formNote').textContent = isFirebaseConfigured
        ? 'Fitur atur ulang kata sandi belum diaktifkan.'
        : 'Fitur lupa kata sandi belum tersedia pada mode demonstrasi.';
});

['email', 'password'].forEach((id) => $(id).addEventListener('input', () => $(id).classList.remove('invalid')));