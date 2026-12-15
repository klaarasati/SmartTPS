
import {
  readFirebaseData,
  writeFirebaseData
} from "../firebase/firebaseDatabase.js";

const DAFTAR_TPS = ["TPS-01", "TPS-02", "TPS-03"];
const DAFTAR_TPS_SIMULASI = ["TPS-02", "TPS-03"];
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

  for (const tpsId of DAFTAR_TPS_SIMULASI) {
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
    jumlah_tps: DAFTAR_TPS_SIMULASI.length,
    jumlah_berhasil: jumlahBerhasil,
    jumlah_gagal: jumlahGagal,
    hasil
  };
}

export async function ambilRiwayatMonitoringTPS(
  env,
  tpsId,
  batasTerakhir = null,
  jumlahData = 100
) {
  if (!DAFTAR_TPS.includes(tpsId)) {
    throw new Error("ID TPS tidak valid.");
  }

  const jumlah = Math.min(
    Math.max(Number(jumlahData) || 100, 1),
    200
  );

  const opsi = {
    orderBy: "$key",
    limitToLast: jumlah
  };

  if (batasTerakhir !== null) {
    opsi.endAt = String(Number(batasTerakhir) - 1);
  }

  const data = await readFirebaseData(
    env,
    `riwayat_monitoring/${tpsId}`,
    opsi
  );

  let catatan = Object.entries(data ?? {})
    .map(([key, item]) => ({
      ...item,
      timestamp: Number(item?.timestamp ?? key)
    }))
    .filter(item => Number.isFinite(item.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp);

  // Hindari mengambil ulang catatan terakhir dari halaman sebelumnya.
  if (batasTerakhir !== null) {
    catatan = catatan.filter(
      item => item.timestamp < Number(batasTerakhir)
    );
  }

  const adaHalamanBerikutnya = catatan.length === jumlah;

  return {
    success: true,
    tps_id: tpsId,
    riwayat: catatan,
    batas_berikutnya: catatan.length
      ? catatan[0].timestamp
      : null,
    ada_halaman_berikutnya: adaHalamanBerikutnya
  };
}

export async function simpanRingkasanMonitoringPerJam(env) {
  const sekarang = Date.now();
  const akhirJam = Math.floor(sekarang / 3600000) * 3600000;
  const awalJam = akhirJam - 3600000;

  // Hanya proses pada menit pertama setiap jam.
  if (new Date(sekarang).getUTCMinutes() !== 0) {
    return {
      success: true,
      message: "Belum waktunya membuat ringkasan per jam."
    };
  }

  const hasil = await Promise.all(
    DAFTAR_TPS.map(async (tpsId) => {
      const data = await readFirebaseData(
        env,
        `riwayat_monitoring/${tpsId}`,
        {
          orderBy: "$key",
          startAt: String(awalJam),
          endAt: String(akhirJam - 1)
        }
      );

      const catatan = Object.values(data ?? {});

      function hitungRataRata(jenis) {
        const nilai = catatan
          .filter(item => item?.kompartemen?.[jenis]?.data_valid === true)
          .map(item => Number(item.kompartemen[jenis].persentase))
          .filter(angka =>
            Number.isFinite(angka) &&
            angka >= 0 &&
            angka <= 100
          );

        if (nilai.length === 0) return null;

        return Number(
          (nilai.reduce((total, angka) => total + angka, 0) / nilai.length)
            .toFixed(2)
        );
      }

      const ringkasan = {
        tps_id: tpsId,
        timestamp: awalJam,
        waktu: new Date(awalJam).toISOString(),
        basah: hitungRataRata("basah"),
        kering: hitungRataRata("kering"),
        jumlah_catatan: catatan.length
      };

      await writeFirebaseData(
        env,
        `ringkasan_monitoring/${tpsId}/${awalJam}`,
        ringkasan
      );

      return {
        tps_id: tpsId,
        jumlah_catatan: catatan.length,
        success: true
      };
    })
  );

  return {
    success: true,
    message: "Ringkasan monitoring per jam berhasil disimpan.",
    hasil
  };
}


export async function ambilRingkasanMonitoringTPS(env) {
  const hasil = await Promise.all(
    DAFTAR_TPS.map(async (tpsId) => {
      const data = await readFirebaseData(
        env,
        `ringkasan_monitoring/${tpsId}`,
        {
          orderBy: "$key",
          limitToLast: 168,
        }
      );

      const riwayat = Object.entries(data ?? {})
        .map(([key, item]) => {
          const timestamp = Number(item?.timestamp ?? key);

          return {
            waktu:
              item?.waktu ??
              (Number.isFinite(timestamp)
                ? new Date(timestamp).toISOString()
                : null),

            basah:
              Number.isFinite(Number(item?.basah)) &&
              item.basah !== null
                ? Number(item.basah)
                : undefined,

            kering:
              Number.isFinite(Number(item?.kering)) &&
              item.kering !== null
                ? Number(item.kering)
                : undefined,
          };
        })
        .filter(item => item.waktu)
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
    message: "Ringkasan monitoring berhasil dibaca",
    jumlah_tps: hasil.length,
    hasil,
  };
}
