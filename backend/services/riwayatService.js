
import {
  readFirebaseData,
  writeFirebaseData
} from "../firebase/firebaseDatabase.js";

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

function buatDataKompartemen(data) {
  const volume = nilaiAngka(data?.volume_liter);
  const persentase = nilaiAngka(data?.persentase);
  const jarakSensor = nilaiAngka(data?.jarak_sensor_cm);
  const tinggiSampah = nilaiAngka(data?.tinggi_sampah_cm);

  const dataValid =
    data?.data_valid === true &&
    volume !== null &&
    volume >= 0 &&
    persentase !== null &&
    persentase >= 0 &&
    persentase <= 100;

  return {
    jarak_sensor_cm: jarakSensor,
    tinggi_sampah_cm: tinggiSampah,
    volume_liter: volume,
    persentase,
    status: data?.status || "menunggu_data_valid",
    data_valid: dataValid,
    sumber_data: data?.sumber_data || "tidak_diketahui"
  };
}

export async function simpanRiwayatTPS(env) {
  // Ambil kondisi TPS terbaru dari Firebase.
  const semuaTPS = await readFirebaseData(env, "tps");

  if (!semuaTPS || typeof semuaTPS !== "object") {
    throw new Error("Data TPS tidak ditemukan di Firebase.");
  }

  const timestamp = Date.now();
  const waktuPencatatan = new Date(timestamp).toISOString();

  const hasil = [];

  for (const tpsId of DAFTAR_TPS) {
    try {
      const dataTPS = semuaTPS[tpsId];

      if (!dataTPS) {
        throw new Error(`Data ${tpsId} tidak ditemukan.`);
      }

      const dataKompartemen = {};

      for (const jenis of DAFTAR_KOMPARTEMEN) {
        const dataLama = dataTPS.kompartemen?.[jenis];

        dataKompartemen[jenis] =
          buatDataKompartemen(dataLama);
      }

      const dataRiwayat = {
        tps_id: tpsId,
        timestamp,
        waktu_pencatatan: waktuPencatatan,
        kompartemen: dataKompartemen
      };

      await writeFirebaseData(
        env,
        `riwayat_monitoring/${tpsId}/${timestamp}`,
        dataRiwayat
      );

      const jumlahValid = Object.values(dataKompartemen)
        .filter(item => item.data_valid).length;

      hasil.push({
        tps_id: tpsId,
        success: true,
        jumlah_kompartemen_valid: jumlahValid,
        jumlah_kompartemen_tidak_valid:
          DAFTAR_KOMPARTEMEN.length - jumlahValid
      });
    } catch (error) {
      hasil.push({
        tps_id: tpsId,
        success: false,
        error: error.message
      });
    }
  }

  const jumlahBerhasil = hasil.filter(
    item => item.success
  ).length;

  const jumlahGagal = hasil.length - jumlahBerhasil;

  return {
    success: jumlahGagal === 0,
    message: jumlahGagal === 0
      ? "Riwayat monitoring berhasil disimpan"
      : "Sebagian riwayat monitoring gagal disimpan",
    timestamp,
    waktu_pencatatan: waktuPencatatan,
    jumlah_tps: DAFTAR_TPS.length,
    jumlah_berhasil: jumlahBerhasil,
    jumlah_gagal: jumlahGagal,
    hasil
  };
}

export async function ambilRiwayatMonitoringTPS(env) {
  const hasil = await Promise.all(
    DAFTAR_TPS.map(async (tpsId) => {
      const data = await readFirebaseData(
        env,
        `riwayat_monitoring/${tpsId}`,
        {
          orderBy: "$key",
          limitToLast: 10080,
        }
      );

      const riwayat = Object.entries(data ?? {})
        .map(([key, item]) => {
          const waktu =
            item?.waktu_pencatatan ??
            (Number.isFinite(Number(item?.timestamp ?? key))
              ? new Date(
                  Number(item?.timestamp ?? key)
                ).toISOString()
              : null);

          const basah = item?.kompartemen?.basah;
          const kering = item?.kompartemen?.kering;

          const persenBasah = Number(basah?.persentase);
          const persenKering = Number(kering?.persentase);

          return {
            waktu,

            basah:
              basah?.data_valid === true &&
              Number.isFinite(persenBasah) &&
              persenBasah >= 0 &&
              persenBasah <= 100
                ? persenBasah
                : undefined,

            kering:
              kering?.data_valid === true &&
              Number.isFinite(persenKering) &&
              persenKering >= 0 &&
              persenKering <= 100
                ? persenKering
                : undefined,
          };
        })
        .filter(
          (item) =>
            item.waktu &&
            (item.basah !== undefined ||
              item.kering !== undefined)
        )
        .sort(
          (a, b) =>
            new Date(a.waktu) - new Date(b.waktu)
        );

      return {
        tps_id: tpsId,
        riwayat,
      };
    })
  );

  return {
    success: true,
    message: "Riwayat monitoring berhasil dibaca",
    jumlah_tps: hasil.length,
    hasil,
  };
}