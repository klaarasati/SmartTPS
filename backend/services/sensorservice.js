
import {
  updateFirebaseData,
  writeFirebaseData
} from "../firebase/firebaseDatabase.js";

const DAFTAR_KOMPARTEMEN = ["basah", "kering"];

const TINGGI_MAKSIMUM_CM = 25.57;
const PANJANG_CM = 16.5;
const LEBAR_CM = 12;

const KAPASITAS_LITER =
  (PANJANG_CM * LEBAR_CM * TINGGI_MAKSIMUM_CM) / 1000;

function nilaiAngka(nilai) {
  if (nilai === null || nilai === undefined || nilai === "") {
    return null;
  }

  const angka = Number(nilai);
  return Number.isFinite(angka) ? angka : null;
}

function tentukanStatus(persentase) {
  if (persentase >= 85) return "penuh";
  if (persentase >= 60) return "hampir_penuh";
  return "normal";
}

export async function simpanDataSensorTPS01(env, input) {
  if (!input || typeof input !== "object") {
    throw new Error("Data sensor tidak valid.");
  }

  const dataKompartemen = {};

  for (const jenis of DAFTAR_KOMPARTEMEN) {
    const data = input[jenis];

    if (!data || typeof data !== "object") {
      throw new Error(`Data ${jenis} tidak ditemukan.`);
    }

    const jarak = nilaiAngka(data.jarak_sensor_cm);

    if (jarak === null) {
      throw new Error(`Data jarak ${jenis} tidak valid.`);
    }

    if (jarak < 0 || jarak > TINGGI_MAKSIMUM_CM) {
      throw new Error(`Jarak sensor ${jenis} di luar batas.`);
    }

    // Menghitung tinggi sampah
    const tinggi = TINGGI_MAKSIMUM_CM - jarak;

    // Menghitung volume sampah dalam liter
    const volume =
      (PANJANG_CM * LEBAR_CM * tinggi) / 1000;

    // Menghitung persentase keterisian
    const persentase =
      (volume / KAPASITAS_LITER) * 100;

    dataKompartemen[jenis] = {
      jarak_sensor_cm: jarak,
      tinggi_sampah_cm: tinggi,
      volume_liter: volume,
      persentase,
      kapasitas_liter: KAPASITAS_LITER,
      status: tentukanStatus(persentase),
      data_valid: true,
      sumber_data: "sensor"
    };
  }

  const timestamp = Date.now();
  const waktuPencatatan = new Date(timestamp).toISOString();

  // Memperbarui kondisi TPS-01 terbaru
  await updateFirebaseData(env, "tps/TPS-01", {
    kompartemen: dataKompartemen,
    sumber_data: "sensor",
    waktu_update_terakhir: waktuPencatatan
  });

  // Menyimpan riwayat saat data sensor baru diterima
  const dataRiwayat = {
    tps_id: "TPS-01",
    timestamp,
    waktu_pencatatan: waktuPencatatan,
    kompartemen: dataKompartemen
  };

  await writeFirebaseData(
    env,
    `riwayat_monitoring/TPS-01/${timestamp}`,
    dataRiwayat
  );

  return {
    success: true,
    message: "Data sensor dan riwayat TPS-01 berhasil disimpan.",
    tps_id: "TPS-01",
    timestamp
  };
}
