
// ===== dashboard.js — logika halaman Beranda =====
// Data dan helper diambil dari tps-data.js.

import {
  BATAS_HAMPIR_PENUH,
  getStatus,
  getPrioritas,
  getDataTPS,
  formatEstimasi,
  formatDurasi,
  formatWaktu,
  IKON,
} from "./tps-data.js";

import {
  requireLogin,
  tampilkanUser,
  logout,
} from "./session.js";

// ---------- RENDER STATISTIK ----------

function renderStats(tpsList) {
  const perluPerhatian = tpsList.filter((t) => {
    return (
      getStatus(t.basah.persen).key !== "normal" ||
      getStatus(t.kering.persen).key !== "normal"
    );
  });

  const keterangan = perluPerhatian
    .map((t) => {
      const tertinggi = Math.max(t.basah.persen, t.kering.persen);
      return `${t.id} ${getStatus(tertinggi).label.toLowerCase()}`;
    })
    .join(" · ") || "Semua TPS dalam kondisi normal";

  const kartu = [
    {
      ikon: IKON.pin,
      judul: "Total TPS Dipantau",
      nilai: `${tpsList.length} TPS`,
      catatan: "Semua TPS terpantau",
    },
    {
      ikon: IKON.alert,
      judul: "TPS Perlu Perhatian",
      nilai: `${perluPerhatian.length} TPS`,
      catatan: keterangan,
    },
  ];

  document.getElementById("stats").innerHTML = kartu
    .map((k) => `
      <div class="card stat-card">
        <div class="stat-top">
          <span class="stat-icon">${k.ikon}</span>
          ${k.judul}
        </div>
        <div class="stat-value">${k.nilai}</div>
        <div class="stat-note">${k.catatan}</div>
      </div>
    `)
    .join("");
}

// ---------- RENDER KOMPARTEMEN ----------

function renderBaris(jenis, label, data) {
  const persen = Number(data.persen) || 0;
  const st = getStatus(persen);

  return `
    <div class="waste">
      <div class="waste-row">
        <span class="waste-icon ${jenis}">${IKON[jenis]}</span>
        <span class="waste-label">${label}</span>
        <span class="waste-pct">${persen}%</span>
      </div>

      <div class="bar">
        <div
          class="bar-fill ${st.key}"
          data-width="${Math.min(100, Math.max(0, persen))}"
        ></div>
      </div>

      <div class="waste-meta">
        <span class="badge badge-${st.key}">${st.label}</span>
        <span class="eta">${formatEstimasi(data.estimasiJam)}</span>
      </div>
    </div>
  `;
}

// ---------- RENDER KARTU TPS ----------

function renderTPS(tpsList) {
  document.getElementById("tpsGrid").innerHTML = tpsList
    .map((t) => `
      <article class="card tps-card">
        <div class="tps-head">
          <div>
            <div class="tps-name">${t.id}</div>
            <div class="tps-sub">${t.nama}</div>
          </div>

          <span class="badge ${t.sumber === "iot" ? "badge-iot" : "badge-sim"}">
            ${t.sumber === "iot" ? "Sensor IoT" : "Simulasi"}
          </span>
        </div>

        ${renderBaris("basah", "Sampah Basah", t.basah)}
        ${renderBaris("kering", "Sampah Kering", t.kering)}

        <div class="tps-foot">
          ${IKON.jam} Diperbarui: ${formatWaktu(t.diperbarui)}
        </div>
      </article>
    `)
    .join("");

  // Animasi progress bar
  requestAnimationFrame(() => {
    document.querySelectorAll(".bar-fill").forEach((el) => {
      el.style.width = `${el.dataset.width}%`;
    });
  });
}

// ---------- RENDER PRIORITAS ----------

function renderPrioritas(tpsList) {
  // Urutan tpsList mengikuti hasil pengurutan prioritas dari backend.
  document.getElementById("priorityList").innerHTML = tpsList
    .map((t, i) => {
      const p = getPrioritas(t);

      const basahJam = Number(t.basah.estimasiJam);
      const keringJam = Number(t.kering.estimasiJam);

      const kandidat = [
        { nama: "Basah", jam: basahJam },
        { nama: "Kering", jam: keringJam },
      ].filter((item) => Number.isFinite(item.jam) && item.jam >= 0);

      kandidat.sort((a, b) => a.jam - b.jam);

      const kritis = kandidat[0];
      const tertinggi = Math.max(
        Number(t.basah.persen) || 0,
        Number(t.kering.persen) || 0
      );

      const mendekatiPenuh = tertinggi >= BATAS_HAMPIR_PENUH;

      let info = "Belum ada kompartemen yang mendekati penuh";

      if (mendekatiPenuh && kritis) {
        info = `${kritis.nama} diperkirakan penuh dalam ${formatDurasi(kritis.jam)}`;
      } else if (mendekatiPenuh) {
        info = "Kompartemen memerlukan perhatian";
      }

      return `
        <li>
          <span class="rank ${p.key}">${i + 1}</span>

          <div class="priority-info">
            <strong>${t.id}</strong>
            <p>Basah ${t.basah.persen}% · Kering ${t.kering.persen}%</p>
            <p>${info}</p>
          </div>

          <span class="badge badge-p ${p.key}">
            ${p.label}
          </span>
        </li>
      `;
    })
    .join("");
}

// ---------- TANGGAL ----------

function renderTanggal() {
  document.getElementById("todayDate").textContent =
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
}

// ---------- INIT ----------

async function init() {
  renderTanggal();

  const grid = document.getElementById("tpsGrid");

  grid.innerHTML = `
    <p class="muted state-msg">Memuat data TPS…</p>
  `;

  try {
    const { tps } = await getDataTPS();

    renderStats(tps);
    renderTPS(tps);
    renderPrioritas(tps);
  } catch (err) {
    console.error("Gagal memuat data TPS:", err);

    grid.innerHTML = `
      <div class="card state-msg">
        <p>Data TPS gagal dimuat. Periksa koneksi, lalu coba lagi.</p>
        <button class="btn-dark" id="btnCoba" style="margin-top:12px">
          Coba lagi
        </button>
      </div>
    `;

    document.getElementById("btnCoba").addEventListener("click", init);
  }
}

// ---------- LOGIN ----------

if (requireLogin()) {
  tampilkanUser();
  document.getElementById("btnLogout")?.addEventListener("click", logout);
  init();
}
