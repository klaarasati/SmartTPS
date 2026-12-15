import {
  BATAS_HAMPIR_PENUH,
  getStatus,
  getPrioritas,
  getDataTPS,
  formatWaktu,
  IKON,
} from "./tps-data.js";

import {
  requireLogin,
  tampilkanUser,
  logout,
} from "./session.js";

import { ambilPrediksiML } from "./ml-prediksi.js";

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

function renderBaris(jenis, label, data, prediksi = null) {
  const persen = Number(data.persen) || 0;
  const persenTampil = persen.toFixed(2);
  const st = getStatus(persen);

  const informasiPrediksi = prediksi
  ? `
    <div class="ml-ringkasan">
      <span class="ml-ringkasan-label">
        Perkiraan keterisian 1 jam mendatang
      </span>
      <span class="ml-ringkasan-value">
        ${Number(prediksi.prediksi_persen).toFixed(0)}%
      </span>
    </div>
  `
  : "";

  return `
    <div class="waste">
      <div class="waste-row">
        <span class="waste-icon ${jenis}">${IKON[jenis]}</span>
        <span class="waste-label">${label}</span>
        <span class="waste-pct">${persenTampil}%</span>
      </div>

      <div class="bar">
        <div
          class="bar-fill ${st.key}"
          data-width="${Math.min(100, Math.max(0, persen))}"
        ></div>
      </div>

      <div class="waste-meta">
        <span class="badge badge-${st.key}">${st.label}</span>
      </div>

      ${informasiPrediksi}
    </div>
  `;
}

// ---------- RENDER KARTU TPS ----------

function renderTPS(tpsList, prediksiMap) {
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

        ${renderBaris(
          "basah",
          "Sampah Basah",
          t.basah,
          prediksiMap.get(`${t.id}-basah`)
        )}

        ${renderBaris(
          "kering",
          "Sampah Kering",
          t.kering,
          prediksiMap.get(`${t.id}-kering`)
        )}

        <div class="tps-foot">
          ${IKON.jam} Diperbarui: ${formatWaktu(t.diperbarui)}
        </div>
      </article>
    `)
    .join("");

  requestAnimationFrame(() => {
    document.querySelectorAll(".bar-fill").forEach((el) => {
      el.style.width = `${el.dataset.width}%`;
    });
  });
}

// ---------- RENDER PRIORITAS ----------

function renderPrioritas(tpsList) {
  document.getElementById("priorityList").innerHTML = tpsList
    .map((t, i) => {
      const p = getPrioritas(t);

      const basah = Number(t.basah.persen) || 0;
      const kering = Number(t.kering.persen) || 0;
      const tertinggi = Math.max(basah, kering);

      const basahTampil = basah.toFixed(2);
      const keringTampil = kering.toFixed(2);
      const tertinggiTampil = tertinggi.toFixed(2);

      const kompartemenTertinggi =
        basah >= kering ? "Basah" : "Kering";

      let info = `Keterisian tertinggi: ${kompartemenTertinggi} ${tertinggi}%.`;

      if (tertinggi >= BATAS_HAMPIR_PENUH) {
        info = `Perlu perhatian: ${kompartemenTertinggi} ${tertinggi}%.`;
      }

      return `
        <li>
          <span class="rank ${p.key}">${i + 1}</span>

          <div class="priority-info">
            <strong>${t.id}</strong>
            <p>Basah ${basahTampil}% · Kering ${keringTampil}%</p>
            <p>${info.replace(`${tertinggi}%`, `${tertinggiTampil}%`)}</p>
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
    
    let hasilML = [];
    
    try {
      hasilML = await ambilPrediksiML();
    } catch (error) {
      console.error("Prediksi ML tidak tersedia:", error);
    }
    
    const prediksiMap = new Map(
      hasilML.map(item => [
        `${item.tps}-${item.kompartemen}`,
        item,
      ])
    );
    
    renderStats(tps);
    renderTPS(tps, prediksiMap);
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
