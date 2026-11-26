
import { readFirebaseData, updateFirebaseData } from "../firebase/firebaseDatabase.js";
import { buatNotifikasi } from "./notifikasiService.js";

const DAFTAR_TPS = ["TPS-01", "TPS-02", "TPS-03"];
const DAFTAR_KOMPARTEMEN = ["basah", "kering"];

const URUTAN_STATUS = {
  normal: 0,
  hampir_penuh: 1,
  penuh: 2,
};

function buatPesanStatus(tpsId, jenis, status) {
  const namaKompartemen =
    jenis === "basah" ? "basah" : "kering";

  if (status === "hampir_penuh") {
    return {
      judul: "TPS Hampir Penuh",
      pesan: `${tpsId} kompartemen ${namaKompartemen} memasuki status hampir penuh. Segera perhatikan kondisi TPS.`,
      kategori: "kapasitas",
    };
  }

  if (status === "penuh") {
    return {
      judul: "TPS Penuh",
      pesan: `${tpsId} kompartemen ${namaKompartemen} telah mencapai status penuh. Pengangkutan perlu diprioritaskan.`,
      kategori: "kapasitas",
    };
  }

  return null;
}

export async function deteksiPerubahanKapasitas(env) {
  const semuaTPS = await readFirebaseData(env, "tps");

  if (!semuaTPS || typeof semuaTPS !== "object") {
    throw new Error("Data TPS tidak ditemukan.");
  }

  const hasil = [];
  const gagal = [];

  for (const tpsId of DAFTAR_TPS) {
    for (const jenis of DAFTAR_KOMPARTEMEN) {
      try {
        const dataKompartemen =
          semuaTPS[tpsId]?.kompartemen?.[jenis];

        if (!dataKompartemen) {
          continue;
        }

        if (dataKompartemen.data_valid === false) {
          continue;
        }

        const statusSekarang = dataKompartemen.status;

        if (!(statusSekarang in URUTAN_STATUS)) {
          continue;
        }

        const pathStatus =
          `status_notifikasi_kapasitas/${tpsId}/${jenis}`;

        const statusLama =
          await readFirebaseData(env, pathStatus);

        const statusSebelumnya = statusLama?.status ?? null;

        // Status sama: tidak ada notifikasi baru
        if (statusSebelumnya === statusSekarang) {
          continue;
        }

        const statusNaik =
          statusSebelumnya !== null &&
          statusSebelumnya in URUTAN_STATUS &&
          URUTAN_STATUS[statusSekarang] >
            URUTAN_STATUS[statusSebelumnya];

        let notifikasi = null;

        // Hanya notifikasi jika tingkat kondisi meningkat
        if (statusNaik) {
          const pesan = buatPesanStatus(
            tpsId,
            jenis,
            statusSekarang
          );

          if (pesan) {
            notifikasi = await buatNotifikasi(env, {
              ...pesan,
              id_tps: tpsId,
            });
          }
        }

        // Simpan status terbaru untuk mencegah duplikasi
        await updateFirebaseData(env, pathStatus, {
          status: statusSekarang,
          waktu_update: new Date().toISOString(),
        });

        hasil.push({
          tps: tpsId,
          kompartemen: jenis,
          status_sebelumnya: statusSebelumnya,
          status_sekarang: statusSekarang,
          notifikasi_dibuat: Boolean(notifikasi),
        });
      } catch (error) {
        gagal.push({
          tps: tpsId,
          kompartemen: jenis,
          error: error.message,
        });
      }
    }
  }

  return {
    success: gagal.length === 0,
    hasil,
    gagal,
  };
}
