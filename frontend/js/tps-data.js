// ===== tps-data.js — data, aturan, dan helper yang dipakai bersama (Beranda, Monitoring, dst.) =====
// Sementara data dummy. Nanti ganti isi getDataTPS() dengan pembacaan Firebase (firebase-config.js).

// laju = pertambahan kapasitas rata-rata 3 jam terakhir (pp/jam); estimasiJam = (100 − persen) ÷ laju.
// Nanti sebaiknya dihitung backend dari riwayat sensor.

// ---------- 1. ATURAN ----------
export const BATAS_HAMPIR_PENUH = 70; // %
export const BATAS_PENUH = 90;        // %
export const TINGGI_REFERENSI_CM = 120;

export function getStatus(persen) {
  if (persen >= BATAS_PENUH) return { key: "penuh", label: "Penuh" };
  if (persen >= BATAS_HAMPIR_PENUH) return { key: "hampir", label: "Hampir Penuh" };
  return { key: "normal", label: "Normal" };
}

// Status keseluruhan TPS = yang terburuk dari dua kompartemen
export function getStatusTPS(t) {
  return getStatus(Math.max(t.basah.persen, t.kering.persen));
}

export function getPrioritas(tps) {
  const tertinggi = Math.max(tps.basah.persen, tps.kering.persen);
  if (tertinggi >= BATAS_PENUH) return { key: "tinggi", label: "Prioritas TINGGI" };
  if (tertinggi >= BATAS_HAMPIR_PENUH) return { key: "sedang", label: "Prioritas SEDANG" };
  return { key: "rendah", label: "Prioritas RENDAH" };
}

// Jarak sensor dari persen: kapasitas = (1 − jarak ÷ tinggi) × 100
export function hitungJarak(persen) {
  return (1 - persen / 100) * TINGGI_REFERENSI_CM;
}

// ---------- 2. DATA ----------
export const JAM_LABEL_6 = ["05:00", "06:00", "07:00", "08:00", "09:00", "10:00"];

export const DATA_TPS = [
  {
    id: "TPS-01", nama: "Tempat Penampungan Sementara", sumber: "iot",
    infoSumber: "ESP32 + 2× HC-SR04 · Firebase RTDB",
    diperbarui: "2026-11-21T10:24:00",
    basah:  { persen: 78, laju: 4.4, estimasiJam: 5 },
    kering: { persen: 42, laju: 3.2, estimasiJam: 18 },
    riwayat: [
      { waktu: "2026-11-21T10:24:00", basah: 78, kering: 42 },
      { waktu: "2026-11-21T09:24:00", basah: 74, kering: 39 },
      { waktu: "2026-11-21T08:24:00", basah: 69, kering: 36 },
    ],
    seri: { basah: [57, 61, 65, 69, 74, 78], kering: [26, 29, 32, 36, 39, 42] },
  },
  {
    id: "TPS-02", nama: "Tempat Penampungan Sementara", sumber: "simulasi",
    infoSumber: "Simulasi backend · Firebase RTDB",
    diperbarui: "2026-11-21T10:20:00",
    basah:  { persen: 93, laju: 8.0, estimasiJam: 0.5 },
    kering: { persen: 61, laju: 9.8, estimasiJam: 4 },
    riwayat: [
      { waktu: "2026-11-21T10:20:00", basah: 93, kering: 61 },
      { waktu: "2026-11-21T09:20:00", basah: 85, kering: 51 },
      { waktu: "2026-11-21T08:20:00", basah: 77, kering: 41 },
    ],
    seri: { basah: [53, 61, 69, 77, 85, 93], kering: [10, 21, 31, 41, 51, 61] },
  },
  {
    id: "TPS-03", nama: "Tempat Penampungan Sementara", sumber: "simulasi",
    infoSumber: "Simulasi backend · Firebase RTDB",
    diperbarui: "2026-11-21T10:20:00",
    basah:  { persen: 25, laju: 7.5, estimasiJam: 10 },
    kering: { persen: 45, laju: 6.1, estimasiJam: 9 },
    riwayat: [
      { waktu: "2026-11-21T10:20:00", basah: 25, kering: 45 },
      { waktu: "2026-11-21T09:20:00", basah: 18, kering: 36 },
      { waktu: "2026-11-21T08:20:00", basah: 10, kering: 27 },
    ],
    seri: { basah: [0, 1, 3, 10, 18, 25], kering: [9, 15, 21, 27, 36, 45] },
  },
];

export const DATA_TRUK = { jumlah: 1, kapasitasMaksL: 32.76 };

export async function getDataTPS() {
  return { tps: DATA_TPS, truk: DATA_TRUK };
}

// Seri grafik. "6" memakai data asli; "12", "24" & "7" masih dibangkitkan (demo) sampai backend menyediakan riwayat panjang.
export function ambilSeri(tps, jenis, rentang) {
  const dasar = tps.seri[jenis];
  if (rentang === "6") return { labels: JAM_LABEL_6, data: dasar };

  const akhir = dasar[dasar.length - 1];
  const laju = (akhir - dasar[0]) / (dasar.length - 1); // % per jam
  const perJam = rentang !== "7";                        // "12" & "24" = per jam, "7" = per hari
  const n = perJam ? Number(rentang) : 7;
  const langkah = perJam ? laju : laju * 6;             // % per langkah
  const data = [], labels = [];
  for (let i = 0; i < n; i++) {
    const mundur = n - 1 - i;
    const v = akhir - langkah * mundur;
    data.push(Math.round((((v % 95) + 95) % 95) * 10) / 10); // pola gergaji = simulasi pengangkutan
    labels.push(perJam
      ? String((10 - mundur + 48) % 24).padStart(2, "0") + ":00"
      : `${21 - mundur} Nov`);
  }
  return { labels, data };
}

// ---------- 3. FORMAT ----------
export function formatEstimasi(jam, awalan = "Estimasi penuh") {
  if (jam < 1) return `${awalan} kurang dari 1 jam`;
  return `${awalan} dalam ${Math.round(jam)} jam lagi`;
}
export function estimasiNilai(jam) {
  return jam < 1 ? "< 1 jam lagi" : `${Math.round(jam)} jam lagi`;
}
export function estimasiSingkat(jam) {
  return jam < 1 ? "Penuh dalam < 1 jam lagi" : `Penuh dalam ${Math.round(jam)} jam lagi`;
}

const jamStr = d => d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }).replace(".", ":");
export function formatTanggal(iso) {
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}
export function formatWaktu(iso) {          // 21 Nov 2026, 10:24 WIB
  return `${formatTanggal(iso)}, ${jamStr(new Date(iso))} WIB`;
}
export function formatWaktuPendek(iso) {    // 21 Nov, 10:24 WIB
  const d = new Date(iso);
  return `${d.toLocaleDateString("id-ID", { day: "numeric", month: "short" })}, ${jamStr(d)} WIB`;
}
export const formatDesimal = n => n.toFixed(1).replace(".", ",");

// ---------- 4. IKON ----------
const svg = (isi, s = 15) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${isi}</svg>`;

export const IKON = {
  basah:  svg(`<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>`),
  kering: svg(`<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>`),
  pin:    svg(`<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>`, 18),
  alert:  svg(`<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>`, 18),
  truk:   svg(`<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>`, 18),
  cek:    svg(`<path d="M20 6 9 17l-5-5"/>`, 18),
  jam:    svg(`<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>`, 12),
  chip:   svg(`<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>`, 12),
  server: svg(`<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>`, 12),
  refresh:svg(`<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>`, 14),
  kanan:  svg(`<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>`, 13),
  kiri:   svg(`<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>`, 13),
};

// ============================================================================
// TEMPELKAN blok ini di PALING BAWAH tps-data.js (jangan dijadikan file terpisah).
// Semua fungsi memakai DATA_TPS, getDataTPS, getStatusTPS, dan getPrioritas yang sudah ada di file itu.
// Sementara data dummy + localStorage. Nanti isi tiap fungsi diganti fetch() ke API backend;
// halaman pengangkutan.js tidak perlu diubah karena bentuk datanya sama.
// ============================================================================

// ---------- 5. PENGANGKUTAN ----------
const KEY_AKTIVITAS = "smarttps_aktivitas";   // format sama dengan yang dibaca riwayat.js
const KEY_SESI = "smarttps_sesi";             // ditulis auth.js

// Riwayat dummy (sesuai Figma). Nanti dari backend / Firebase.
export const DATA_RIWAYAT_PENGANGKUTAN = [
  { tanggal: "2026-11-20", tps: "TPS-02", petugas: "Petugas TPS", status: "selesai", waktu: "08:10" },
  { tanggal: "2026-11-20", tps: "TPS-01", petugas: "Petugas TPS", status: "selesai", waktu: "09:15" },
  { tanggal: "2026-11-19", tps: "TPS-03", petugas: "Petugas TPS", status: "selesai", waktu: "14:00" },
];

const hariIni = () => new Date().toLocaleDateString("en-CA");   // YYYY-MM-DD (waktu lokal)
const jamSekarang = () =>
  new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }).replace(".", ":");

function bacaTersimpan() {
  try { return JSON.parse(localStorage.getItem(KEY_AKTIVITAS)) ?? []; } catch { return []; }
}

// Sesi login dari auth.js: { email, mode, waktu }
export function getSesi() {
  try { return JSON.parse(localStorage.getItem(KEY_SESI) || sessionStorage.getItem(KEY_SESI)); } catch { return null; }
}

// "Nama akun" untuk kolom Petugas. Sesi dari auth.js baru menyimpan email, jadi email dipakai
// sampai ada nama (mis. displayName Firebase) yang disimpan ke sesi.
export function getNamaPetugas() {
  const s = getSesi();
  return s?.nama || s?.email || "Petugas TPS";
}

// GET /api/pengangkutan/rencana
// Backend yang menghitung urutan & prioritas. Di sini hanya dummy: urut dari estimasi penuh tercepat.
export async function getRencanaPengangkutan() {
  const { tps } = await getDataTPS();
  const jamTerdekat = t => Math.min(t.basah.estimasiJam, t.kering.estimasiJam);
  const tertinggi = t => Math.max(t.basah.persen, t.kering.persen);
  const hariIniStr = hariIni();
  const sudah = new Set(bacaTersimpan().filter(r => r.tanggal === hariIniStr && r.status === "selesai").map(r => r.tps));

  return [...tps]
    .sort((a, b) => jamTerdekat(a) - jamTerdekat(b) || tertinggi(b) - tertinggi(a))
    .map(t => ({ ...t, prioritas: getPrioritas(t), sudahDiangkut: sudah.has(t.id) }));
}

// GET /api/pengangkutan/riwayat
export async function getRiwayatPengangkutan() {
  return [...bacaTersimpan(), ...DATA_RIWAYAT_PENGANGKUTAN]
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));   // sort stabil: yang baru ditandai tetap di atas
}

// POST /api/pengangkutan/{tpsId}/selesai   body: { petugas }
// Persentase TPS tidak diubah di frontend; reset kapasitas urusan sensor TPS-01 / simulator backend.
export async function tandaiDiangkut(tpsId, petugas) {
  const baris = { tanggal: hariIni(), tps: tpsId, petugas, status: "selesai", waktu: jamSekarang() };
  localStorage.setItem(KEY_AKTIVITAS, JSON.stringify([baris, ...bacaTersimpan()]));
  return baris;
}