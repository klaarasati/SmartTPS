
import { readFirebaseData } from "../firebase/firebaseDatabase.js";

const DAFTAR_TPS = ["TPS-01", "TPS-02", "TPS-03"];
const DAFTAR_KOMPARTEMEN = ["basah", "kering"];

// Memvalidasi dan mengonversi timestamp.
function ambilTimestamp(nilai, fallback) {
  const sumber = nilai ?? fallback;

  if (
    sumber === null ||
    sumber === undefined ||
    sumber === ""
  ) {
    return null;
  }

  let timestamp;

  if (typeof sumber === "number" || /^\d+$/.test(String(sumber))) {
    timestamp = Number(sumber);
  } else {
    timestamp = Date.parse(sumber);
  }

  return Number.isFinite(timestamp) && timestamp > 0
    ? timestamp
    : null;
}

// Memvalidasi nilai volume.
function ambilVolume(nilai) {
  if (
    nilai === null ||
    nilai === undefined ||
    nilai === ""
  ) {
    return null;
  }

  const volume = Number(nilai);

  return Number.isFinite(volume) && volume >= 0
    ? volume
    : null;
}

// Mengambil riwayat valid dan mengurutkannya berdasarkan waktu.
function ambilRiwayatValid(riwayatTPS, jenis) {
  if (!riwayatTPS || typeof riwayatTPS !== "object") {
    return [];
  }

  const hasil = Object.entries(riwayatTPS)
    .map(([key, catatan]) => {
      const timestamp = ambilTimestamp(
        catatan?.timestamp,
        key
      );

      const data = catatan?.kompartemen?.[jenis];

      return {
        timestamp,
        volume_liter: ambilVolume(data?.volume_liter),
        data_valid: data?.data_valid === true
      };
    })
    .filter(data =>
      data.timestamp !== null &&
      data.volume_liter !== null &&
      data.data_valid
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  // Menghindari dua catatan dengan timestamp yang sama.
  const riwayatUnik = [];

  for (const catatan of hasil) {
    const sebelumnya = riwayatUnik[riwayatUnik.length - 1];

    if (sebelumnya?.timestamp === catatan.timestamp) {
      riwayatUnik[riwayatUnik.length - 1] = catatan;
    } else {
      riwayatUnik.push(catatan);
    }
  }

  return riwayatUnik;
}

// Memulai periode baru jika terjadi penurunan volume.
function ambilPeriodePertumbuhan(riwayat) {
  if (riwayat.length === 0) {
    return [];
  }

  let periode = [];

  for (const catatan of riwayat) {
    const sebelumnya = periode[periode.length - 1];

    if (
      sebelumnya &&
      catatan.volume_liter < sebelumnya.volume_liter
    ) {
      // Penurunan volume dianggap sebagai awal periode baru.
      periode = [catatan];
    } else {
      periode.push(catatan);
    }
  }

  return periode;
}

// Menghitung laju pertumbuhan dalam liter per jam.
function hitungLajuPertumbuhan(riwayatTPS, jenis) {
  const riwayat = ambilRiwayatValid(riwayatTPS, jenis);
  const periode = ambilPeriodePertumbuhan(riwayat);

  if (periode.length < 2) {
    return {
      status: "belum_cukup_data",
      laju_liter_per_jam: null,
      jumlah_data: periode.length,
      waktu_awal: null,
      waktu_akhir: null
    };
  }

  const pertama = periode[0];
  const terakhir = periode[periode.length - 1];

  const selisihWaktu =
    terakhir.timestamp - pertama.timestamp;

  if (selisihWaktu <= 0) {
    return {
      status: "belum_cukup_data",
      laju_liter_per_jam: null,
      jumlah_data: periode.length,
      waktu_awal: null,
      waktu_akhir: null
    };
  }

  const selisihJam = selisihWaktu / 3600000;

  const selisihVolume =
    terakhir.volume_liter - pertama.volume_liter;

  const laju = selisihVolume / selisihJam;

  if (!Number.isFinite(laju) || laju < 0) {
    return {
      status: "data_tidak_valid",
      laju_liter_per_jam: null,
      jumlah_data: periode.length,
      waktu_awal: null,
      waktu_akhir: null
    };
  }

  return {
    status: "tersedia",
    laju_liter_per_jam: Number(laju.toFixed(4)),
    jumlah_data: periode.length,
    waktu_awal: new Date(pertama.timestamp).toISOString(),
    waktu_akhir: new Date(terakhir.timestamp).toISOString()
  };
}

// Menghitung pertumbuhan seluruh TPS dan kompartemen.
export async function hitungPertumbuhanTPS(env) {
  const semuaRiwayat = await readFirebaseData(
    env,
    "riwayat_monitoring"
  );

  if (
    !semuaRiwayat ||
    typeof semuaRiwayat !== "object" ||
    Array.isArray(semuaRiwayat)
  ) {
    throw new Error(
      "Data riwayat monitoring tidak ditemukan atau tidak valid."
    );
  }

  const hasil = {};

  for (const tpsId of DAFTAR_TPS) {
    hasil[tpsId] = {};

    for (const jenis of DAFTAR_KOMPARTEMEN) {
      hasil[tpsId][jenis] = hitungLajuPertumbuhan(
        semuaRiwayat[tpsId],
        jenis
      );
    }
  }

  return {
    success: true,
    message: "Perhitungan pertumbuhan sampah berhasil",
    satuan: "liter_per_jam",
    hasil
  };
}
