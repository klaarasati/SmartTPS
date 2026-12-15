
import { readFirebaseData } from "../firebase/firebaseDatabase.js";

const BATAS_OFFLINE_MS = 60 * 1000;

export async function getAllTPS(env) {
  const data = await readFirebaseData(env, "tps");
  const hasil = data || {};

  // Periksa waktu komunikasi terakhir TPS-01
  const waktuUpdate = hasil["TPS-01"]?.waktu_update_terakhir;
  const timestampUpdate = waktuUpdate
    ? new Date(waktuUpdate).getTime()
    : NaN;

  const selisihWaktu = Date.now() - timestampUpdate;

  const aktif =
    Number.isFinite(timestampUpdate) &&
    selisihWaktu >= 0 &&
    selisihWaktu <= BATAS_OFFLINE_MS;

  // Tambahkan status koneksi tanpa mengubah data kompartemen
  if (hasil["TPS-01"]) {
    hasil["TPS-01"].status_koneksi = aktif
      ? "aktif"
      : "tidak_aktif";
  }

  return {
    success: true,
    message: "Data TPS berhasil diambil dari Firebase",
    data: hasil,
    timestamp: new Date().toISOString(),
  };
}