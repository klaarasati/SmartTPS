
import {
  readFirebaseData,
  writeFirebaseData,
  updateFirebaseData
} from "../firebase/firebaseDatabase.js";

const DAFTAR_TPS = ["TPS-01", "TPS-02", "TPS-03"];
const DAFTAR_KOMPARTEMEN = ["basah", "kering"];

export async function catatPengangkutan(env, input) {
  const { tps_id, kompartemen, petugas } = input || {};

  // 1. Validasi TPS.
  if (!DAFTAR_TPS.includes(tps_id)) {
    throw new Error("ID TPS tidak valid.");
  }

  // 2. Validasi pilihan kompartemen.
  if (
    !Array.isArray(kompartemen) ||
    kompartemen.length === 0 ||
    kompartemen.some(jenis =>
      !DAFTAR_KOMPARTEMEN.includes(jenis)
    ) ||
    new Set(kompartemen).size !== kompartemen.length
  ) {
    throw new Error(
      "Pilih kompartemen basah, kering, atau keduanya."
    );
  }

  // 3. Validasi nama petugas.
  if (
    typeof petugas !== "string" ||
    !petugas.trim()
  ) {
    throw new Error("Nama petugas wajib diisi.");
  }

  // 4. Ambil data TPS dari Firebase.
  const semuaTPS = await readFirebaseData(env, "tps");
  const dataTPS = semuaTPS?.[tps_id];

  if (!dataTPS) {
    throw new Error("Data TPS tidak ditemukan.");
  }

  const waktu = new Date();
  const timestamp = waktu.getTime();
  const idPengangkutan = `ANGKUT-${timestamp}`;

  const detailKompartemen = [];

  // 5. Validasi dan catat kondisi sebelum pengangkutan.
  for (const jenis of kompartemen) {
    const dataLama = dataTPS.kompartemen?.[jenis];

    if (!dataLama) {
      throw new Error(
        `Data kompartemen ${jenis} tidak ditemukan.`
      );
    }

    if (dataLama.data_valid !== true) {
      throw new Error(
        `Data kompartemen ${jenis} belum valid.`
      );
    }

    const volume = dataLama.volume_liter;
    const kapasitas = dataLama.kapasitas_liter;
    const persentase = dataLama.persentase;

    if (
      volume === null ||
      volume === undefined ||
      volume === "" ||
      kapasitas === null ||
      kapasitas === undefined ||
      kapasitas === "" ||
      persentase === null ||
      persentase === undefined ||
      persentase === ""
    ) {
      throw new Error(
        `Data volume atau kapasitas kompartemen ${jenis} belum lengkap.`
      );
    }

    const volumeAngka = Number(volume);
    const kapasitasAngka = Number(kapasitas);
    const persentaseAngka = Number(persentase);

    if (
      !Number.isFinite(volumeAngka) ||
      !Number.isFinite(kapasitasAngka) ||
      !Number.isFinite(persentaseAngka) ||
      volumeAngka < 0 ||
      kapasitasAngka <= 0 ||
      persentaseAngka < 0 ||
      persentaseAngka > 100 ||
      volumeAngka > kapasitasAngka
    ) {
      throw new Error(
        `Data kompartemen ${jenis} tidak valid.`
      );
    }

    detailKompartemen.push({
      jenis,
      volume_sebelum_liter: volumeAngka,
      kapasitas_liter: kapasitasAngka,
      persentase_sebelum: persentaseAngka,
      status_sebelum: dataLama.status || "tidak_diketahui"
    });
  }

  // 6. Siapkan riwayat pengangkutan.
  const dataRiwayat = {
    id_pengangkutan: idPengangkutan,
    tps_id,
    kompartemen: detailKompartemen,
    petugas: petugas.trim(),
    waktu_pengangkutan: waktu.toISOString(),
    status: tps_id === "TPS-01"
      ? "menunggu_pembacaan_sensor"
      : "selesai",
    sumber_data: tps_id === "TPS-01"
      ? "sensor_iot"
      : "simulasi"
  };

  // 7. Simpan riwayat terlebih dahulu.
  await writeFirebaseData(
    env,
    `pengangkutan/${idPengangkutan}`,
    dataRiwayat
  );

  // 8. Reset hanya TPS simulasi.
  if (tps_id === "TPS-02" || tps_id === "TPS-03") {
    for (const jenis of kompartemen) {
      await updateFirebaseData(
        env,
        `tps/${tps_id}/kompartemen/${jenis}`,
        {
          jarak_sensor_cm: 31,
          tinggi_sampah_cm: 0,
          volume_liter: 0,
          persentase: 0,
          status: "normal",
          data_valid: true,
          sumber_data: "simulasi",
          waktu_update_terakhir: waktu.toISOString()
        }
      );
    }
  }

  return {
    success: true,
    message: "Pengangkutan berhasil dicatat",
    data: dataRiwayat
  };
}

export async function ambilRiwayatPengangkutan(env) {
  const data = await readFirebaseData(env, "pengangkutan");

  const hasil = Object.values(data || {}).sort(
    (a, b) =>
      new Date(b.waktu_pengangkutan).getTime() -
      new Date(a.waktu_pengangkutan).getTime()
  );

  return {
    success: true,
    message: "Riwayat pengangkutan berhasil dibaca",
    jumlah_data: hasil.length,
    hasil
  };
}
