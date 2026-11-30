import { requireLogin, tampilkanUser, logout } from "./session.js";
import {
  getStatus, getStatusTPS, getDataTPS, ambilSeri,
  estimasiNilai, estimasiSingkat, hitungJarak, formatDesimal,
  formatWaktu, formatWaktuPendek, formatTanggal, IKON,
} from "./tps-data.js";

const $ = id => document.getElementById(id);
const WARNA_TPS = ["#22a06b", "#3b82f6", "#8b5cf6"]; // TPS-01, 02, 03
const label = j => (j === "basah" ? "Sampah Basah" : "Sampah Kering");

let semuaTPS = [];
let tpsAktif = null;   // null = tampilan daftar
let rentang = "6";
let charts = [];

// ---------- Komponen kecil ----------
const badgeStatus = persen => { const s = getStatus(persen); return `<span class="badge badge-${s.key}">${s.label}</span>`; };
const badgeSumber = t => t.sumber === "iot"
  ? `<span class="badge badge-iot">Sensor IoT</span>`
  : `<span class="badge badge-sim">Simulasi</span>`;

// Format panjang untuk strip info detail: "21 November 2026, 10:24 WIB"
function formatWaktuPanjang(iso) {
  const d = new Date(iso);
  const tgl = d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  const jam = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }).replace(".", ":");
  return `${tgl}, ${jam} WIB`;
}

// Ketinggian sampah dari dasar penampung (cm), dihitung berdasarkan persentase kapasitas.
const teksJarak = persen => `${formatDesimal(hitungJarak(persen))} cm`;

// ---------- TAMPILAN DAFTAR ----------
function renderMiniStats() {
  const ids = key => semuaTPS.filter(t => getStatusTPS(t).key === key);
  const ket = list => list.map(t => {
    const j = t.basah.persen >= t.kering.persen ? "basah" : "kering";
    return `${t.id} · ${j === "basah" ? "Basah" : "Kering"} ${t[j].persen}%`;
  }).join(", ") || "—";

  const jmlIoT = semuaTPS.filter(t => t.sumber === "iot").length;
  const normal = ids("normal"), hampir = ids("hampir"), penuh = ids("penuh");

  const kartu = [
    { kelas: "hijau", ikon: IKON.pin,   judul: "Total TPS",   nilai: semuaTPS.length, note: `${jmlIoT} Sensor IoT · ${semuaTPS.length - jmlIoT} Simulasi` },
    { kelas: "hijau", ikon: IKON.cek,   judul: "Normal",      nilai: normal.length,   note: normal.map(t => t.id).join(", ") || "—" },
    { kelas: "amber", ikon: IKON.alert, judul: "Hampir Penuh", nilai: hampir.length,  note: ket(hampir) },
    { kelas: "merah", ikon: IKON.alert, judul: "Penuh",       nilai: penuh.length,    note: ket(penuh) },
  ];
  $("miniStats").innerHTML = kartu.map(k => `
    <div class="card mini-stat">
      <span class="mini-icon ${k.kelas}">${k.ikon}</span>
      <div>
        <div class="mini-label">${k.judul}</div>
        <div class="mini-value">${k.nilai} TPS</div>
        <div class="mini-note">${k.note}</div>
      </div>
    </div>`).join("");
}

function barisKompartemen(jenis, d) {
  const st = getStatus(d.persen);
  return `
    <div class="waste">
      <div class="waste-row">
        <span class="waste-icon ${jenis}">${IKON[jenis]}</span>
        <span class="waste-label">${label(jenis)}</span>
        <span class="waste-pct">${d.persen}%</span>
      </div>
      <div class="bar"><div class="bar-fill ${st.key}" data-width="${d.persen}"></div></div>
      <div class="waste-meta">
        <span class="badge badge-${st.key}">${st.label}</span>
        <span class="eta">${estimasiSingkat(d.estimasiJam)}</span>
      </div>
    </div>`;
}

function renderKartuTPS() {
  // Baris "ESP32 + 2× HC-SR04 · Firebase RTDB" sudah dihapus (tidak ada di Figma)
  $("tpsGrid").innerHTML = semuaTPS.map(t => `
    <a class="card tps-card tps-link" href="#${t.id}">
      <div class="tps-head">
        <div>
          <div class="tps-name">${t.id}</div>
          <div class="tps-sub">${t.nama}</div>
        </div>
        ${badgeSumber(t)}
      </div>
      ${barisKompartemen("basah", t.basah)}
      ${barisKompartemen("kering", t.kering)}
      <div class="tps-meta tps-foot">
        <span class="waktu">${IKON.jam} Diperbarui ${formatWaktu(t.diperbarui)}</span>
        <span class="detail-link">Detail ${IKON.kanan}</span>
      </div>
    </a>`).join("");
}

function renderTabelDaftar() {
  const rows = [];

  semuaTPS.forEach(t => {
    // Riwayat diurutkan dari yang paling lama ke terbaru.
    const r = t.riwayat?.[t.riwayat.length - 1];

    if (!r) return;

    ["basah", "kering"].forEach(j => rows.push(`
      <tr>
        <td>${formatWaktu(r.waktu)}</td>
        <td>${t.id}</td>
        <td>${j === "basah" ? "Basah" : "Kering"}</td>
        <td>${formatDesimal(r[j])}%</td>
        <td>${badgeStatus(r[j])}</td>
        <td>${badgeSumber(t)}</td>
      </tr>`));
  });

  $("tblList").innerHTML = rows.length
    ? rows.join("")
    : `<tr><td colspan="6" class="tabel-kosong">Belum ada riwayat pembacaan.</td></tr>`;
}

// ---------- TAMPILAN DETAIL ----------
function kartuKompartemen(t, jenis) {
  const d = t[jenis];
  const st = getStatus(d.persen);

  return `
    <div class="card comp-card">
      <div class="comp-top">
        <div class="comp-title"><span class="waste-icon ${jenis}">${IKON[jenis]}</span>${label(jenis)}</div>
        <span class="badge badge-${st.key}">${st.label}</span>
      </div>
      <div class="big">${d.persen}%<small>kapasitas terisi</small></div>
      <div class="bar"><div class="bar-fill ${st.key}" data-width="${d.persen}"></div></div>
      <div class="tiles">
        <div class="tile"><span>Estimasi menuju penuh 100%</span><strong class="${d.estimasiJam < 1 ? "danger" : ""}">${estimasiNilai(d.estimasiJam)}</strong></div>
        <div class="tile"><span>Pembacaan terakhir</span><strong>${formatWaktuPendek(t.diperbarui)}</strong></div>
        <div class="tile"><span>Ketinggian sampah</span><strong>${teksJarak(d.persen)}</strong></div>
        <div class="tile">
          <span>Total Volume Tempat Sampah</span>
          <b>16,38 Liter</b>
        </div>
      </div>
    </div>`;
}

function renderDetail(t) {
  const iot = t.sumber === "iot";
  $("subTopbar").textContent = `Detail kapasitas dua kompartemen · ${t.id}`;

  $("detailHead").innerHTML = `
    <a href="#" class="btn-outline btn-sm">${IKON.kiri} Semua TPS</a>
    <div><h2>${t.id}</h2><p class="muted">${t.nama}</p></div>`;

  // 4 item sesuai Figma (item "Informasi sumber" dihapus)
  $("detailInfo").innerHTML = `
    <div class="info-item"><span class="k">ID TPS</span><strong>${t.id}</strong></div>
    <div class="info-item"><span class="k">Sumber data</span>${badgeSumber(t)}</div>
    <div class="info-item"><span class="k">Pembaruan terakhir</span><strong>${formatWaktuPanjang(t.diperbarui)}</strong></div>
    <div class="info-item"><span class="k">Status pemantauan</span>
      <span class="badge ${iot ? "badge-iot" : "badge-sim"}">${iot ? "Pemantauan sensor aktif" : "Simulasi aktif"}</span></div>`;

  $("detailComp").innerHTML = kartuKompartemen(t, "basah") + kartuKompartemen(t, "kering");

  $("detailChartTitle").textContent = `Perkembangan kapasitas ${t.id}`;
  $("detailChartSub").textContent = `Sampah Basah dan Sampah Kering · ${formatTanggal(t.diperbarui)}`;
  $("detailTblTitle").textContent = `Riwayat pembacaan ${t.id}`;
  $("linkRiwayatTPS").innerHTML = `Lihat di Riwayat ${IKON.kanan}`;
  $("linkRiwayatTPS").href = `riwayat.html?tps=${t.id}`;

  const rows = [];
  
  (t.riwayat ?? []).forEach(r => {
    ["basah", "kering"].forEach(j => rows.push(`
      <tr>
      <td>${formatWaktu(r.waktu)}</td>
      <td>${j === "basah" ? "Basah" : "Kering"}</td>
      <td>${teksJarak(r[j])}</td>
      <td>${formatDesimal(r[j])}%</td>
      <td>${badgeStatus(r[j])}</td>
      <td>${badgeSumber(t)}</td>
    </tr>`));
});

$("tblDetail").innerHTML = rows.length
  ? rows.join("")
  : `<tr><td colspan="6" class="tabel-kosong">Belum ada riwayat pembacaan.</td></tr>`;
}

// ---------- GRAFIK (Chart.js) ----------
function garis(nama, data, warna) {
  return {
    label: nama, data, borderColor: warna, backgroundColor: warna,
    borderWidth: 2, tension: 0.3,
    pointRadius: c => (c.dataIndex === data.length - 1 ? 3 : 0), pointHoverRadius: 4,
  };
}
const ambang = n => ({
  label: "Ambang penuh 85%", data: Array(n).fill(85),
  borderColor: "#ef4444", borderDash: [4, 4], borderWidth: 1, pointRadius: 0, pointHoverRadius: 0,
});

function buatChart(canvasId, labels, datasets) {
  charts.push(new Chart($(canvasId), {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          filter: i => !i.dataset.label.startsWith("Ambang"),
          callbacks: { label: c => `${c.dataset.label}: ${c.parsed.y}%` },
        },
      },
      scales: {
        y: { min: 0, max: 100, ticks: { stepSize: 50, callback: v => v + "%", font: { size: 10 } }, grid: { color: "#eef2ef" } },
        x: { grid: { display: false }, ticks: { maxTicksLimit: 6, font: { size: 10 } } },
      },
    },
  }));
}


function gambarChart() {
  charts.forEach(c => c.destroy());
  charts = [];

  if (tpsAktif) {
    const b = ambilSeri(tpsAktif, "basah", rentang);
    const k = ambilSeri(tpsAktif, "kering", rentang);

    buatChart("chartDetail", b.labels, [
      garis("Sampah Basah", b.data, "#22a06b"),
      garis("Sampah Kering", k.data, "#3b82f6"),
      ambang(b.labels.length),
    ]);
    return;
  }

  ["basah", "kering"].forEach(j => {
    const semuaSeri = semuaTPS.map(t => ({
      tps: t,
      seri: ambilSeri(t, j, rentang),
    }));

    const sumberLabel = semuaSeri.find(
      item => item.seri.labels.length > 0
    );

    const labels = sumberLabel?.seri.labels ?? [];

    const sets = semuaSeri.map(({ tps, seri }, i) => {
      const data = seri.labels.length === labels.length
        ? seri.data
        : [];

      return garis(tps.id, data, WARNA_TPS[i]);
    });

    sets.push(ambang(labels.length));

    buatChart(
      j === "basah" ? "chartBasah" : "chartKering",
      labels,
      sets
    );
  });
}

function animasiBar() {
  requestAnimationFrame(() =>
    document.querySelectorAll(".bar-fill").forEach(el => (el.style.width = el.dataset.width + "%")));
}

// ---------- ROUTING (hash) ----------
function render() {
  const id = decodeURIComponent(location.hash.slice(1)).toUpperCase();
  tpsAktif = semuaTPS.find(t => t.id === id) || null;

  $("viewList").hidden = !!tpsAktif;
  $("viewDetail").hidden = !tpsAktif;

  if (tpsAktif) {
    renderDetail(tpsAktif);
  } else {
    $("subTopbar").textContent = "Pantau kapasitas dua kompartemen di setiap TPS";
    renderMiniStats();
    renderKartuTPS();
    renderTabelDaftar();
    $("listChartSub").textContent = `Kapasitas tiap kompartemen pada ketiga TPS · ${formatTanggal(semuaTPS[0].diperbarui)}`;
    $("listLegend").innerHTML =
      semuaTPS.map((t, i) => `<span><i style="background:${WARNA_TPS[i]}"></i>${t.id}</span>`).join("") +
      `<span><i class="dash" style="--c:#ef4444"></i>Ambang penuh 85%</span>`;
    $("lblBasah").innerHTML = `${IKON.basah} Sampah Basah`;
    $("lblKering").innerHTML = `${IKON.kering} Sampah Kering`;
    $("linkRiwayatSemua").innerHTML = `Lihat semua riwayat ${IKON.kanan}`;
  }
  gambarChart();
  animasiBar();
  window.scrollTo({ top: 0 });
}

// ---------- INIT ----------
const setTombol = (loading) => {
  const b = $("btnRefresh");
  b.disabled = loading;
  b.classList.toggle("loading", loading);
  b.innerHTML = `${IKON.refresh} ${loading ? "Memperbarui…" : "Perbarui data"}`;
};

async function muatData() {
  setTombol(true);
  const { tps } = await getDataTPS();   // ← nanti dari Firebase
  semuaTPS = tps;
  render();
  setTimeout(() => setTombol(false), 400);
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-range]");
  if (!b) return;
  rentang = b.dataset.range;
  document.querySelectorAll("[data-range]").forEach(x => x.classList.toggle("active", x.dataset.range === rentang));
  gambarChart();
});
$("btnRefresh").addEventListener("click", muatData);
window.addEventListener("hashchange", render);

$("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric"
});

if (requireLogin()) {
  tampilkanUser();
  $("btnLogout")?.addEventListener("click", logout);
  muatData();
}