import {
  readFirebaseData,
  writeFirebaseData
} from "../firebase/firebaseDatabase.js";

// Menyimpan snapshot kondisi ketiga TPS ke Firebase
export async function simpanRiwayatTPS(env) {
  const semuaTPS = await readFirebaseData(env, "tps");

  if (!semuaTPS) {
    throw new Error("Data TPS tidak ditemukan di Firebase.");
  }

  // Satu timestamp yang sama untuk ketiga TPS dalam satu menit.
  // Jika Cron terpanggil ulang pada menit yang sama, catatan tidak bertambah ganda.
  const timestamp = Math.floor(Date.now() / 60000) * 60000;
  const waktuPencatatan = new Date(timestamp).toISOString();

  const daftarTPS = ["TPS-01", "TPS-02", "TPS-03"];
  const hasil = [];

  for (const tpsId of daftarTPS) {
    const dataTPS = semuaTPS[tpsId];

    if (!dataTPS?.kompartemen) {
      console.warn(`Data ${tpsId} tidak ditemukan, riwayat dilewati.`);
      continue;
    }

    const catatan = {
      tps_id: tpsId,
      timestamp,
      waktu_pencatatan: waktuPencatatan,
      kompartemen: {}
    };

    for (const jenis of ["basah", "kering"]) {
      const data = dataTPS.kompartemen[jenis];

      if (!data) {
        console.warn(`${tpsId} kompartemen ${jenis} tidak ditemukan.`);
        continue;
      }

      catatan.kompartemen[jenis] = {
        volume_liter: Number(data.volume_liter ?? 0),
        persentase: Number(data.persentase ?? 0),
        status: data.status ?? "menunggu_data_valid",
        data_valid: data.data_valid === true,
        sumber_data: data.sumber_data ?? dataTPS.metadata?.sumber_data ?? "tidak_diketahui"
      };
    }

    if (
      !catatan.kompartemen.basah ||
      !catatan.kompartemen.kering
    ) {
      console.warn(`Riwayat ${tpsId} tidak lengkap, penyimpanan dilewati.`);
      continue;
    }

    await writeFirebaseData(
      env,
      `riwayat_monitoring/${tpsId}/${timestamp}`,
      catatan
    );

    hasil.push({
      tps: tpsId,
      timestamp,
      berhasil: true
    });
  }

  return {
    success: true,
    message: "Riwayat monitoring berhasil disimpan",
    waktu: waktuPencatatan,
    jumlah_tps: hasil.length,
    hasil
  };
}
