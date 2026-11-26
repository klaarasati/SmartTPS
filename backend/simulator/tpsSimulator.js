
import {
  readFirebaseData,
  updateFirebaseData
} from "../firebase/firebaseDatabase.js";

// Jarak sensor ke dasar kompartemen saat kosong
const JARAK_SENSOR_KOSONG_CM = 31;

// Batas akumulasi waktu pertumbuhan per siklus
const BATAS_DELTA_MENIT = 5;

const DAFTAR_TPS = ["TPS-02", "TPS-03"];
const DAFTAR_KOMPARTEMEN = ["basah", "kering"];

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

// Mengubah nilai menjadi angka valid
function nilaiAngka(nilai, nama) {
  if (
    nilai === null ||
    nilai === undefined ||
    nilai === ""
  ) {
    throw new Error(`${nama} belum diisi.`);
  }

  const angka = Number(nilai);

  if (!Number.isFinite(angka)) {
    throw new Error(`${nama} bukan angka yang valid.`);
  }

  return angka;
}

// Mengambil faktor pertumbuhan berdasarkan jam
function getFaktorJam(faktorJam, jam) {
  if (!faktorJam || typeof faktorJam !== "object") {
    throw new Error("Konfigurasi faktor jam tidak ditemukan.");
  }

  let kunci;

  if (jam >= 0 && jam <= 5) {
    kunci = "00_00_05_59";
  } else if (jam >= 6 && jam <= 10) {
    kunci = "06_00_10_59";
  } else if (jam >= 11 && jam <= 14) {
    kunci = "11_00_14_59";
  } else if (jam >= 15 && jam <= 17) {
    kunci = "15_00_17_59";
  } else {
    kunci = "18_00_23_59";
  }

  return nilaiAngka(faktorJam[kunci], `Faktor jam ${kunci}`);
}

// Membuat variasi harian yang konsisten
function getVariasiHarian(tanggal, tpsId, jenis, variasi) {
  const min = nilaiAngka(variasi?.min, "Variasi minimum");
  const max = nilaiAngka(variasi?.max, "Variasi maksimum");

  if (min < 0 || max < min) {
    throw new Error("Rentang variasi harian tidak valid.");
  }

  const teks = `${tanggal}-${tpsId}-${jenis}`;
  let hash = 0;

  for (let i = 0; i < teks.length; i++) {
    hash = (hash * 31 + teks.charCodeAt(i)) >>> 0;
  }

  const angka = (hash % 10001) / 10000;

  return min + angka * (max - min);
}

// Menentukan status kapasitas
function getStatus(persentase, konfigurasi) {
  const batasNormal = nilaiAngka(
    konfigurasi.batas_normal,
    "Batas normal"
  );

  const batasPenuh = nilaiAngka(
    konfigurasi.batas_penuh,
    "Batas penuh"
  );

  if (
    batasNormal < 0 ||
    batasPenuh <= batasNormal ||
    batasPenuh > 100
  ) {
    throw new Error("Konfigurasi batas status tidak valid.");
  }

  if (persentase >= batasPenuh) {
    return "penuh";
  }

  if (persentase > batasNormal) {
    return "hampir_penuh";
  }

  return "normal";
}

// Menentukan waktu pertumbuhan yang digunakan
function hitungDeltaJam(dataLama, sekarang, intervalMenit) {
  const waktuLama = Date.parse(
    dataLama.waktu_update_terakhir
  );

  if (!Number.isFinite(waktuLama)) {
    return Math.min(
      intervalMenit,
      BATAS_DELTA_MENIT
    ) / 60;
  }

  const selisihMenit =
    (sekarang.getTime() - waktuLama) / 60000;

  if (selisihMenit <= 0) {
    return 0;
  }

  return Math.min(
    selisihMenit,
    BATAS_DELTA_MENIT
  ) / 60;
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

  if (!semuaTPS || typeof semuaTPS !== "object") {
    throw new Error("Data TPS tidak ditemukan.");
  }

  const sekarang = new Date();
  const waktuJakarta = getWaktuJakarta(sekarang);

  const intervalMenit = nilaiAngka(
    simulasi.interval_menit ?? 1,
    "Interval simulasi"
  );

  if (intervalMenit <= 0) {
    throw new Error("Interval simulasi harus lebih dari 0.");
  }

  const hasil = [];
  const gagal = [];

  for (const tpsId of DAFTAR_TPS) {
    for (const jenis of DAFTAR_KOMPARTEMEN) {
      try {
        const parameter =
          simulasi.parameter?.[tpsId]?.[jenis];

        const dataLama =
          semuaTPS[tpsId]?.kompartemen?.[jenis];

        if (!parameter || !dataLama) {
          throw new Error(
            `Data ${tpsId} kompartemen ${jenis} tidak ditemukan.`
          );
        }

        const kapasitas = nilaiAngka(
          dataLama.kapasitas_liter ?? 8.19,
          "Kapasitas kompartemen"
        );

        const volumeLama = nilaiAngka(
          dataLama.volume_liter ?? 0,
          "Volume sebelumnya"
        );

        if (
          kapasitas <= 0 ||
          volumeLama < 0 ||
          volumeLama > kapasitas
        ) {
          throw new Error(
            "Kapasitas atau volume kompartemen tidak valid."
          );
        }

        const deltaJam = hitungDeltaJam(
          dataLama,
          sekarang,
          intervalMenit
        );

        const faktorJam = nilaiAngka(
          getFaktorJam(
            parameter.faktor_jam,
            waktuJakarta.jam
          ),
          "Faktor jam"
        );

        const akhirPekan = ["Sat", "Sun"].includes(
          waktuJakarta.hari
        );

        const faktorHari = nilaiAngka(
          akhirPekan
            ? parameter.faktor_hari?.akhir_pekan
            : parameter.faktor_hari?.hari_kerja,
          "Faktor hari"
        );

        const variasiHarian = getVariasiHarian(
          waktuJakarta.tanggal,
          tpsId,
          jenis,
          parameter.variasi_harian
        );

        const lajuDasar = nilaiAngka(
          parameter.laju_dasar_liter_per_jam,
          "Laju dasar pertumbuhan"
        );

        if (
          faktorJam < 0 ||
          faktorHari < 0 ||
          lajuDasar < 0
        ) {
          throw new Error(
            "Faktor pertumbuhan dan laju dasar tidak boleh negatif."
          );
        }

        const pertambahan =
          lajuDasar *
          faktorJam *
          faktorHari *
          variasiHarian *
          deltaJam;

        if (!Number.isFinite(pertambahan)) {
          throw new Error(
            "Hasil pertumbuhan tidak valid."
          );
        }

        const volumeBaru = Math.min(
          kapasitas,
          volumeLama + pertambahan
        );

        const persentase = Number(
          ((volumeBaru / kapasitas) * 100).toFixed(2)
        );

        const tinggiSampah = Number(
          (
            (persentase / 100) *
            JARAK_SENSOR_KOSONG_CM
          ).toFixed(2)
        );

        const jarakSensor = Number(
          (
            JARAK_SENSOR_KOSONG_CM -
            tinggiSampah
          ).toFixed(2)
        );

        const dataBaru = {
          jarak_sensor_cm: jarakSensor,
          tinggi_sampah_cm: tinggiSampah,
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
          delta_menit: Number((deltaJam * 60).toFixed(2)),
          pertambahan_liter: Number(pertambahan.toFixed(4)),
          volume_liter: dataBaru.volume_liter,
          persentase,
          status: dataBaru.status
        });
      } catch (error) {
        gagal.push({
          tps: tpsId,
          kompartemen: jenis,
          error: error.message
        });
      }
    }
  }

  return {
    success: gagal.length === 0,
    message: gagal.length === 0
      ? "Simulasi TPS berhasil dijalankan"
      : "Simulasi selesai dengan beberapa kegagalan",
    waktu: sekarang.toISOString(),
    hasil,
    gagal
  };
}
