// ===== notifikasi.js — logika halaman Notifikasi =====
// Sementara data dummy. Nanti ganti getNotifikasi() dan simpanDibaca() dengan fetch() ke backend:
//   GET   /api/notifikasi
//   PATCH /api/notifikasi/{id}/dibaca      (atau /api/notifikasi/dibaca untuk semua)
// Isi notifikasi (kapan TPS dianggap penuh, urutan prioritas) ditentukan backend.
import { IKON, formatWaktuPendek } from "./tps-data.js";
import { requireLogin, tampilkanUser, logout } from "./session.js";

const KEY_DIBACA = "smarttps_notif_dibaca";

// ---------- DATA DUMMY (sesuai angka di Beranda) ----------
const DATA_NOTIFIKASI = [
  { id: "n1", tipe: "penuh", judul: "TPS-02 penuh",
    isi: "Kapasitas sampah basah mencapai 93%. Segera lakukan pengangkutan.",
    tps: "TPS-02", sumber: "Simulasi", waktu: "2026-11-21T10:20:00",
    link: "pengangkutan.html", dibaca: false },
  { id: "n2", tipe: "hampir", judul: "TPS-01 hampir penuh",
    isi: "Kapasitas sampah basah 78%. Jadwalkan pengangkutan.",
    tps: "TPS-01", sumber: "Sensor IoT", waktu: "2026-11-21T10:24:00",
    link: "monitoring.html", dibaca: false },
  { id: "n3", tipe: "pengingat", judul: "Pengingat pengangkutan",
    isi: "Tinjau TPS-02 sebagai prioritas pertama pada daftar pengangkutan.",
    tps: "TPS-02", sumber: "Simulasi", waktu: "2026-11-21T10:20:00",
    link: "pengangkutan.html", dibaca: false },
  { id: "n4", tipe: "sensor", judul: "Gangguan sensor teratasi",
    isi: "Contoh kejadian sensor bermasalah. Sensor telah kembali terhubung.",
    tps: "TPS-01", sumber: "Sensor IoT", waktu: "2026-11-21T08:20:00",
    link: "monitoring.html", dibaca: true },
  { id: "n5", tipe: "koneksi", judul: "Perangkat kembali terhubung",
    isi: "Contoh kejadian perangkat terputus. Perangkat kini terhubung kembali.",
    tps: "TPS-01", sumber: "Sensor IoT", waktu: "2026-11-21T08:15:00",
    link: "monitoring.html", dibaca: true },
  { id: "n6", tipe: "sukses", judul: "Data berhasil diperbarui",
    isi: "Data kapasitas terbaru tersedia untuk ditinjau.",
    tps: "TPS-01", sumber: "Sensor IoT", waktu: "2026-11-21T08:10:00",
    link: "monitoring.html", dibaca: true },
];

const IKON_TIPE = {
  penuh: IKON.alert, hampir: IKON.alert, pengingat: IKON.kanan,
  sensor: IKON.chip, koneksi: IKON.refresh, sukses: IKON.cek,
};

// ---------- DATA (nanti diganti fetch) ----------
function bacaDibaca() {
  try { return new Set(JSON.parse(localStorage.getItem(KEY_DIBACA)) ?? []); } catch { return new Set(); }
}
function simpanDibaca(ids) {
  const set = bacaDibaca();
  ids.forEach(id => set.add(id));
  localStorage.setItem(KEY_DIBACA, JSON.stringify([...set]));
}
async function getNotifikasi() {
  const set = bacaDibaca();
  return DATA_NOTIFIKASI.map(n => ({ ...n, dibaca: n.dibaca || set.has(n.id) }));
}

// ---------- STATE ----------
const $ = (id) => document.getElementById(id);
let semua = [];
let tabAktif = "semua";   // "semua" | "belum"
let filterTps = "semua";  // "semua" | "TPS-01" | ...

// ---------- RENDER ----------
function render() {
  const belum = semua.filter(n => !n.dibaca).length;
  $("cntSemua").textContent = semua.length;
  $("cntBelum").textContent = belum;
  $("notifDot").hidden = belum === 0;
  $("btnTandaiSemua").disabled = belum === 0;

  const tampil = semua.filter(n =>
    (tabAktif === "semua" || !n.dibaca) && (filterTps === "semua" || n.tps === filterTps)
  );

  if (tampil.length === 0) {
    $("notifList").innerHTML = `<li class="card state-msg">Tidak ada notifikasi.</li>`;
    return;
  }

  $("notifList").innerHTML = tampil.map(n => `
    <li class="notif-item ${n.dibaca ? "dibaca" : ""}">
      <span class="notif-icon ${n.tipe}">${IKON_TIPE[n.tipe]}</span>
      <div class="notif-body">
        <div class="notif-title">${n.judul}</div>
        <div class="notif-desc">${n.isi}</div>
        <div class="notif-meta">${n.tps} · ${n.sumber} · ${formatWaktuPendek(n.waktu)}</div>
      </div>
      <div class="notif-actions">
        <span class="badge badge-status ${n.dibaca ? "baca" : "baru"}">${n.dibaca ? "Dibaca" : "Belum Dibaca"}</span>
        <a href="${n.link}" class="btn-light" data-id="${n.id}">Lihat Detail</a>
      </div>
    </li>`).join("");
}

let timerToast;
function toast(teks) {
  const el = $("toast");
  el.textContent = teks;
  el.hidden = false;
  clearTimeout(timerToast);
  timerToast = setTimeout(() => (el.hidden = true), 2500);
}

// ---------- AKSI ----------
function tandaiDibaca(ids) {
  simpanDibaca(ids);
  semua = semua.map(n => (ids.includes(n.id) ? { ...n, dibaca: true } : n));
}

function pasangEvent() {
  document.querySelectorAll(".tab").forEach(btn => {
    btn.addEventListener("click", () => {
      tabAktif = btn.dataset.tab;
      document.querySelectorAll(".tab").forEach(b => {
        const aktif = b === btn;
        b.classList.toggle("active", aktif);
        b.setAttribute("aria-selected", String(aktif));
      });
      render();
    });
  });

  $("filterTps").addEventListener("change", (e) => {
    filterTps = e.target.value;
    render();
  });

  $("btnTandaiSemua").addEventListener("click", () => {
    tandaiDibaca(semua.filter(n => !n.dibaca).map(n => n.id));
    render();
    toast("Semua notifikasi ditandai sudah dibaca");
  });

  // "Lihat Detail": tandai dibaca dulu, lalu pindah halaman (default link)
  $("notifList").addEventListener("click", (e) => {
    const link = e.target.closest("a[data-id]");
    if (link) simpanDibaca([link.dataset.id]);
  });
}

// ---------- INIT ----------
async function init() {
  $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  $("notifList").innerHTML = `<li class="state-msg">Memuat notifikasi…</li>`;
  try {
    semua = await getNotifikasi();
    render();
  } catch (err) {
    console.error("Gagal memuat notifikasi:", err);
    $("notifList").innerHTML = `
      <li class="card state-msg">
        <p>Notifikasi gagal dimuat. Periksa koneksi, lalu coba lagi.</p>
        <button class="btn-dark" id="btnCoba">Coba lagi</button>
      </li>`;
    $("btnCoba").addEventListener("click", init);
  }
}

if (requireLogin()) {
  tampilkanUser();
  $("btnLogout").addEventListener("click", logout);
  pasangEvent();
  init();
}