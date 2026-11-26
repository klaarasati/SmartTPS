
import { readFirebaseData } from "../firebase/firebaseDatabase.js";
import { hitungPertumbuhanTPS } from "./pertumbuhanService.js";

const DAFTAR_TPS = ["TPS-01", "TPS-02", "TPS-03"];
const DAFTAR_KOMPARTEMEN = ["basah", "kering"];

function nilaiAngka(nilai) {
  if (
    nilai === null ||
    nilai === undefined ||
    nilai === ""
  ) {
    return null;
  }

  const angka = Number(nilai);

  return Number.isFinite(angka) ? angka : null;
}

// Menghitung estimasi waktu menuju target kapasitas.
function hitungEstimasi(volume, kapasitas, laju, statusLaju, targetPersen) {
  const targetLiter = kapasitas * (targetPersen / 100);

  if (volume >= targetLiter) {
    return {
      status: "tersedia",
      target_persentase: targetPersen,
      target_volume_liter: Number(targetLiter.toFixed(4)),
      estimasi_jam: 0,
      estimasi_hari: 0
    };
  }

  if (
    statusLaju !== "tersedia" ||
    !Number.isFinite(laju) ||
    laju <= 0
  ) {
    return {
      status: "belum_cukup_data",
      target_persentase: targetPersen,
      target_volume_liter: Number(targetLiter.toFixed(4)),
      estimasi_jam: null,
      estimasi_hari: null
    };
  }

  const sisaVolume = targetLiter - volume;
  const estimasiJam = sisaVolume / laju;

  if (!Number.isFinite(estimasiJam) || estimasiJam < 0) {
    return {
      status: "data_tidak_valid",
      target_persentase: targetPersen,
      target_volume_liter: Number(targetLiter.toFixed(4)),
      estimasi_jam: null,
      estimasi_hari: null
    };
  }

  return {
    status: "tersedia",
    target_persentase: targetPersen,
    target_volume_liter: Number(targetLiter.toFixed(4)),
    estimasi_jam: Number(estimasiJam.toFixed(2)),
    estimasi_hari: Number((estimasiJam / 24).toFixed(2))
  };
}

// Menghitung prediksi satu kompartemen.
function buatPrediksiKompartemen(data, pertumbuhan, targetPersen) {
  if (!data || data.data_valid !== true) {
    return {
      status: "menunggu_data_valid",
      persentase_sekarang: null,
      volume_sekarang_liter: null,
      kapasitas_liter: null,
      laju_pertumbuhan_liter_per_jam: null,
      prediksi: {
        menuju_85_persen: null,
        menuju_100_persen: null
      }
    };
  }

  const volume = nilaiAngka(data.volume_liter);
  const kapasitas = nilaiAngka(data.kapasitas_liter);

  if (
    volume === null ||
    kapasitas === null ||
    volume < 0 ||
    kapasitas <= 0 ||
    volume > kapasitas
  ) {
    return {
      status: "data_tidak_valid",
      persentase_sekarang: null,
      volume_sekarang_liter: null,
      kapasitas_liter: kapasitas,
      laju_pertumbuhan_liter_per_jam: null,
      prediksi: {
        menuju_85_persen: null,
        menuju_100_persen: null
      }
    };
  }

  const persentase = (volume / kapasitas) * 100;

  const laju = pertumbuhan?.laju_liter_per_jam;
  const statusLaju = pertumbuhan?.status;

  const estimasi85 = hitungEstimasi(
    volume,
    kapasitas,
    laju,
    statusLaju,
    targetPersen
  );

  const estimasi100 = hitungEstimasi(
    volume,
    kapasitas,
    laju,
    statusLaju,
    100
  );

  return {
    status: "tersedia",
    persentase_sekarang: Number(persentase.toFixed(2)),
    volume_sekarang_liter: Number(volume.toFixed(4)),
    kapasitas_liter: Number(kapasitas.toFixed(4)),
    laju_pertumbuhan_liter_per_jam:
      statusLaju === "tersedia" &&
      Number.isFinite(laju) &&
      laju >= 0
        ? laju
        : null,
    prediksi: {
      menuju_85_persen: estimasi85,
      menuju_100_persen: estimasi100
    }
  };
}

// Menghitung prediksi seluruh TPS.
export async function hitungPrediksiTPS(env) {
  const [semuaTPS, konfigurasi, pertumbuhan] =
    await Promise.all([
      readFirebaseData(env, "tps"),
      readFirebaseData(env, "konfigurasi"),
      hitungPertumbuhanTPS(env)
    ]);

  if (!semuaTPS || typeof semuaTPS !== "object") {
    throw new Error("Data TPS tidak ditemukan.");
  }

  const targetPersen = nilaiAngka(
    konfigurasi?.batas_penuh ?? 85
  );

  if (
    targetPersen === null ||
    targetPersen <= 0 ||
    targetPersen > 100
  ) {
    throw new Error(
      "Konfigurasi batas penuh tidak valid."
    );
  }

  const hasil = {};

  for (const tpsId of DAFTAR_TPS) {
    hasil[tpsId] = {};

    for (const jenis of DAFTAR_KOMPARTEMEN) {
      const data = semuaTPS[tpsId]?.kompartemen?.[jenis];

      const dataPertumbuhan =
        pertumbuhan.hasil?.[tpsId]?.[jenis];

      hasil[tpsId][jenis] = buatPrediksiKompartemen(
        data,
        dataPertumbuhan,
        targetPersen
      );
    }
  }

  return {
    success: true,
    message: "Prediksi kapasitas TPS berhasil dihitung",
    target_prediksi_persen: targetPersen,
    satuan_estimasi: "jam",
    hasil
  };
}
