// ===== riwayat.js — halaman Riwayat (2 tab) =====
//   Tab 1  Monitoring & Kapasitas  → dihitung dari data pembacaan TPS (tps-data.js)
//   Tab 2  Aktivitas Pengangkutan  → data demo di bawah (nanti dari backend / halaman Pengangkutan)
import {
  getDataTPS,
  getStatus,
  hitungJarak,
  JAM_LABEL_6,
  formatWaktu,
  formatTanggal,
  formatDesimal,
} from "./tps-data.js";
import { requireLogin, tampilkanUser, logout } from "./session.js";

const $ = id => document.getElementById(id);
const UKURAN_HALAMAN = 8;

// ---------- 1. DATA ----------
// Aktivitas pengangkutan (demo). Nanti diisi saat petugas menandai pengangkutan selesai.
const DATA_AKTIVITAS = [
  { tanggal: "2026-11-20", tps: "TPS-02", petugas: "Petugas TPS", status: "selesai", waktu: "08:10" },
  { tanggal: "2026-11-20", tps: "TPS-01", petugas: "Petugas TPS", status: "selesai", waktu: "09:15" },
  { tanggal: "2026-11-19", tps: "TPS-03", petugas: "Petugas TPS", status: "selesai", waktu: "14:00" },
];

// ---------- 2. LABEL ----------
const SUMBER = {
  iot:      { label: "Sensor IoT", kelas: "badge-iot" },
  simulasi: { label: "Simulasi",   kelas: "badge-sim" },
};
const STATUS = {
  normal:  { label: "Normal",          kelas: "badge-normal" },
  hampir:  { label: "Hampir Penuh",    kelas: "badge-hampir" },
  penuh:   { label: "Penuh",           kelas: "badge-penuh" },
  selesai: { label: "Selesai diangkut", kelas: "badge-normal" },
};
const KOMP = { basah: "Basah", kering: "Kering" };

// Aman: kalau kunci tidak dikenal, tampilkan teks apa adanya (tidak error)
const badge = (peta, kunci) =>
  peta[kunci]
    ? `<span class="badge ${peta[kunci].kelas}">${peta[kunci].label}</span>`
    : `<span class="mut">${kunci ?? "—"}</span>`;
const tanda = `<span class="mut">—</span>`;

// ---------- 3. BANGUN BARIS (tab Monitoring & Kapasitas) ----------
function bangunKapasitas(tpsList) {
  const rows = [];
  tpsList.forEach(t => {
    const hari = t.diperbarui.slice(0, 10);
    const menit = String(new Date(t.diperbarui).getMinutes()).padStart(2, "0");
    JAM_LABEL_6.forEach((jam, i) => {
      ["basah", "kering"].forEach(j => {
        const persen = t.seri[j][i];
        const st = getStatus(persen);
        rows.push({
          waktu: `${hari}T${jam.slice(0, 2)}:${menit}:00`, tanggal: hari,
          tps: t.id, komp: j, persen,
          jarak: t.sumber === "iot" ? hitungJarak(persen) : null,
          statusKey: st.key, sumber: t.sumber,
        });
      });
    });
  });
  // terbaru dulu → TPS → basah sebelum kering
  return rows.sort((a, b) =>
    b.waktu.localeCompare(a.waktu) || a.tps.localeCompare(b.tps) || (a.komp === "basah" ? -1 : 1));
}

// ---------- 4. KONFIGURASI TAB ----------
const TABS = {
  kapasitas: {
    satuan: "rekaman",
    kolom: ["Tanggal & waktu", "TPS", "Kompartemen", "Kapasitas", "Jarak ketinggian", "Status", "Sumber data"],
    statusFilter: r => r.statusKey,
    opsiStatus: ["normal", "hampir", "penuh"],
    sel: r => [
      formatWaktu(r.waktu), r.tps, KOMP[r.komp], `${r.persen}%`,
      r.jarak == null ? tanda : `${formatDesimal(r.jarak)} cm`,
      badge(STATUS, r.statusKey), badge(SUMBER, r.sumber),
    ],
    teksCari: r => `${r.tps} ${KOMP[r.komp]} ${SUMBER[r.sumber]?.label ?? ""}`,
    catatan: rows => {
      const iot = [...new Set(rows.filter(r => r.sumber === "iot").map(r => r.tps))];
      return iot.length ? ` · Jarak hanya tersedia untuk Sensor IoT (${iot.join(", ")})` : "";
    },
  },
  pengangkutan: {
    satuan: "aktivitas",
    kolom: ["Tanggal pengangkutan", "TPS diangkut", "Petugas pengangkutan", "Status", "Waktu pengangkutan"],
    statusFilter: r => r.status,
    opsiStatus: ["selesai"],
    sel: r => [
      formatTanggal(r.tanggal), r.tps, r.petugas,
      badge(STATUS, r.status), r.waktu ?? r.mulai ?? tanda,   // r.mulai = format lama dari localStorage
    ],
    teksCari: r => `${r.tps} ${r.petugas ?? ""}`,
    catatan: () => "",
  },
};

// ---------- 5. STATE ----------
let tabAktif = "kapasitas";
let halaman = 1;
let daftarTPS = [];
const state = { kapasitas: [], pengangkutan: [] };

// ---------- 6. FILTER ----------
function terfilter() {
  const cfg = TABS[tabAktif];
  const q = $("q").value.trim().toLowerCase();
  const dari = $("tglDari").value, sampai = $("tglSampai").value;
  const fTPS = $("fTPS").value, fStatus = $("fStatus").value;

  return state[tabAktif].filter(r => {
    if (dari && r.tanggal < dari) return false;
    if (sampai && r.tanggal > sampai) return false;
    if (fTPS !== "semua" && r.tps !== fTPS) return false;
    if (fStatus !== "semua" && cfg.statusFilter(r) !== fStatus) return false;
    if (q && !cfg.teksCari(r).toLowerCase().includes(q)) return false;
    return true;
  });
}

function isiOpsi() {
  const cfg = TABS[tabAktif];
  const opsi = (nilai, teks) => `<option value="${nilai}">${teks}</option>`;
  const tpsSekarang = $("fTPS").value || "semua";

  $("fTPS").innerHTML = opsi("semua", "Semua TPS") + daftarTPS.map(t => opsi(t.id, t.id)).join("");
  $("fTPS").value = daftarTPS.some(t => t.id === tpsSekarang) ? tpsSekarang : "semua";
  $("fStatus").innerHTML = opsi("semua", "Semua status") + cfg.opsiStatus.map(k => opsi(k, STATUS[k].label)).join("");
}

// ---------- 7. RENDER ----------
function render() {
  const cfg = TABS[tabAktif];
  const rows = terfilter();
  const total = rows.length;
  const jmlHalaman = Math.max(1, Math.ceil(total / UKURAN_HALAMAN));
  halaman = Math.min(halaman, jmlHalaman);
  const awal = (halaman - 1) * UKURAN_HALAMAN;
  const potong = rows.slice(awal, awal + UKURAN_HALAMAN);

  $("jumlah").textContent = `${total} ${cfg.satuan}`;
  $("thead").innerHTML = cfg.kolom.map(k => `<th>${k}</th>`).join("");
  $("tbody").innerHTML = potong.length
    ? potong.map(r => `<tr>${cfg.sel(r).map(c => `<td>${c}</td>`).join("")}</tr>`).join("")
    : `<tr><td class="kosong" colspan="${cfg.kolom.length}">Tidak ada data yang cocok dengan filter.</td></tr>`;

  $("info").textContent = total
    ? `Menampilkan ${awal + 1}–${awal + potong.length} dari ${total} ${cfg.satuan}${cfg.catatan(rows)}`
    : "";
  renderPager(jmlHalaman);
}

function renderPager(jml) {
  const tombol = (isi, tujuan, { aktif = false, mati = false } = {}) =>
    `<button ${mati ? "disabled" : ""} class="${aktif ? "active" : ""}" data-page="${tujuan}">${isi}</button>`;
  const kiri = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`;
  const kanan = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;

  const jumlahNomor = 4;
  const awal = Math.max(1, Math.min(halaman - 2, jml - jumlahNomor + 1));
  const akhir = Math.min(jml, awal + jumlahNomor - 1);

  let html = tombol(kiri, halaman - 1, { mati: halaman === 1 });
  for (let p = awal; p <= akhir; p++) html += tombol(p, p, { aktif: p === halaman });
  html += tombol(kanan, halaman + 1, { mati: halaman === jml });
  $("pager").innerHTML = html;
}

// ---------- 8. TAB ----------
function pilihTab(nama, { reset = true } = {}) {
  tabAktif = nama;
  halaman = 1;
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === nama));
  isiOpsi();                       // filter status mengikuti tab
  if (reset) history.replaceState(null, "", nama === "kapasitas" ? location.pathname + location.search : `#${nama}`);
  render();
}

// ---------- 9. INIT ----------
async function init() {
  $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  const { tps } = await getDataTPS();   // ← nanti dari backend / Firebase
  daftarTPS = tps;
  state.kapasitas = bangunKapasitas(tps);

  let tersimpan = [];
  try { tersimpan = JSON.parse(localStorage.getItem("smarttps_aktivitas")) ?? []; } catch {}
  state.pengangkutan = [...tersimpan, ...DATA_AKTIVITAS].sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  // Rentang tanggal bawaan = mencakup semua data
  const semuaTgl = [...state.kapasitas, ...state.pengangkutan].map(r => r.tanggal).sort();
  $("tglDari").value = semuaTgl[0];
  $("tglSampai").value = semuaTgl[semuaTgl.length - 1];

  // ?tps=TPS-01 dari tautan "Lihat di Riwayat" (Monitoring)
  isiOpsi();
  const tpsParam = new URLSearchParams(location.search).get("tps");
  if (tpsParam && tps.some(t => t.id === tpsParam)) $("fTPS").value = tpsParam;

  pilihTab(location.hash.slice(1) === "pengangkutan" ? "pengangkutan" : "kapasitas", { reset: false });

  // Event
  $("tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");
    if (b) pilihTab(b.dataset.tab);
  });
  ["q", "tglDari", "tglSampai", "fTPS", "fStatus"].forEach(id =>
    $(id).addEventListener(id === "q" ? "input" : "change", () => { halaman = 1; render(); }));
  $("pager").addEventListener("click", e => {
    const b = e.target.closest("[data-page]");
    if (b && !b.disabled) { halaman = Number(b.dataset.page); render(); }
  });
  $("btnLogout")?.addEventListener("click", logout);
}

if (requireLogin()) { tampilkanUser(); init(); }