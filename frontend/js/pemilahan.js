// ===== pemilahan.js — halaman Pemilahan Sampah =====
// Semua tampilan dirender dari DATA_PEMILAHAN. Nanti ganti getDataPemilahan() dengan Firebase.
// Aturan tampilan: kalau data belum ada (null / array kosong), jangan tampilkan angka karangan.
import { IKON } from "./tps-data.js";

const $ = id => document.getElementById(id);

// ---------- 1. DATA (usulan format untuk backend) ----------
const DATA_PEMILAHAN = {
  // Hasil klasifikasi terbaru. kategori: "basah" | "kering"
  // kelembapan: angka % dari sensor, atau null kalau sensor belum mengirim
  // proses: "selesai" | "berjalan" | "gagal"
  terbaru: { kategori: "kering", waktu: "2026-11-21T08:28:00", kelembapan: null, proses: "selesai", pratinjau: true },

  // Status perangkat
  mekanisme: { sensor: "terhubung", servo: "siap", sistem: "aktif" },

  // Riwayat kejadian pemilahan (kosong = belum ada yang tercatat)
  // Contoh isi: { waktu: "2026-11-21T08:28:00", kategori: "kering", kelembapan: 22, proses: "selesai" }
  riwayat: [],
};

async function getDataPemilahan() {
  return DATA_PEMILAHAN; // ← nanti dari Firebase
}

// ---------- 2. ATURAN TAMPILAN ----------
const KATEGORI = {
  basah:  { nama: "Sampah Basah",  badge: "Kategori basah",            kelas: "badge-normal", tujuan: "basah" },
  kering: { nama: "Sampah Kering", badge: "Kategori kering (non-basah)", kelas: "badge-abu",    tujuan: "kering" },
};

const PROSES = {
  selesai:  { kelas: "badge-normal", singkat: "Selesai",   panjang: k => `Selesai — dialihkan ke kompartemen ${k}` },
  berjalan: { kelas: "badge-hampir", singkat: "Diproses",  panjang: () => "Sedang diproses" },
  gagal:    { kelas: "badge-penuh",  singkat: "Gagal",     panjang: () => "Gagal — periksa mekanisme" },
};

const MEKANISME = [
  { kunci: "sensor", label: "Sensor kelembapan", normal: "terhubung",
    status: { terhubung: ["badge-normal", "Terhubung"], terputus: ["badge-penuh", "Terputus"] } },
  { kunci: "servo",  label: "Motor servo", normal: "siap",
    status: { siap: ["badge-normal", "Siap"], gangguan: ["badge-penuh", "Gangguan"] } },
  { kunci: "sistem", label: "Sistem pemilahan", normal: "aktif",
    status: { aktif: ["badge-normal", "Aktif"], nonaktif: ["badge-abu", "Nonaktif"] } },
];

// ---------- 3. FORMAT ----------
function formatWaktuPanjang(iso) {   // 21 November 2026 · 08.28 WIB
  const d = new Date(iso);
  const tgl = d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  const jam = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }).replace(":", ".");
  return `${tgl} · ${jam} WIB`;
}

const IKON_INFO = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`;

// ---------- 4. RENDER ----------
function renderHasil(h) {
  const el = $("hasilCard");
  if (!h || !KATEGORI[h.kategori] || !PROSES[h.proses]) {
    el.innerHTML = `
      <div class="hasil-top"><span class="eyebrow">Hasil klasifikasi terbaru</span></div>
      <p class="muted">Belum ada hasil klasifikasi dari sistem.</p>`;
    return;
  }

  const kat = KATEGORI[h.kategori];
  const proses = PROSES[h.proses];
  const adaNilai = typeof h.kelembapan === "number";

  el.innerHTML = `
    <div class="hasil-top">
      <span class="eyebrow">Hasil klasifikasi terbaru</span>
      ${h.pratinjau ? `<span class="badge badge-demo">Data pratinjau</span>` : ""}
    </div>

    <div class="hasil-body">
      <div>
        <div class="hasil-title">
          <span class="hasil-icon ${h.kategori}">${IKON[h.kategori]}</span>
          <h2>${kat.nama}</h2>
        </div>
        <span class="badge ${kat.kelas}">${kat.badge}</span>
        <p class="hasil-meta">${formatWaktuPanjang(h.waktu)}</p>
        <div class="proses">Status proses:
          <span class="badge ${proses.kelas}">${proses.panjang(kat.tujuan)}</span>
        </div>
      </div>

      <div class="kelembapan ${adaNilai ? "ada" : ""}">
        <span class="lbl">Kelembapan</span>
        <strong>${adaNilai ? h.kelembapan + "%" : "— —"}</strong>
        <small>${adaNilai ? "Dari sensor kelembapan" : "Nilai belum tersedia"}</small>
      </div>
    </div>

    <p class="hasil-note">Kategori sampah ditentukan berdasarkan tingkat kelembapan. Nilai kelembapan tidak ditampilkan bila sensor belum mengirim data.</p>`;
}

function renderMekanisme(m) {
  $("mekList").innerHTML = MEKANISME.map(x => {
    const [kelas, teks] = x.status[m[x.kunci]] || ["badge-abu", "Tidak diketahui"];
    return `<li><span>${x.label}</span><span class="badge ${kelas}">${teks}</span></li>`;
  }).join("");

  const aman = MEKANISME.every(x => m[x.kunci] === x.normal);
  const note = $("mekNote");
  note.classList.toggle("warn", !aman);
  note.innerHTML = `${IKON_INFO} ${aman ? "Mekanisme siap; tidak ada gangguan terdeteksi." : "Ada gangguan atau perangkat tidak aktif; periksa mekanisme."}`;
}

function renderRiwayat(list) {
  const kosong = list.length === 0;
  $("riwayatKosong").hidden = !kosong;
  $("riwayatBadge").textContent = kosong ? "Belum tersedia" : `${list.length} kejadian`;

  const urut = [...list].sort((a, b) => new Date(b.waktu) - new Date(a.waktu));
  $("riwayatBody").innerHTML = urut.map(r => {
    const kat = KATEGORI[r.kategori], pr = PROSES[r.proses];
    return `
      <tr>
        <td>${formatWaktuPanjang(r.waktu)}</td>
        <td><span class="badge ${kat.kelas}">${kat.nama}</span></td>
        <td>${typeof r.kelembapan === "number" ? r.kelembapan + "%" : `<span class="mut">—</span>`}</td>
        <td><span class="badge ${pr.kelas}">${pr.singkat}</span></td>
      </tr>`;
  }).join("");
}

// ---------- 5. INIT ----------
async function init() {
  $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  $("iconBasah").innerHTML = IKON.basah;
  $("iconKering").innerHTML = IKON.kering;

  const data = await getDataPemilahan();
  renderHasil(data.terbaru);
  renderMekanisme(data.mekanisme);
  renderRiwayat(data.riwayat);
}

$("btnLogout")?.addEventListener("click", () => {
  window.location.href = "index.html"; // TODO: Firebase signOut lewat auth.js
});

init();