/* =========================================
   SMART TPS - KONFIGURASI FIREBASE
   Selama nilai di bawah masih kosong, web berjalan dalam MODE DEMONSTRASI
   (login memakai akun pratinjau). Begitu semua nilai wajib diisi,
   halaman login otomatis memakai Firebase Authentication.

   Cara mengisi: Firebase Console → Project settings → Your apps → Web app
   → salin nilai dari objek `firebaseConfig`.
   (Kunci web Firebase memang berada di kode frontend; keamanan data diatur
   lewat Authentication dan Security Rules, bukan dengan menyembunyikan kunci ini.)
   ========================================= */

export const firebaseConfig = {
    apiKey: 'AIzaSyBWc51M1QrEaJoiurTIwvHOyMwHjwRayk8',
    authDomain: 'smarttps-cdfc4.firebaseapp.com',
    databaseURL: 'https://smarttps-cdfc4-default-rtdb.asia-southeast1.firebasedatabase.app',   // dipakai nanti untuk Realtime Database
    projectId: 'smarttps-cdfc4',
    appId: '1:414853591318:web:af8522a86c91b6c4bda037'
};

// true bila konfigurasi wajib sudah terisi semua
export const isFirebaseConfigured = ['apiKey', 'authDomain', 'projectId', 'appId']
    .every((key) => String(firebaseConfig[key] || '').trim() !== '');