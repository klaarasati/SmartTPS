
import {
  getStatus,
  getStatusTPS,
  getDataTPS,
  getRingkasanMonitoringTPS,
  ambilSeri,
  BATAS_PENUH,
  formatDesimal,
  formatWaktu,
  formatWaktuPendek,
  formatTanggal,
  IKON,
} from "./tps-data.js";

import { renderPrediksiML } from "./ml-prediksi.js";
import { requireLogin, tampilkanUser, logout } from "./session.js";

const $ = id => document.getElementById(id);

const WARNA_TPS = ["#22a06b", "#3b82f6", "#8b5cf6"];

let semuaTPS = [];
let rentang = "6";
let charts = [];
let tpsAktif = null;

const namaKompartemen = jenis =>
  jenis === "basah" ? "Sampah Basah" : "Sampah Kering";

const badgeSumber = t => t.sumber === "iot"
  ? `<span class="badge badge-iot">Sensor IoT</span>`
  : `<span class="badge badge-sim">Simulasi</span>`;

const badgeKoneksi = t => {
  if (t.sumber !== "iot") {
    return `<span class="badge badge-sim">Simulasi Aktif</span>`;
  }

  const aktif = t.statusKoneksi === "aktif";

  return `
    <span class="badge ${aktif ? "badge-iot" : "badge-penuh"}">
      ${aktif ? "Perangkat Aktif" : "Perangkat Tidak Aktif"}
    </span>
  `;
};

function formatWaktuPanjang(waktu) {
  const tanggal = new Date(waktu);

  if (!waktu || Number.isNaN(tanggal.getTime())) {
    return "-";
  }

  const tgl = tanggal.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const jam = tanggal.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).replace(".", ":");

  return `${tgl}, ${jam} WIB`;
}


// ==================================================
// 4 KARTU RINGKASAN
// ==================================================

function renderMiniStats() {
  const hitungStatus = key =>
    semuaTPS.filter(t => getStatusTPS(t).key === key);

  const jmlIoT = semuaTPS.filter(t => t.sumber === "iot").length;

  const normal = hitungStatus("normal");
  const hampir = hitungStatus("hampir");
  const penuh = hitungStatus("penuh");

  const kartu = [
    {
      kelas: "hijau",
      ikon: IKON.pin,
      judul: "Total 3 TPS",
      nilai: semuaTPS.length,
      note: `${jmlIoT} Sensor IoT · ${semuaTPS.length - jmlIoT} Simulasi`,
    },
    {
      kelas: "hijau",
      ikon: IKON.cek,
      judul: "Normal",
      nilai: normal.length,
      note: normal.map(t => t.id).join(", ") || "Tidak ada TPS",
    },
    {
      kelas: "amber",
      ikon: IKON.alert,
      judul: "Hampir Penuh",
      nilai: hampir.length,
      note: hampir.map(t => t.id).join(", ") || "Tidak ada TPS",
    },
    {
      kelas: "merah",
      ikon: IKON.alert,
      judul: "Penuh",
      nilai: penuh.length,
      note: penuh.map(t => t.id).join(", ") || "Tidak ada TPS",
    },
  ];

  $("miniStats").innerHTML = kartu.map(k => `
    <div class="card mini-stat">
      <span class="mini-icon ${k.kelas}">${k.ikon}</span>
      <div>
        <div class="mini-label">${k.judul}</div>
        <div class="mini-value">${k.nilai}</div>
        <div class="mini-note">${k.note}</div>
      </div>
    </div>
  `).join("");
}


// ==================================================
// KARTU TPS
// ==================================================

function barisKompartemen(jenis, data) {
  const status = getStatus(data.persen);

  return `
    <div class="waste">
      <div class="waste-row">
        <span class="waste-icon ${jenis}">
          ${IKON[jenis]}
        </span>

        <span class="waste-label">
          ${namaKompartemen(jenis)}
        </span>

        <span class="waste-pct">
          ${formatDesimal(data.persen)}%
        </span>
      </div>

      <div class="bar">
        <div
          class="bar-fill ${status.key}"
          data-width="${data.persen}">
        </div>
      </div>

      <div class="waste-meta">
        <span class="badge badge-${status.key}">
          ${status.label}
        </span>
      </div>
    </div>
  `;
}


function renderKartuTPS() {
  $("tpsGrid").innerHTML = semuaTPS.map(t => `
    <a class="card tps-card tps-link" href="#${t.id}">
      <div class="tps-head">
        <div>
          <div class="tps-name">${t.id}</div>
          <div class="tps-sub">${t.nama}</div>
        </div>

        <div class="tps-badges">
          ${badgeSumber(t)}
          ${badgeKoneksi(t)}
        </div>
      </div>

      ${barisKompartemen("basah", t.basah)}
      ${barisKompartemen("kering", t.kering)}

      <div class="tps-meta tps-foot">
        <span class="waktu">
          ${IKON.jam} Diperbarui ${formatWaktu(t.diperbarui)}
        </span>

        <span class="detail-link">
          Lihat Detail ${IKON.kanan}
        </span>
      </div>
    </a>
  `).join("");
}


// ==================================================
// DETAIL TPS
// ==================================================

function renderDetail(t) {
  const iot = t.sumber === "iot";
  const perangkatAktif = t.statusKoneksi === "aktif";

  $("subTopbar").textContent =
    `Informasi kompartemen dan kondisi ${t.id}`;

  $("detailHead").innerHTML = `
    <a href="#" class="btn-outline btn-sm">
      ${IKON.kiri} Semua TPS
    </a>

    <div>
      <h2>${t.id}</h2>
      <p class="muted">${t.nama}</p>
    </div>
  `;

  // INFORMASI UMUM TPS
  $("detailInfo").innerHTML = `
    <div class="info-item">
      <span class="k">ID TPS</span>
      <strong>${t.id}</strong>
    </div>

    <div class="info-item">
      <span class="k">Sumber data</span>
      ${badgeSumber(t)}
    </div>

    <div class="info-item">
      <span class="k">Pembaruan terakhir</span>
      <strong>${formatWaktuPanjang(t.diperbarui)}</strong>
    </div>

    <div class="info-item">
      <span class="k">Status pemantauan</span>
      ${badgeKoneksi(t)}
    </div>
  `;

  // INFORMASI KOMPARTEMEN
  $("detailComp").innerHTML =
    renderKompartemenDetail(t, "basah") +
    renderKompartemenDetail(t, "kering");

  // GRAFIK DETAIL
  $("detailChartTitle").textContent =
    `Perkembangan kapasitas ${t.id}`;

  $("detailChartSub").textContent =
    `Sampah Basah dan Sampah Kering · ${formatTanggal(t.diperbarui)}`;

  // RIWAYAT MONITORING
  renderRiwayatDetail(t);

  // LINK RIWAYAT LENGKAP
  $("linkRiwayatTPS").href =
    `riwayat.html?tps=${encodeURIComponent(t.id)}`;
}


function renderKompartemenDetail(t, jenis) {
  const data = t[jenis];
  const status = getStatus(data.persen);

  const tinggiMaks = 25.57;
  const kapasitasMaks = 5.06;

  // Menghitung tinggi sampah berdasarkan persentase keterisian.
  const tinggiSampah = tinggiMaks * (data.persen / 100);

  return `
    <div class="card comp-card">

      <div class="comp-top">
        <div class="comp-title">
          <span class="waste-icon ${jenis}">
            ${IKON[jenis]}
          </span>
          ${namaKompartemen(jenis)}
        </div>

        <span class="badge badge-${status.key}">
          ${status.label}
        </span>
      </div>

      <div class="big">
        ${formatDesimal(data.persen)}%
        <small>keterisian</small>
      </div>

      <div class="bar">
        <div
          class="bar-fill ${status.key}"
          data-width="${Math.max(0, Math.min(100, data.persen))}">
        </div>
      </div>

      <div class="tiles">

        <div class="tile">
          <span>Ketinggian sampah</span>
          <strong>${formatDesimal(tinggiSampah)} cm</strong>
        </div>

        <div class="tile">
          <span>Ketinggian maksimum</span>
          <strong>${formatDesimal(tinggiMaks)} cm</strong>
        </div>

        <div class="tile">
          <span>Kapasitas maksimum</span>
          <strong>${formatDesimal(kapasitasMaks)} L</strong>
        </div>

        <div class="tile wide">
          <span>Status kompartemen</span>
          <strong>${status.label}</strong>
        </div>

      </div>
    </div>
  `;
}


// ==================================================
// RIWAYAT MONITORING DETAIL TPS
// ==================================================

function renderRiwayatDetail(t) {
  const container = $("detailRiwayat");

  if (!container) return;

  const riwayat = Array.isArray(t.riwayat)
    ? [...t.riwayat]
    : [];

  // Ambil data yang memiliki waktu valid.
  // Urutkan dari pembacaan terbaru.
  const terbaru = riwayat
    .filter(item =>
      item.waktu &&
      !Number.isNaN(new Date(item.waktu).getTime())
    )
    .sort(
      (a, b) =>
        new Date(b.waktu).getTime() -
        new Date(a.waktu).getTime()
    )
    .slice(0, 5);

  if (!terbaru.length) {
    container.innerHTML = `
      <div class="empty-state">
        <p>Belum ada riwayat monitoring untuk ${t.id}.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-wrap">
      <table class="tbl">
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Sampah Basah</th>
            <th>Sampah Kering</th>
          </tr>
        </thead>

        <tbody>
          ${terbaru.map(item => `
            <tr>
              <td>${formatWaktuPendek(item.waktu)}</td>
              <td>${formatDesimal(item.basah)}%</td>
              <td>${formatDesimal(item.kering)}%</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}


// ==================================================
// PENGATURAN GRAFIK
// ==================================================

function garis(nama, data, warna) {
  return {
    label: nama,
    data,
    borderColor: warna,
    backgroundColor: warna,
    borderWidth: 2,
    tension: 0.3,
    pointRadius: context =>
      context.dataIndex === data.length - 1 ? 3 : 0,
    pointHoverRadius: 4,
  };
}


function buatAmbang(jumlahLabel) {
  return {
    label: `Ambang penuh ${BATAS_PENUH}%`,
    data: Array(jumlahLabel).fill(BATAS_PENUH),
    borderColor: "#ef4444",
    borderDash: [4, 4],
    borderWidth: 1,
    pointRadius: 0,
    pointHoverRadius: 0,
  };
}


function buatChart(canvasId, labels, datasets) {
  const canvas = $(canvasId);

  if (!canvas) return;

  const chart = new Chart(canvas, {
    type: "line",
    data: { labels, datasets },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      interaction: {
        mode: "index",
        intersect: false,
      },

      plugins: {
        legend: { display: false },

        tooltip: {
          filter: item =>
            !item.dataset.label.startsWith("Ambang"),

          callbacks: {
            label: context =>
              `${context.dataset.label}: ${context.parsed.y}%`,
          },
        },
      },

      scales: {
        y: {
          min: 0,
          max: 100,
          ticks: {
            stepSize: 20,
            callback: value => `${value}%`,
            font: { size: 10 },
          },
          grid: { color: "#eef2ef" },
        },

        x: {
          grid: { display: false },
          ticks: {
            maxTicksLimit: 6,
            font: { size: 10 },
          },
        },
      },
    },
  });

  charts.push(chart);
}


// ==================================================
// GRAFIK TREN DAFTAR TPS
// ==================================================

function renderGrafikTren() {
  if (!semuaTPS.length) return;

  const semuaSeriBasah = semuaTPS.map(t => ({
    tps: t,
    seri: ambilSeri(t, "basah", rentang),
  }));

  const sumberLabel = semuaSeriBasah.find(
    item => item.seri.labels.length > 0
  );

  const labels = sumberLabel?.seri.labels ?? [];

  $("listChartSub").textContent =
    `Perkembangan kapasitas sampah pada ketiga TPS · Rentang ${
      rentang === "7" ? "7 hari" : `${rentang} jam`
    }`;

  $("listLegend").innerHTML =
    semuaTPS.map((t, i) => `
      <span>
        <i style="background:${WARNA_TPS[i]}"></i>
        ${t.id}
      </span>
    `).join("") +
    `<span>
      <i class="dash" style="--c:#ef4444"></i>
      Ambang penuh ${BATAS_PENUH}%
    </span>`;

  ["basah", "kering"].forEach(jenis => {
    const datasets = semuaTPS.map((t, i) => {
      const seri = ambilSeri(t, jenis, rentang);

      const data = seri.labels.length === labels.length
        ? seri.data
        : [];

      return garis(t.id, data, WARNA_TPS[i]);
    });

    datasets.push(buatAmbang(labels.length));

    buatChart(
      jenis === "basah" ? "chartBasah" : "chartKering",
      labels,
      datasets
    );
  });
}


// ==================================================
// GRAFIK DETAIL TPS
// ==================================================

function renderGrafikDetail(t) {
  const basah = ambilSeri(t, "basah", rentang);
  const kering = ambilSeri(t, "kering", rentang);

  buatChart("chartDetail", basah.labels, [
    garis("Sampah Basah", basah.data, "#22a06b"),
    garis("Sampah Kering", kering.data, "#3b82f6"),
    buatAmbang(basah.labels.length),
  ]);
}


// ==================================================
// PERBANDINGAN ANTAR-TPS
// ==================================================

function renderSnapshot() {
  if (!semuaTPS.length) return;

  $("snapSub").textContent =
    `Snapshot ${formatWaktu(semuaTPS[0].diperbarui).replace(", ", " · ")}`;

  const baris = (jenis, data) => `
    <div class="snap-row">
      <span>${jenis === "basah" ? "Basah" : "Kering"}</span>

      <div class="bar">
        <div
          class="bar-fill ${getStatus(data.persen).key}"
          data-width="${data.persen}">
        </div>
      </div>

      <span>${formatDesimal(data.persen)}%</span>
    </div>
  `;

  $("snapshot").innerHTML = semuaTPS.map(t => `
    <div class="snap-item">
      <div class="snap-head">
        <strong>${t.id}</strong>
        ${badgeSumber(t)}
      </div>

      ${baris("basah", t.basah)}
      ${baris("kering", t.kering)}
    </div>
  `).join("");
}


// ==================================================
// ANIMASI BAR
// ==================================================

function animasiBar() {
  requestAnimationFrame(() => {
    document.querySelectorAll(".bar-fill").forEach(el => {
      el.style.width = `${el.dataset.width}%`;
    });
  });
}


// ==================================================
// ROUTING DAFTAR DAN DETAIL
// ==================================================

function hancurkanCharts() {
  charts.forEach(chart => chart.destroy());
  charts = [];
}


function render() {
  if (!semuaTPS.length) return;

  const id = decodeURIComponent(
    location.hash.slice(1)
  ).toUpperCase();

  tpsAktif = semuaTPS.find(t => t.id === id) || null;

  const modeDetail = Boolean(tpsAktif);

  $("viewList").hidden = modeDetail;
  $("viewDetail").hidden = !modeDetail;

  hancurkanCharts();

  if (modeDetail) {
    renderDetail(tpsAktif);
    renderGrafikDetail(tpsAktif);
  } else {
    $("subTopbar").textContent =
      "Pantau kondisi dan kapasitas seluruh TPS secara real-time";

    renderMiniStats();
    renderKartuTPS();
    renderGrafikTren();
    renderSnapshot();
  }

  animasiBar();
  window.scrollTo({ top: 0 });
}


// ==================================================
// TOMBOL PERBARUI DAN MUAT DATA
// ==================================================

function setTombol(loading) {
  const tombol = $("btnRefresh");

  if (!tombol) return;

  tombol.disabled = loading;
  tombol.classList.toggle("loading", loading);

  tombol.innerHTML = loading
    ? "Memperbarui..."
    : `${IKON.refresh} Perbarui Data`;
}


async function muatData() {
  setTombol(true);

  try {
    const { tps } = await getDataTPS();

    semuaTPS = await getRingkasanMonitoringTPS(tps);

    if (!semuaTPS.length) {
      $("tpsGrid").innerHTML =
        `<p>Data TPS belum tersedia dari backend.</p>`;
      return;
    }

    render();

    // ML tetap menggunakan modul FastAPI yang sudah ada.
    if (!location.hash) {
      try {
        await renderPrediksiML();
      } catch (error) {
        console.error("Gagal memuat prediksi ML:", error);

        const areaML = $("hasilPrediksiML");

        if (areaML) {
          areaML.innerHTML =
            `<p>Prediksi ML belum dapat dimuat. Periksa koneksi layanan ML.</p>`;
        }
      }
    }

  } catch (error) {
    console.error("Gagal memuat Monitoring:", error);
    alert(`Gagal memuat data Monitoring: ${error.message}`);

  } finally {
    setTombol(false);
  }
}


// ==================================================
// EVENT LISTENER
// ==================================================

document.addEventListener("click", event => {
  const tombol = event.target.closest("[data-range]");

  if (!tombol) return;

  rentang = tombol.dataset.range;

  document.querySelectorAll("[data-range]").forEach(item => {
    item.classList.toggle(
      "active",
      item.dataset.range === rentang
    );
  });

  if (semuaTPS.length) {
    render();
  }
});


$("btnRefresh")?.addEventListener("click", muatData);

window.addEventListener("hashchange", render);


// ==================================================
// INIT
// ==================================================

$("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

if (requireLogin()) {
  tampilkanUser();
  $("btnLogout")?.addEventListener("click", logout);
  muatData();
}
