
import { updateFirebaseData } from "../firebase/firebaseDatabase.js";

const DAFTAR_KOMPARTEMEN = ["basah", "kering"];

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
    const tinggi = nilaiAngka(data.tinggi_sampah_cm);
    const volume = nilaiAngka(data.volume_liter);
    const persentase = nilaiAngka(data.persentase);

    if (
      jarak === null ||
      tinggi === null ||
      volume === null ||
      persentase === null
    ) {
      throw new Error(`Data ${jenis} tidak lengkap.`);
    }

    if (
      jarak < 0 ||
      tinggi < 0 ||
      volume < 0 ||
      persentase < 0 ||
      persentase > 100
    ) {
      throw new Error(`Nilai ${jenis} di luar batas.`);
    }

    dataKompartemen[jenis] = {
      jarak_sensor_cm: jarak,
      tinggi_sampah_cm: tinggi,
      volume_liter: volume,
      persentase,
      kapasitas_liter: 8.19,
      status: tentukanStatus(persentase),
      data_valid: true,
      sumber_data: "sensor"
    };
  }

  const timestamp = Date.now();

  await updateFirebaseData(env, "tps/TPS-01", {
    kompartemen: dataKompartemen,
    sumber_data: "sensor",
    waktu_update_terakhir: new Date(timestamp).toISOString()
  });

  return {
    success: true,
    message: "Data sensor TPS-01 berhasil disimpan.",
    tps_id: "TPS-01",
    timestamp
  };
}
