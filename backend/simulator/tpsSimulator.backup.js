
import {
  readFirebaseData,
  updateFirebaseData
} from "../firebase/firebaseDatabase.js";

// Mengambil waktu berdasarkan zona waktu Jakarta
function getWaktuJakarta(date) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    weekday: "short",
    hourCycle: "h23"
  });

  const parts = formatter.formatToParts(date);
  const result = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      result[part.type] = part.value;
    }
  }

  return {
    tanggal: `${result.year}-${result.month}-${result.day}`,
    jam: Number(result.hour),
    hari: result.weekday
  };
}

// Menentukan kelompok jam sesuai konfigurasi Firebase
function getFaktorJam(faktorJam, jam) {
  if (jam >= 0 && jam <= 5) return faktorJam["00_00_05_59"];
  if (jam >= 6 && jam <= 10) return faktorJam["06_00_10_59"];
  if (jam >= 11 && jam <= 14) return faktorJam["11_00_14_59"];
  if (jam >= 15 && jam <= 17) return faktorJam["15_00_17_59"];
  return faktorJam["18_00_23_59"];
}

// Membuat variasi harian yang konsisten pada tanggal yang sama
function getVariasiHarian(tanggal, tpsId, jenis, variasi) {
  const teks = `${tanggal}-${tpsId}-${jenis}`;
  let hash = 0;

  for (let i = 0; i < teks.length; i++) {
    hash = (hash * 31 + teks.charCodeAt(i)) >>> 0;
  }

  const angka = (hash % 10001) / 10000;

  return variasi.min + angka * (variasi.max - variasi.min);
}

// Menentukan status kapasitas
function getStatus(persentase, konfigurasi) {
  if (persentase >= konfigurasi.batas_penuh) {
    return "penuh";
  }

  if (persentase > konfigurasi.batas_normal) {
    return "hampir_penuh";
  }

  return "normal";
}

// Menjalankan satu siklus simulasi
export async function jalankanSimulasiTPS(env) {
  const konfigurasi = await readFirebaseData(
    env,
    "konfigurasi"
  );

  const simulasi = konfigurasi?.simulasi;

  if (!simulasi || simulasi.aktif !== true) {
    return {
      success: true,
      message: "Simulasi sedang nonaktif"
    };
  }

  const semuaTPS = await readFirebaseData(env, "tps");

  const sekarang = new Date();
  const waktuJakarta = getWaktuJakarta(sekarang);

  const intervalMenit = Number(simulasi.interval_menit || 1);
  const deltaJam = intervalMenit / 60;

  const hasil = [];

  for (const tpsId of ["TPS-02", "TPS-03"]) {
    for (const jenis of ["basah", "kering"]) {
      const parameter = simulasi.parameter?.[tpsId]?.[jenis];
      const dataLama = semuaTPS?.[tpsId]?.kompartemen?.[jenis];

      if (!parameter || !dataLama) {
        throw new Error(`Data ${tpsId} kompartemen ${jenis} tidak ditemukan`);
      }

      const kapasitas = Number(dataLama.kapasitas_liter || 8.19);
      const volumeLama = Number(dataLama.volume_liter || 0);

      const faktorJam = Number(
        getFaktorJam(parameter.faktor_jam, waktuJakarta.jam)
      );

      const akhirPekan = ["Sat", "Sun"].includes(waktuJakarta.hari);

      const faktorHari = Number(
        akhirPekan
          ? parameter.faktor_hari.akhir_pekan
          : parameter.faktor_hari.hari_kerja
      );

      const variasiHarian = getVariasiHarian(
        waktuJakarta.tanggal,
        tpsId,
        jenis,
        parameter.variasi_harian
      );

      const lajuDasar = Number(parameter.laju_dasar_liter_per_jam);

      const pertambahan = lajuDasar
        * faktorJam
        * faktorHari
        * variasiHarian
        * deltaJam;

      const volumeBaru = Math.min(
        kapasitas,
        Math.max(0, volumeLama + pertambahan)
      );

      const persentase = Number(
        ((volumeBaru / kapasitas) * 100).toFixed(2)
      );

      const dataBaru = {
        volume_liter: Number(volumeBaru.toFixed(4)),
        persentase,
        status: getStatus(persentase, konfigurasi),
        data_valid: true,
        sumber_data: "simulasi",
        waktu_update_terakhir: sekarang.toISOString()
      };

      await updateFirebaseData(
        env,
        `tps/${tpsId}/kompartemen/${jenis}`,
        dataBaru
      );

      hasil.push({
        tps: tpsId,
        kompartemen: jenis,
        volume_liter: dataBaru.volume_liter,
        persentase,
        status: dataBaru.status
      });
    }
  }

  return {
    success: true,
    message: "Simulasi TPS-02 dan TPS-03 berhasil dijalankan",
    waktu: sekarang.toISOString(),
    hasil
  };
}