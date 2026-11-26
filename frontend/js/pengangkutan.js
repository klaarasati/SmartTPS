
import {
  getRencanaPengangkutan,
  getRiwayatPengangkutan,
  tandaiDiangkut,
  getNamaPetugas,
  getStatusTPS,
  formatTanggal,
  formatDurasi,
  IKON,
} from "./tps-data.js";

import {
  requireLogin,
  tampilkanUser,
  logout,
} from "./session.js";

const $ = id => document.getElementById(id);

// ---------- 1. KONSTANTA & HELPER ----------
const KOMP = {
  basah: "Basah",
  kering: "Kering",
};

const BADGE_SUMBER = {
  iot: ["badge-iot", "Sensor IoT"],
  simulasi: ["badge-sim", "Simulasi"],
};

const BADGE_PRIORITAS = {
  tinggi: "badge-penuh",
  sedang: "badge-hampir",
  rendah: "badge-normal",
};

const esc = s =>
  String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));

const estimasi = jam =>
  jam < 1
    ? "penuh ± < 1 jam"
    : `penuh ± ${formatDurasi(jam)}`;

// ---------- 2. STATE ----------
let rencana = [];
let riwayat = [];
let tabAktif = "perlu";

const perlu = () => rencana.filter(t => !t.sudahDiangkut);

// ---------- 3. RENDER ----------

function renderStatus() {
  $("statusRencana").innerHTML = perlu().length
    ? `<span class="badge badge-normal">Rencana siap dijalankan</span>`
    : `<span class="badge badge-normal">Semua TPS sudah diangkut</span>`;
}

function renderUrutan() {
  const daftar = perlu().slice(0, 3);

  const langkah = daftar.length
    ? daftar.map((t, i) => {
        const normal = getStatusTPS(t).key === "normal";

        const ket = normal
          ? "Belum perlu diangkut"
          : `${KOMP.basah} ${t.basah.persen}% · ${KOMP.kering} ${t.kering.persen}%`;

        return `
          ${i ? `<span class="urutan-panah">${IKON.kanan}</span>` : ""}
          <div class="langkah ${normal ? "off" : ""}">
            <span class="langkah-no">${i + 1}</span>
            <div>
              <strong>${esc(t.id)}</strong>
              <span>${ket}</span>
            </div>
          </div>
        `;
      }).join("")
    : `<p class="urutan-kosong">Tidak ada TPS yang menunggu pengangkutan.</p>`;

  $("urutan").innerHTML = `
    <div class="urutan-judul">
      <strong>Urutan pengangkutan rekomendasi</strong>
      <p>Berdasarkan kapasitas, status, dan estimasi penuh</p>
    </div>
    <div class="urutan-langkah">${langkah}</div>
  `;
}

function sel(t, jenis) {
  const d = t[jenis];

  return `
    <span class="nilai ${d.persen >= 90 ? "merah" : ""}">
      ${d.persen}%
    </span>
    <span class="nilai-sub">${estimasi(d.estimasiJam)}</span>
  `;
}

function tabelPerlu() {
  const baris = perlu().map((t, i) => {
    const [kelasSumber, labelSumber] =
      BADGE_SUMBER[t.sumber] ?? BADGE_SUMBER.simulasi;

    return `
      <tr>
        <td class="kol-no">
          <span class="rank">${i + 1}</span>
        </td>

        <td>
          <span class="tps-id">${esc(t.id)}</span>
          <span class="badge ${kelasSumber}">${labelSumber}</span>
        </td>

        <td>${sel(t, "basah")}</td>
        <td>${sel(t, "kering")}</td>

        <td>
          <span class="badge ${BADGE_PRIORITAS[t.prioritas.key]}">
            ${t.prioritas.label}
          </span>
        </td>

        <td>
          <button type="button" class="btn-aksi" data-tandai="${esc(t.id)}">
            Tandai sudah diangkut
          </button>
        </td>

        <td class="hint">Tekan setelah sampah diambil</td>
      </tr>
    `;
  }).join("");

  return `
    <table class="tabel">
      <thead>
        <tr>
          <th>No</th>
          <th>TPS</th>
          <th>Sampah ${KOMP.basah}</th>
          <th>Sampah ${KOMP.kering}</th>
          <th>Status prioritas</th>
          <th>Status pengangkutan</th>
          <th></th>
        </tr>
      </thead>

      <tbody>
        ${
          baris ||
          `<tr>
            <td class="tabel-kosong" colspan="7">
              Semua TPS sudah diangkut. Lihat tab Sudah Diangkut untuk riwayatnya.
            </td>
          </tr>`
        }
      </tbody>
    </table>
  `;
}

function tabelSudah() {
  const selesai = riwayat.filter(r => r.status === "selesai");

  const baris = selesai.map(r => {
    const waktuPengangkutan = r.waktu_pengangkutan ?? r.tanggal;

    const tanggal = waktuPengangkutan
      ? formatTanggal(waktuPengangkutan)
      : "—";

    const jam = waktuPengangkutan
      ? new Date(waktuPengangkutan).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      : "—";

    return `
      <tr>
        <td>${esc(tanggal)}</td>
        <td>${esc(r.tps_id ?? r.tps ?? "—")}</td>
        <td>${esc(r.petugas ?? "—")}</td>
        <td>
          <span class="badge badge-normal">Selesai diangkut</span>
        </td>
        <td>${esc(r.waktu ?? r.mulai ?? jam)}</td>
      </tr>
    `;
  }).join("");

  return `
    <table class="tabel">
      <thead>
        <tr>
          <th>Tanggal pengangkutan</th>
          <th>TPS diangkut</th>
          <th>Petugas pengangkutan</th>
          <th>Status</th>
          <th>Waktu pengangkutan</th>
        </tr>
      </thead>

      <tbody>
        ${
          baris ||
          `<tr>
            <td class="tabel-kosong" colspan="5">
              Belum ada pengangkutan yang tercatat.
            </td>
          </tr>`
        }
      </tbody>
    </table>
  `;
}

function renderKartu() {
  document.querySelectorAll(".seg-btn").forEach(b => {
    const aktif = b.dataset.tab === tabAktif;

    b.classList.toggle("active", aktif);
    b.setAttribute("aria-selected", String(aktif));
  });

  $("tabelWrap").innerHTML =
    tabAktif === "perlu" ? tabelPerlu() : tabelSudah();

  $("catatan").hidden = tabAktif !== "perlu";
}

function render() {
  renderStatus();
  renderUrutan();
  renderKartu();
}

// ---------- 4. AKSI ----------

function toast(teks, galat = false) {
  const el = $("toast");

  el.textContent = teks;
  el.classList.toggle("error", galat);
  el.hidden = false;

  clearTimeout(toast.t);

  toast.t = setTimeout(() => {
    el.hidden = true;
  }, 2800);
}

async function muatData() {
  [rencana, riwayat] = await Promise.all([
    getRencanaPengangkutan(),
    getRiwayatPengangkutan(),
  ]);
}

async function tandai(tpsId, tombol) {
  tombol.disabled = true;
  tombol.textContent = "Memproses…";

  try {
    await tandaiDiangkut(tpsId, getNamaPetugas());

    await muatData();
    render();

    toast(`${tpsId} ditandai sudah diangkut.`);
  } catch (err) {
    console.error(err);

    tombol.disabled = false;
    tombol.textContent = "Tandai sudah diangkut";

    toast(
      "Gagal menyimpan pengangkutan. Periksa koneksi lalu coba lagi.",
      true
    );
  }
}

// ---------- 5. INIT ----------

async function init() {
  $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  try {
    await muatData();
    render();
  } catch (err) {
    console.error(err);

    $("tabelWrap").innerHTML = `
      <p class="tabel-kosong">
        Data pengangkutan belum bisa dimuat. Muat ulang halaman.
      </p>
    `;
  }

  // Tab Perlu Diangkut dan Sudah Diangkut
  $("tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");

    if (b) {
      tabAktif = b.dataset.tab;
      renderKartu();
    }
  });

  // Tombol Tandai sudah diangkut
  $("tabelWrap").addEventListener("click", e => {
    const b = e.target.closest("[data-tandai]");

    if (b && !b.disabled) {
      tandai(b.dataset.tandai, b);
    }
  });
}

// ---------- 6. LOGIN, IDENTITAS & LOGOUT ----------

if (requireLogin()) {
  tampilkanUser();

  $("btnLogout")?.addEventListener("click", logout);

  init();
}
