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