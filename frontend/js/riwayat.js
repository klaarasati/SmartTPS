
import {
  getDataTPS,
  getStatus,
  hitungJarak,
  getRiwayatPengangkutan,
  formatWaktu,
  formatTanggal,
  formatDesimal,
} from "./tps-data.js";

import { requireLogin, tampilkanUser, logout } from "./session.js";

const $ = id => document.getElementById(id);
const UKURAN_HALAMAN = 8;

// ---------- 1. LABEL ----------

const SUMBER = {
  iot: { label: "Sensor IoT", kelas: "badge-iot" },
  simulasi: { label: "Simulasi", kelas: "badge-sim" },
};

const STATUS = {
  normal: { label: "Normal", kelas: "badge-normal" },
  hampir: { label: "Hampir Penuh", kelas: "badge-hampir" },
  penuh: { label: "Penuh", kelas: "badge-penuh" },
  selesai: { label: "Selesai diangkut", kelas: "badge-normal" },
};

const KOMP = {
  basah: "Basah",
  kering: "Kering",
};

const badge = (peta, kunci) =>
  peta[kunci]
    ? `<span class="badge ${peta[kunci].kelas}">${peta[kunci].label}</span>`
    : `<span class="mut">${kunci ?? "—"}</span>`;

const tanda = `<span class="mut">—</span>`;

// ---------- 2. FORMAT TANGGAL LOKAL ----------

function tanggalJakarta(timestamp) {
  const bagian = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(timestamp));

  const nilai = Object.fromEntries(
    bagian.map(item => [item.type, item.value])
  );

  return `${nilai.year}-${nilai.month}-${nilai.day}`;
}

// ---------- 3. BANGUN BARIS KAPASITAS ----------

function bangunKapasitas(tpsList, intervalMenit) {
  const dataPerInterval = new Map();

  const intervalMs = intervalMenit * 60 * 1000;

  tpsList.forEach(t => {
    (t.riwayat ?? []).forEach(item => {
      const waktu = item.waktu;
      const timestamp = new Date(waktu).getTime();

      if (!waktu || !Number.isFinite(timestamp)) return;

      // Kelompokkan waktu berdasarkan interval yang dipilih.
      const waktuInterval = Math.floor(timestamp / intervalMs);
      const tanggal = tanggalJakarta(timestamp);

      ["basah", "kering"].forEach(jenis => {
        const nilai = item[jenis];

        if (
          nilai === null ||
          nilai === undefined ||
          nilai === "" ||
          !Number.isFinite(Number(nilai))
        ) {
          return;
        }

        const persen = Number(nilai);
        const status = getStatus(persen);

        // Setiap TPS, kompartemen dan interval memiliki
        // satu rekaman yang mewakili interval tersebut.
        const key = `${t.id}_${jenis}_${waktuInterval}`;

        const baris = {
          waktu,
          timestamp,
          tanggal,
          tps: t.id,
          komp: jenis,
          persen,
          jarak: hitungJarak(persen),
          statusKey: status.key,
          sumber: t.sumber,
        };

        const dataLama = dataPerInterval.get(key);

        // Jika terdapat beberapa rekaman pada interval yang sama,
        // gunakan rekaman dengan waktu paling akhir.
        if (!dataLama || timestamp > dataLama.timestamp) {
          dataPerInterval.set(key, baris);
        }
      });
    });
  });

  return [...dataPerInterval.values()]
    .sort((a, b) => b.timestamp - a.timestamp);
}

// ---------- 4. KONFIGURASI TAB ----------

const TABS = {
  kapasitas: {
    satuan: "rekaman",

    kolom: [
      "Tanggal & waktu",
      "TPS",
      "Kompartemen",
      "Kapasitas",
      "Jarak ketinggian",
      "Status",
      "Sumber data",
    ],

    statusFilter: r => r.statusKey,

    opsiStatus: ["normal", "hampir", "penuh"],

    sel: r => [
      formatWaktu(r.waktu),
      r.tps,
      KOMP[r.komp],
      `${r.persen}%`,
      r.jarak == null
        ? tanda
        : `${formatDesimal(r.jarak)} cm`,
      badge(STATUS, r.statusKey),
      badge(SUMBER, r.sumber),
    ],

    teksCari: r =>
      `${r.tps} ${KOMP[r.komp]} ${SUMBER[r.sumber]?.label ?? ""}`,

    catatan: rows => {
      const iot = [
        ...new Set(
          rows
            .filter(r => r.sumber === "iot")
            .map(r => r.tps)
        ),
      ];

      return iot.length
        ? ` · Jarak hanya tersedia untuk Sensor IoT (${iot.join(", ")})`
        : "";
    },
  },

  pengangkutan: {
    satuan: "aktivitas",

    kolom: [
      "Tanggal pengangkutan",
      "TPS diangkut",
      "Petugas pengangkutan",
      "Status",
      "Waktu pengangkutan",
    ],

    statusFilter: r => r.status,

    opsiStatus: ["selesai"],

    sel: r => [
      formatTanggal(r.tanggal),
      r.tps,
      r.petugas,
      badge(STATUS, r.status),
      r.waktu ?? r.mulai ?? tanda,
    ],

    teksCari: r => `${r.tps} ${r.petugas ?? ""}`,

    catatan: () => "",
  },
};

// ---------- 5. STATE ----------

let tabAktif = "kapasitas";
let halaman = 1;
let daftarTPS = [];

const state = {
  kapasitas: [],
  pengangkutan: [],
};

// ---------- 6. FILTER ----------

function terfilter() {
  const cfg = TABS[tabAktif];

  const q = $("q").value.trim().toLowerCase();
  const dari = $("tglDari").value;
  const sampai = $("tglSampai").value;
  const fTPS = $("fTPS").value;
  const fStatus = $("fStatus").value;

  return state[tabAktif].filter(r => {
    if (dari && r.tanggal < dari) return false;
    if (sampai && r.tanggal > sampai) return false;

    if (fTPS !== "semua" && r.tps !== fTPS) return false;

    if (fStatus !== "semua" && cfg.statusFilter(r) !== fStatus) {
      return false;
    }

    if (q && !cfg.teksCari(r).toLowerCase().includes(q)) {
      return false;
    }

    return true;
  });
}

// ---------- 7. ISI OPSI FILTER ----------

function isiOpsi() {
  const cfg = TABS[tabAktif];

  const opsi = (nilai, teks) =>
    `<option value="${nilai}">${teks}</option>`;

  const tpsSekarang = $("fTPS").value || "semua";

  $("fTPS").innerHTML =
    opsi("semua", "Semua TPS") +
    daftarTPS.map(t => opsi(t.id, t.id)).join("");

  $("fTPS").value = daftarTPS.some(t => t.id === tpsSekarang)
    ? tpsSekarang
    : "semua";

  $("fStatus").innerHTML =
    opsi("semua", "Semua status") +
    cfg.opsiStatus.map(k => opsi(k, STATUS[k].label)).join("");
}

// ---------- 8. RENDER ----------

function render() {
  const cfg = TABS[tabAktif];
  const rows = terfilter();

  const total = rows.length;
  const jmlHalaman = Math.max(
    1,
    Math.ceil(total / UKURAN_HALAMAN)
  );

  halaman = Math.min(halaman, jmlHalaman);

  const awal = (halaman - 1) * UKURAN_HALAMAN;
  const potong = rows.slice(awal, awal + UKURAN_HALAMAN);

  $("jumlah").textContent = `${total} ${cfg.satuan}`;

  $("thead").innerHTML = cfg.kolom
    .map(k => `<th>${k}</th>`)
    .join("");

  $("tbody").innerHTML = potong.length
    ? potong
        .map(r => `<tr>${cfg.sel(r).map(c => `<td>${c}</td>`).join("")}</tr>`)
        .join("")
    : `<tr><td class="kosong" colspan="${cfg.kolom.length}">
        Tidak ada data yang cocok dengan filter.
      </td></tr>`;

  $("info").textContent = total
    ? `Menampilkan ${awal + 1}–${awal + potong.length} dari ${total} ${cfg.satuan}${cfg.catatan(rows)}`
    : "";

  renderPager(jmlHalaman);
}

// ---------- 9. PAGINATION ----------

function renderPager(jml) {
  const tombol = (isi, tujuan, { aktif = false, mati = false } = {}) =>
    `<button ${mati ? "disabled" : ""} class="${aktif ? "active" : ""}" data-page="${tujuan}">${isi}</button>`;

  const kiri = `
    <svg width="12" height="12" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="2.5"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="m15 18-6-6 6-6"/>
    </svg>`;

  const kanan = `
    <svg width="12" height="12" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="2.5"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="m9 18 6-6-6-6"/>
    </svg>`;

  const jumlahNomor = 4;

  const awal = Math.max(
    1,
    Math.min(halaman - 2, jml - jumlahNomor + 1)
  );

  const akhir = Math.min(jml, awal + jumlahNomor - 1);

  let html = tombol(kiri, halaman - 1, {
    mati: halaman === 1,
  });

  for (let p = awal; p <= akhir; p++) {
    html += tombol(p, p, {
      aktif: p === halaman,
    });
  }

  html += tombol(kanan, halaman + 1, {
    mati: halaman === jml,
  });

  $("pager").innerHTML = html;
}

// ---------- 10. TAB ----------

function pilihTab(nama, { reset = true } = {}) {
  if (!TABS[nama]) return;

  tabAktif = nama;
  halaman = 1;

  document.querySelectorAll(".tab").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === nama);
  });

  isiOpsi();

  if (reset) {
    history.replaceState(
      null,
      "",
      nama === "kapasitas"
        ? location.pathname + location.search
        : `#${nama}`
    );
  }

  render();
}

// ---------- 11. PERUBAHAN INTERVAL ----------

function ubahInterval() {
  const interval = Number($("fInterval").value);

  state.kapasitas = bangunKapasitas(daftarTPS, interval);

  halaman = 1;
  render();
}

// ---------- 12. INIT ----------

async function init() {
  $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const [dataTPS, dataPengangkutan] = await Promise.all([
    getDataTPS(),
    getRiwayatPengangkutan(),
  ]);

  daftarTPS = dataTPS.tps;

  // Interval default: 15 menit
  state.kapasitas = bangunKapasitas(
    daftarTPS,
    Number($("fInterval").value)
  );

  state.pengangkutan = dataPengangkutan
    .filter(item => item.status === "selesai")
    .sort(
      (a, b) =>
        new Date(b.waktuPengangkutan) -
        new Date(a.waktuPengangkutan)
    );

  // Rentang tanggal bawaan berdasarkan data
  const semuaTgl = [
    ...state.kapasitas,
    ...state.pengangkutan,
  ]
    .map(r => r.tanggal)
    .filter(Boolean)
    .sort();

  if (semuaTgl.length > 0) {
    $("tglDari").value = semuaTgl[0];
    $("tglSampai").value = semuaTgl[semuaTgl.length - 1];
  } else {
    $("tglDari").value = "";
    $("tglSampai").value = "";
  }

  // Filter TPS dari URL
  isiOpsi();

  const tpsParam = new URLSearchParams(location.search).get("tps");

  if (tpsParam && daftarTPS.some(t => t.id === tpsParam)) {
    $("fTPS").value = tpsParam;
  }

  // Pilih tab awal
  pilihTab(
    location.hash.slice(1) === "pengangkutan"
      ? "pengangkutan"
      : "kapasitas",
    { reset: false }
  );

  // Event tab
  $("tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");
    if (b) pilihTab(b.dataset.tab);
  });

  // Event filter biasa
  ["q", "tglDari", "tglSampai", "fTPS", "fStatus"].forEach(id => {
    $(id).addEventListener(
      id === "q" ? "input" : "change",
      () => {
        halaman = 1;
        render();
      }
    );
  });

  // Event perubahan interval
  $("fInterval").addEventListener("change", ubahInterval);

  // Event pagination
  $("pager").addEventListener("click", e => {
    const b = e.target.closest("[data-page]");

    if (b && !b.disabled) {
      halaman = Number(b.dataset.page);
      render();
    }
  });

  // Logout
  $("btnLogout")?.addEventListener("click", logout);
}

// ---------- 13. MULAI ----------

if (requireLogin()) {
  tampilkanUser();
  init();
}
