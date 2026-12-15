// ---------- 1. API ----------
import { apiGet, apiPost } from "./api.js";

const API = {
  tps: "/api/tps",
  pertumbuhan: "/api/pertumbuhan",
  prediksi: "/api/prediksi",
  prioritas: "/api/prioritas",
  pengangkutan: "/api/pengangkutan",
  ringkasanMonitoring: "/api/ringkasan-monitoring",
  riwayatMonitoring: "/api/riwayat-monitoring",
};

// ---------- 2. ATURAN ----------
export const BATAS_HAMPIR_PENUH = 60;
export const BATAS_PENUH = 85;
export const TINGGI_REFERENSI_CM = 35;

export function getStatus(persen) {
  const nilai = Number(persen);

  if (!Number.isFinite(nilai)) {
    return { key: "normal", label: "Belum tersedia" };
  }

  if (nilai >= BATAS_PENUH) {
    return { key: "penuh", label: "Penuh" };
  }

  if (nilai >= BATAS_HAMPIR_PENUH) {
    return { key: "hampir", label: "Hampir Penuh" };
  }

  return { key: "normal", label: "Normal" };
}

export function getStatusTPS(tps) {
  const basah = Number(tps?.basah?.persen ?? 0);
  const kering = Number(tps?.kering?.persen ?? 0);

  return getStatus(Math.max(basah, kering));
}

// Prioritas berasal dari backend, bukan dihitung ulang.
export function getPrioritas(tps) {
  const tingkat = tps?.tingkatPrioritas;

  if (tingkat === 1) {
    return { key: "tinggi", label: "Prioritas TINGGI" };
  }

  if (tingkat === 2 || tingkat === 3) {
    return { key: "sedang", label: "Prioritas SEDANG" };
  }

  if (tingkat === 4) {
    return { key: "rendah", label: "Prioritas RENDAH" };
  }

  return { key: "menunggu", label: "Menunggu Data Valid" };
}

export function hitungJarak(persen) {
  const nilai = Number(persen);

  if (!Number.isFinite(nilai)) return null;

  return Math.max(
    0,
    Math.min(TINGGI_REFERENSI_CM, (nilai / 100) * TINGGI_REFERENSI_CM)
  );
}

// ---------- 3. DATA TPS DARI BACKEND ----------
export const JAM_LABEL_6 = [];

export let DATA_TPS = [];
export const DATA_RIWAYAT_PENGANGKUTAN = [];

const daftarTPS = ["TPS-01", "TPS-02", "TPS-03"];
const daftarKompartemen = ["basah", "kering"];

const angka = (nilai, cadangan = null) => {
  const hasil = Number(nilai);
  return Number.isFinite(hasil) ? hasil : cadangan;
};

const waktuTerbaru = (...waktu) => {
  const valid = waktu
    .filter(Boolean)
    .map(w => new Date(w))
    .filter(d => !Number.isNaN(d.getTime()));

  if (!valid.length) return null;

  return new Date(Math.max(...valid.map(d => d.getTime()))).toISOString();
};

const BATAS_WAKTU_AKTIF_MS = 45 * 1000;

function getStatusKoneksi(data) {
  const waktuSensor = data?.waktu_update_terakhir;

  if (!waktuSensor) return "tidak_aktif";

  const timestampSensor = new Date(waktuSensor).getTime();

  if (!Number.isFinite(timestampSensor)) {
    return "tidak_aktif";
  }

  const selisihWaktu = Date.now() - timestampSensor;

  return selisihWaktu >= 0 &&
    selisihWaktu <= BATAS_WAKTU_AKTIF_MS
      ? "aktif"
      : "tidak_aktif";
}

function ambilPrioritas(prioritas, tpsId) {
  return (prioritas?.hasil ?? []).find(item => item.tps_id === tpsId);
}

function petakanKompartemen(
  data,
  pertumbuhan,
  prediksi,
  prioritas
) {
  const persen = angka(data?.persentase, 0);
  const kapasitas = angka(data?.kapasitas_liter);
  const lajuLiter = angka(
    pertumbuhan?.laju_liter_per_jam
  );

  const lajuPersen =
    lajuLiter !== null && kapasitas > 0
      ? (lajuLiter / kapasitas) * 100
      : null;

  const estimasi100 =
    prediksi?.prediksi?.menuju_100_persen;

  const estimasi85 =
    prediksi?.prediksi?.menuju_85_persen;

  const estimasiJam =
    estimasi100?.status === "tersedia"
      ? angka(estimasi100.estimasi_jam)
      : null;

  const statusPrioritas =
    prioritas?.status === "tersedia"
      ? prioritas.tingkat_prioritas
      : null;

  return {
    persen,
    laju: lajuPersen,
    lajuLiterPerJam: lajuLiter,
    estimasiJam,

    // Data asli dari Firebase
    volumeLiter: angka(data?.volume_liter),
    kapasitasLiter: kapasitas,
    jarakCm: angka(data?.jarak_sensor_cm),
    dataValid: data?.data_valid === true,
    status: data?.status ?? "tidak_diketahui",
    sumberData: data?.sumber_data ?? null,
    diperbarui: data?.waktu_update_terakhir ?? null,

    // Informasi prediksi dan prioritas backend
    estimasi85Jam:
      estimasi85?.status === "tersedia"
        ? angka(estimasi85.estimasi_jam)
        : null,
    tingkatPrioritas: statusPrioritas,
    alasanPrioritas: prioritas?.alasan ?? null,
  };
}

function petakanTPS(
  tpsId,
  data,
  pertumbuhan,
  prediksi,
  prioritas,
  timestamp
)
{
  const kompartemen = data?.kompartemen ?? {};
  const pertumbuhanTPS = pertumbuhan?.hasil?.[tpsId] ?? {};
  const prediksiTPS = prediksi?.hasil?.[tpsId] ?? {};

  const prioritasTPS = ambilPrioritas(prioritas, tpsId);
  const prioritasKompartemen = prioritasTPS?.kompartemen ?? [];

  const prioritasBasah = prioritasKompartemen.find(
    item => item.jenis === "basah"
  );

  const prioritasKering = prioritasKompartemen.find(
    item => item.jenis === "kering"
  );

  const basah = petakanKompartemen(
    kompartemen.basah,
    pertumbuhanTPS.basah,
    prediksiTPS.basah,
    prioritasBasah
  );

  const kering = petakanKompartemen(
    kompartemen.kering,
    pertumbuhanTPS.kering,
    prediksiTPS.kering,
    prioritasKering
  );

  const sumberFrontend =
  tpsId === "TPS-01" ? "iot" : "simulasi";

  return {
  id: tpsId,
  nama: data?.nama ?? "Tempat Penampungan Sementara",
  sumber: sumberFrontend,

  statusKoneksi:
    sumberFrontend === "iot"
      ? getStatusKoneksi(data)
      : "simulasi",
    infoSumber:
      sumberFrontend === "iot"
        ? "ESP32 + sensor ultrasonik · Firebase RTDB"
        : "Simulasi backend · Firebase RTDB",

    diperbarui: waktuTerbaru(
      data?.kompartemen?.basah?.waktu_update_terakhir,
      data?.kompartemen?.kering?.waktu_update_terakhir,
      data?.waktu_update_terakhir
    ),

    basah,
    kering,

    // Data prioritas dari backend
    tingkatPrioritas: prioritasTPS?.tingkat_prioritas ?? null,
    alasanPrioritas: prioritasTPS?.alasan ?? null,
    estimasiPrioritasJam:
      angka(prioritasTPS?.estimasi_menuju_85_persen_jam),
    persentaseTertinggi:
      angka(prioritasTPS?.persentase_tertinggi),

    // Hanya menyimpan pembacaan aktual yang tersedia.
    // Riwayat lengkap menunggu endpoint riwayat pembacaan.
    riwayat: [],
    seri: { basah: [], kering: [] },
  };
}


export async function getDataTPS() {
  const hasil = await Promise.allSettled([
    apiGet(API.tps),
    apiGet(API.pertumbuhan),
    apiGet(API.prediksi),
    apiGet(API.prioritas),
  ]);

  const responsTPS = hasil[0];

  if (responsTPS.status === "rejected") {
    throw responsTPS.reason;
  }

  const dataTPS = responsTPS.value?.data ?? {};
  const dataPertumbuhan =
    hasil[1].status === "fulfilled" ? hasil[1].value : null;
  const dataPrediksi =
    hasil[2].status === "fulfilled" ? hasil[2].value : null;
  const dataPrioritas =
    hasil[3].status === "fulfilled" ? hasil[3].value : null;

  DATA_TPS = daftarTPS
    .filter(id => dataTPS[id])
    .map(id =>
      petakanTPS(
        id,
        dataTPS[id],
        dataPertumbuhan,
        dataPrediksi,
        dataPrioritas,
        responsTPS.value?.timestamp
      )
    );

  const urutanPrioritas = new Map(
    (dataPrioritas?.hasil ?? []).map((item, index) => [
      item.tps_id,
      index,
    ])
  );

  DATA_TPS.sort((a, b) => {
    const urutanA = urutanPrioritas.get(a.id) ?? Infinity;
    const urutanB = urutanPrioritas.get(b.id) ?? Infinity;
    return urutanA - urutanB;
  });

  return {
    tps: DATA_TPS,
    prioritas: dataPrioritas?.hasil ?? [],
  };
}

export async function getRingkasanMonitoringTPS(tpsList = DATA_TPS) {
  const respons = await apiGet(API.ringkasanMonitoring);

  const daftarRingkasan = respons?.hasil ?? [];

  return tpsList.map(tps => {
    const ringkasan = daftarRingkasan.find(
      item => item.tps_id === tps.id
    );

    return {
      ...tps,
      riwayat: ringkasan?.riwayat ?? [],
    };
  });
}

// ---------- RIWAYAT MONITORING BERPAGINASI ----------
export async function getRiwayatMonitoringTPS(
  tpsId,
  sebelum = null,
  limit = 100
) {
  const parameter = new URLSearchParams({
    tps: tpsId,
    limit: String(limit),
  });

  if (sebelum !== null) {
    parameter.set("sebelum", String(sebelum));
  }

  return await apiGet(
    `${API.riwayatMonitoring}?${parameter.toString()}`
  );
}

// ---------- 4. DATA GRAFIK ----------
export function ambilSeri(tps, jenis, rentang) {
  const riwayat = Array.isArray(tps?.riwayat)
    ? [...tps.riwayat]
    : [];

  const data = riwayat
    .filter(item =>
      item[jenis] !== null &&
      item[jenis] !== undefined &&
      Number.isFinite(Number(item[jenis])) &&
      !Number.isNaN(new Date(item.waktu).getTime())
    )
    .sort((a, b) => new Date(a.waktu) - new Date(b.waktu));

  const sekarang = new Date();
  sekarang.setMinutes(0, 0, 0);

  // Mengambil pembacaan terakhir dalam rentang waktu tertentu.
  function ambilDataDalamInterval(mulai, akhir) {
    const kandidat = data.filter(item => {
      const waktu = new Date(item.waktu).getTime();
      return waktu >= mulai && waktu < akhir;
    });

    if (!kandidat.length) return null;

    return Number(kandidat[kandidat.length - 1][jenis]);
  }

  // ---------- 6 JAM ----------
  if (String(rentang) === "6") {
    const labels = [];
    const nilai = [];

    for (let i = 5; i >= 0; i--) {
      const waktu = new Date(sekarang);
      waktu.setHours(waktu.getHours() - i);

      const awal = waktu.getTime();
      const akhir = awal + 60 * 60 * 1000;

      labels.push(
        waktu.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).replace(".", ":")
      );

      nilai.push(ambilDataDalamInterval(awal, akhir));
    }

    return { labels, data: nilai };
  }

    // ---------- 12 JAM ----------
  if (String(rentang) === "12") {
    const labels = [];
    const nilai = [];

    for (let i = 11; i >= 0; i--) {
      const waktu = new Date(sekarang);
      waktu.setHours(waktu.getHours() - i);

      const awal = waktu.getTime();
      const akhir = awal + 60 * 60 * 1000;

      labels.push(
        waktu.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).replace(".", ":")
      );

      nilai.push(ambilDataDalamInterval(awal, akhir));
    }

    return { labels, data: nilai };
  }

  // ---------- 24 JAM ----------
  if (String(rentang) === "24") {
    const labels = [];
    const nilai = [];

    const waktuAkhir = new Date(sekarang);
    waktuAkhir.setHours(
      waktuAkhir.getHours() - (waktuAkhir.getHours() % 2)
    );

    for (let i = 12; i >= 0; i--) {
      const waktu = new Date(waktuAkhir);
      waktu.setHours(waktu.getHours() - i * 2);

      const awal = waktu.getTime();
      const akhir = awal + 2 * 60 * 60 * 1000;

      labels.push(
        waktu.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).replace(".", ":")
      );

      nilai.push(ambilDataDalamInterval(awal, akhir));
    }

    return { labels, data: nilai };
  }

  // ---------- 7 HARI ----------
  if (String(rentang) === "7") {
    const labels = [];
    const nilai = [];

    for (let i = 6; i >= 0; i--) {
      const tanggal = new Date(sekarang);
      tanggal.setDate(tanggal.getDate() - i);
      tanggal.setHours(0, 0, 0, 0);

      const awal = tanggal.getTime();
      const akhir = awal + 24 * 60 * 60 * 1000;

      labels.push(
        tanggal.toLocaleDateString("id-ID", {
          weekday: "long",
        })
      );

      nilai.push(ambilDataDalamInterval(awal, akhir));
    }

    return { labels, data: nilai };
  }

  return { labels: [], data: [] };
}

// ---------- FORMAT ESTIMASI WAKTU ----------
export function formatDurasi(jam) {
  const nilai = Number(jam);

  if (!Number.isFinite(nilai) || nilai <= 0) {
    return "segera";
  }

  const totalJam = Math.round(nilai);

  if (totalJam < 24) {
    return `${totalJam} jam`;
  }

  const hari = Math.floor(totalJam / 24);
  const sisaJam = totalJam % 24;

  return sisaJam > 0
    ? `${hari} hari ${sisaJam} jam`
    : `${hari} hari`;
}

export function formatEstimasi(jam, awalan = "Estimasi penuh") {
  return `${awalan} dalam ${formatDurasi(jam)}`;
}

export function estimasiNilai(jam) {
  return formatDurasi(jam);
}

export function estimasiSingkat(jam) {
  return `Penuh dalam ${formatDurasi(jam)}`;
}

const jamStr = d =>
  d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).replace(".", ":");

export function formatTanggal(iso) {
  const d = new Date(iso);

  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatWaktu(iso) {
  const d = new Date(iso);

  if (Number.isNaN(d.getTime())) return "-";

  return `${formatTanggal(iso)}, ${jamStr(d)} WIB`;
}

export function formatWaktuPendek(iso) {
  const d = new Date(iso);

  if (Number.isNaN(d.getTime())) return "-";

  return `${d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  })}, ${jamStr(d)} WIB`;
}

export const formatDesimal = n => {
  const nilai = Number(n);
  return Number.isFinite(nilai)
    ? nilai.toFixed(1).replace(".", ",")
    : "-";
};

// ---------- 6. IKON ----------
const svg = (isi, s = 15) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${isi}</svg>`;

export const IKON = {
  basah: svg(`<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>`),
  kering: svg(`<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>`),
  pin: svg(`<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>`, 18),
  alert: svg(`<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>`, 18),
  cek: svg(`<path d="M20 6 9 17l-5-5"/>`, 18),
  jam: svg(`<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>`, 12),
  chip: svg(`<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>`, 12),
  server: svg(`<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>`, 12),
  refresh: svg(`<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>`, 14),
  kanan: svg(`<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>`, 13),
  kiri: svg(`<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>`, 13),
};

// ---------- 7. SESI PETUGAS ----------
const KEY_SESI = "smarttps_sesi";

export function getSesi() {
  try {
    return JSON.parse(
      localStorage.getItem(KEY_SESI) ||
      sessionStorage.getItem(KEY_SESI)
    );
  } catch {
    return null;
  }
}

export function getNamaPetugas() {
  const sesi = getSesi();
  return sesi?.nama || sesi?.email || "Petugas TPS";
}

// ---------- 8. PENGANGKUTAN ----------

export async function getRencanaPengangkutan() {
  const { tps } = await getDataTPS();

  // Semua TPS dengan prioritas valid tetap ditampilkan.
  // Riwayat pengangkutan tidak digunakan untuk menyembunyikan TPS.
  return tps
    .filter(t => t.tingkatPrioritas !== null)
    .map(t => ({
      ...t,
      prioritas: getPrioritas(t),
      sudahDiangkut: false,
    }));
}

export async function getRiwayatPengangkutan() {
  const respons = await apiGet(API.pengangkutan);
  const hasil = Array.isArray(respons?.hasil)
    ? respons.hasil
    : [];

  return hasil.map(item => {
    const waktu = item.waktu_pengangkutan;
    const tanggalObj = new Date(waktu);

    return {
      id: item.id_pengangkutan,
      tanggal: Number.isNaN(tanggalObj.getTime())
        ? "-"
        : tanggalObj.toLocaleDateString("en-CA"),
      tps: item.tps_id,
      petugas: item.petugas,
      status: item.status,
      waktu: Number.isNaN(tanggalObj.getTime())
        ? "-"
        : jamStr(tanggalObj),
      waktuPengangkutan: waktu,
      sumber: item.sumber_data,
      kompartemen: item.kompartemen ?? [],
    };
  });
}

export async function tandaiDiangkut(tpsId, petugas) {
  const respons = await apiPost(API.pengangkutan, {
    tps_id: tpsId,
    kompartemen: ["basah", "kering"],
    petugas,
  });

  return respons.data;
}
