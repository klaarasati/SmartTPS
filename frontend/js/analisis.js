import {
  getStatus, 
  getDataTPS, 
  getRingkasanMonitoringTPS,
  ambilSeri,
  BATAS_HAMPIR_PENUH, BATAS_PENUH,
  formatDesimal, formatWaktu, formatDurasi, IKON,
} from "./tps-data.js";

import { renderPrediksiML } from "./ml-prediksi.js";
import { requireLogin, tampilkanUser, logout } from "./session.js";

const $ = id => document.getElementById(id);
const WARNA_TPS = ["#22a06b", "#3b82f6", "#8b5cf6"]; // TPS-01, 02, 03
const nama = j => (j === "basah" ? "Sampah Basah" : "Sampah Kering");
const IKON_LAMPU = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`;

let semuaTPS = [];
let filter = "semua";
let rentang = "6";
let chart = null;

const warnaTPS = t => WARNA_TPS[semuaTPS.indexOf(t)];
const tampil = () => semuaTPS.filter(t => filter === "semua" || t.id === filter);
const badgeSumber = t => t.sumber === "iot"
  ? `<span class="badge badge-iot">Sensor IoT</span>`
  : `<span class="badge badge-sim">Simulasi</span>`;
const teksLaju = d => `Laju +${formatDesimal(d.laju)} pp/jam`;
const teksPenuh = jam =>
  jam < 1 ? "Penuh ± < 1 jam" : `Penuh ± ${formatDurasi(jam)}`;

// ---------- Grafik ----------
function renderLegend() {
  $("legend").innerHTML =
    tampil().map(t => `<span><i style="background:${warnaTPS(t)}"></i>${t.id}</span>`).join("") +
    `<span><i class="dash" style="--c:#ef4444"></i>Ambang ${BATAS_PENUH}%</span>`;
}

function gambarChart() {
  chart?.destroy();

  const aktif = tampil();
  if (!semuaTPS.length) return;

  const labels = ambilSeri(semuaTPS[0], "basah", rentang).labels;
  const datasets = [];

  aktif.forEach(t => {
    ["basah", "kering"].forEach(j => {
      const data = ambilSeri(t, j, rentang).data;
      datasets.push({
        label: `${t.id} · ${j === "basah" ? "Basah" : "Kering"}`,
        data,
        borderColor: warnaTPS(t),
        backgroundColor: warnaTPS(t),
        borderWidth: 2,
        tension: 0.3,
        borderDash: j === "kering" ? [6, 4] : [],
        pointRadius: c => (c.dataIndex === data.length - 1 ? 3 : 0),
        pointHoverRadius: 4,
      });
    });
  });

  datasets.push({
    label: `Ambang ${BATAS_PENUH}%`,
    data: Array(labels.length).fill(BATAS_PENUH),
    borderColor: "#ef4444",
    borderDash: [2, 3],
    borderWidth: 1,
    pointRadius: 0,
    pointHoverRadius: 0,
  });

  chart = new Chart($("chartTren"), {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          filter: i => !i.dataset.label.startsWith("Ambang"),
          callbacks: {
            label: c => `${c.dataset.label}: ${c.parsed.y}%`,
          },
        },
      },
      scales: {
        y: {
          min: 0,
          max: 100,
          ticks: {
            stepSize: 50,
            callback: v => v + "%",
            font: { size: 10 },
          },
          grid: { color: "#eef2ef" },
        },
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 6, font: { size: 10 } },
        },
      },
    },
  });
}

// ---------- Perbandingan antar-TPS ----------
function renderSnapshot() {
  $("snapSub").textContent =
    `Snapshot ${formatWaktu(semuaTPS[0].diperbarui).replace(", ", " · ")}`;

  const baris = (j, d) => `
    <div class="snap-row">
      <span>${j === "basah" ? "Basah" : "Kering"}</span>
      <div class="bar"><div class="bar-fill ${getStatus(d.persen).key}" data-width="${d.persen}"></div></div>
      <span>${d.persen}%</span>
    </div>`;

  $("snapshot").innerHTML = tampil().map(t => `
    <div class="snap-item">
      <div class="snap-head"><strong>${t.id}</strong>${badgeSumber(t)}</div>
      ${baris("basah", t.basah)}
      ${baris("kering", t.kering)}
    </div>`).join("");
}

// ---------- Kartu laju per TPS ----------
function renderLaju() {
  const komp = (j, d) => {
    const st = getStatus(d.persen);

    return `
      <div class="laju-comp">
        <div class="laju-top">
          ${IKON[j]}<span>${nama(j)}</span>
          <span class="badge badge-${st.key}">${st.label}</span>
        </div>
        <div class="laju-bottom">
          <span>${teksLaju(d)}</span>
          <strong class="${d.estimasiJam < 1 ? "danger" : ""}">
            ${teksPenuh(d.estimasiJam)}
          </strong>
        </div>
      </div>`;
  };

  $("lajuGrid").innerHTML = tampil().map(t => `
    <div class="card laju-card">
      <div class="laju-head"><h3>${t.id}</h3>${badgeSumber(t)}</div>
      ${komp("basah", t.basah)}
      ${komp("kering", t.kering)}
    </div>`).join("");
}

// ---------- Insight berdasarkan urutan prioritas backend ----------
function renderInsight() {
  if (semuaTPS.length < 2) {
    $("insight").innerHTML = "";
    return;
  }

  // Urutan dari getDataTPS sudah mengikuti prioritas backend.
  // Jangan mengurutkan ulang berdasarkan persentase di frontend.
  const [p1, p2, ...sisa] = semuaTPS;

  const terburuk = t =>
    t.basah.persen >= t.kering.persen ? "basah" : "kering";

  const kalimat = t => {
    const j = terburuk(t);
    const d = t[j];
    const est = d.estimasiJam < 1
      ? "kurang dari 1 jam"
      : `± ${Math.round(d.estimasiJam)} jam`;

    return { j, d, est };
  };

  const a = kalimat(p1);
  const b = kalimat(p2);

  const aman = sisa
    .filter(t =>
      Math.max(t.basah.persen, t.kering.persen) < BATAS_HAMPIR_PENUH
    )
    .map(t => t.id);

  const kapital = s => s.charAt(0).toUpperCase() + s.slice(1);

  let isi =
    `Kompartemen ${a.j} ${p1.id} berada pada ${a.d.persen}% ` +
    `dengan laju +${formatDesimal(a.d.laju)} pp/jam. ` +
    `${kapital(b.j)} ${p2.id} diperkirakan penuh dalam ${b.est}.`;

  if (aman.length) {
    isi += ` ${aman.join(", ")} belum masuk status hampir penuh.`;
  }

  $("insight").innerHTML = `
    <span class="insight-icon">${IKON_LAMPU}</span>
    <div>
      <strong>${p1.id} menjadi prioritas pertama; ${p2.id} perlu dipantau berikutnya.</strong>
      <p>${isi}</p>
      <p class="kecil">
        pp = poin persentase. Estimasi berdasarkan laju pertumbuhan
        yang dihitung oleh backend.
      </p>
    </div>`;
}

function render() {
  if (!semuaTPS.length) return;

  renderLegend();
  gambarChart();
  renderSnapshot();
  renderLaju();
  renderInsight();

  requestAnimationFrame(() =>
    document.querySelectorAll(".bar-fill").forEach(el => {
      el.style.width = el.dataset.width + "%";
    })
  );
}


// ---------- Init ----------
async function init() {
  try {
    $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const { tps } = await getDataTPS();
    semuaTPS = await getRingkasanMonitoringTPS(tps);

    if (!semuaTPS.length) {
      $("insight").innerHTML = "<p>Data TPS belum tersedia.</p>";
      return;
    }

    $("filterTPS").innerHTML =
      `<option value="semua">Semua TPS</option>` +
      tps.map(t => `<option value="${t.id}">${t.id}</option>`).join("");

    $("filterTPS").addEventListener("change", e => {
      filter = e.target.value;
      render();
    });

    document.querySelectorAll("[data-range]").forEach(b =>
      b.addEventListener("click", () => {
        rentang = b.dataset.range;
        document.querySelectorAll("[data-range]").forEach(x =>
          x.classList.toggle("active", x === b)
        );
        gambarChart();
      })
    );

    render();
    renderPrediksiML();

  } catch (error) {
    console.error("Gagal memuat Analisis Data:", error);
    $("insight").innerHTML =
      `<p>Gagal memuat data: ${error.message}</p>`;
  }
}

if (requireLogin()) {
  tampilkanUser();
  $("btnLogout")?.addEventListener("click", logout);
  init();
}
