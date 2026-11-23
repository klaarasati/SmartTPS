// ===== dashboard.js — logika halaman Beranda =====
// Data, aturan status, dan helper ada di tps-data.js (dipakai bersama Monitoring).
import {
  BATAS_HAMPIR_PENUH,
  getStatus, getPrioritas, getDataTPS,
  formatEstimasi, formatWaktu, IKON,
} from "./tps-data.js";
import { requireLogin, tampilkanUser, logout } from "./session.js"; // BARU

// ---------- 5. RENDER ----------
function renderStats(tpsList, truk) {
  const perluPerhatian = tpsList.filter(t =>
    getStatus(t.basah.persen).key !== "normal" || getStatus(t.kering.persen).key !== "normal"
  );

  const keterangan = perluPerhatian.map(t => {
    const tertinggi = Math.max(t.basah.persen, t.kering.persen);
    return `${t.id} ${getStatus(tertinggi).label.toLowerCase()}`;
  }).join(" · ") || "Semua TPS dalam kondisi normal";

  const kartu = [
    { ikon: IKON.pin,   judul: "Total TPS Dipantau", nilai: `${tpsList.length} TPS`,
      catatan: "Semua TPS terpantau" },
    { ikon: IKON.alert, judul: "TPS Perlu Perhatian", nilai: `${perluPerhatian.length} TPS`,
      catatan: keterangan },
    { ikon: IKON.truk,  judul: "Truk Pengangkut", nilai: `${truk.jumlah} Unit`,
      catatan: `Siap beroperasi · maks. ${String(truk.kapasitasMaksL).replace(".", ",")} L` },
  ];

  document.getElementById("stats").innerHTML = kartu.map(k => `
    <div class="card stat-card">
      <div class="stat-top"><span class="stat-icon">${k.ikon}</span>${k.judul}</div>
      <div class="stat-value">${k.nilai}</div>
      <div class="stat-note">${k.catatan}</div>
    </div>`).join("");
}

function renderBaris(jenis, label, data) {
  const st = getStatus(data.persen);
  return `
    <div class="waste">
      <div class="waste-row">
        <span class="waste-icon ${jenis}">${IKON[jenis]}</span>
        <span class="waste-label">${label}</span>
        <span class="waste-pct">${data.persen}%</span>
      </div>
      <div class="bar"><div class="bar-fill ${st.key}" data-width="${data.persen}"></div></div>
      <div class="waste-meta">
        <span class="badge badge-${st.key}">${st.label}</span>
        <span class="eta">${formatEstimasi(data.estimasiJam)}</span>
      </div>
    </div>`;
}

function renderTPS(tpsList) {
  document.getElementById("tpsGrid").innerHTML = tpsList.map(t => `
    <article class="card tps-card">
      <div class="tps-head">
        <div>
          <div class="tps-name">${t.id}</div>
          <div class="tps-sub">${t.nama}</div>
        </div>
        <span class="badge ${t.sumber === "iot" ? "badge-iot" : "badge-sim"}">${t.sumber === "iot" ? "Sensor IoT" : "Simulasi"}</span>
      </div>
      ${renderBaris("basah", "Sampah Basah", t.basah)}
      ${renderBaris("kering", "Sampah Kering", t.kering)}
      <div class="tps-foot">${IKON.jam} Diperbarui: ${formatWaktu(t.diperbarui)}</div>
    </article>`).join("");

  // animasi bar
  requestAnimationFrame(() => {
    document.querySelectorAll(".bar-fill").forEach(el => (el.style.width = el.dataset.width + "%"));
  });
}

function renderPrioritas(tpsList) {
  const urut = [...tpsList].sort((a, b) =>
    Math.max(b.basah.persen, b.kering.persen) - Math.max(a.basah.persen, a.kering.persen)
  );

  document.getElementById("priorityList").innerHTML = urut.map((t, i) => {
    const p = getPrioritas(t);
    const mendekatiPenuh = Math.max(t.basah.persen, t.kering.persen) >= BATAS_HAMPIR_PENUH;

    // BARU: pilih kompartemen yang diperkirakan paling cepat penuh (Basah atau Kering)
    const kritis = t.basah.estimasiJam <= t.kering.estimasiJam
      ? { nama: "Basah", jam: t.basah.estimasiJam }
      : { nama: "Kering", jam: t.kering.estimasiJam };

    // Di Figma: "dalam 1 jam lagi" (minimal 1 jam, tidak pernah "kurang dari 1 jam")
    const jam = Math.max(1, Math.round(kritis.jam));
    const info = mendekatiPenuh
      ? `${kritis.nama} diperkirakan penuh dalam ${jam} jam lagi`
      : "Belum ada kompartemen yang mendekati penuh";
    return `
      <li>
        <span class="rank ${p.key}">${i + 1}</span>
        <div class="priority-info">
          <strong>${t.id}</strong>
          <p>Basah ${t.basah.persen}% · Kering ${t.kering.persen}%</p>
          <p>${info}</p>
        </div>
        <span class="badge badge-p ${p.key}">${p.label}</span>
      </li>`;
  }).join("");
}

function renderTanggal() {
  document.getElementById("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

// ---------- 6. INIT ----------
async function init() {
  renderTanggal();

  // BARU: tampilan loading
  const grid = document.getElementById("tpsGrid");
  grid.innerHTML = `<p class="muted state-msg">Memuat data TPS…</p>`;

  try {
    const { tps, truk } = await getDataTPS();
    renderStats(tps, truk);
    renderTPS(tps);
    renderPrioritas(tps);
  } catch (err) {
    // BARU: pesan error + tombol coba lagi
    console.error("Gagal memuat data TPS:", err);
    grid.innerHTML = `
      <div class="card state-msg">
        <p>Data TPS gagal dimuat. Periksa koneksi, lalu coba lagi.</p>
        <button class="btn-dark" id="btnCoba" style="margin-top:12px">Coba lagi</button>
      </div>`;
    document.getElementById("btnCoba").addEventListener("click", init);
  }
}

// BARU: halaman hanya jalan kalau sudah login
if (requireLogin()) {
  tampilkanUser();
  document.getElementById("btnLogout")?.addEventListener("click", logout);
  init();
}