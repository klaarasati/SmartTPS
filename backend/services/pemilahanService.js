import {
  readFirebaseData,
  writeFirebaseData,
  updateFirebaseData,
} from "../firebase/firebaseDatabase.js";

const DAFTAR_TPS = ["TPS-01", "TPS-02", "TPS-03"];

const DAFTAR_KATEGORI = ["basah", "kering"];
const DAFTAR_PROSES = ["selesai", "berjalan", "gagal"];
const DAFTAR_SUMBER = ["iot", "simulasi"];

function validasiTPS(tpsId) {
  if (!DAFTAR_TPS.includes(tpsId)) {
    throw new Error("ID TPS tidak valid.");
  }
}

function validasiObjek(data) {
  return data !== null && typeof data === "object" && !Array.isArray(data);
}

// Menyimpan hasil klasifikasi terbaru dan riwayatnya.
export async function simpanHasilPemilahan(env, data) {
  if (!validasiObjek(data)) {
    throw new Error("Data pemilahan tidak valid.");
  }

  const {
    tps_id,
    kategori,
    kelembapan = null,
    proses,
    sumber_data,
    waktu,
  } = data;

  validasiTPS(tps_id);

  if (kategori !== null && kategori !== undefined &&
      !DAFTAR_KATEGORI.includes(kategori)) {
    throw new Error("Kategori pemilahan tidak valid.");
  }

  if (!DAFTAR_PROSES.includes(proses)) {
    throw new Error("Status proses pemilahan tidak valid.");
  }

  if (!DAFTAR_SUMBER.includes(sumber_data)) {
    throw new Error("Sumber data harus iot atau simulasi.");
  }

  if (kelembapan !== null &&
      (typeof kelembapan !== "number" ||
       !Number.isFinite(kelembapan) ||
       kelembapan < 0 ||
       kelembapan > 100)) {
    throw new Error("Nilai kelembapan harus antara 0 sampai 100.");
  }

  if (proses === "selesai" && !DAFTAR_KATEGORI.includes(kategori)) {
    throw new Error("Kategori wajib tersedia jika proses selesai.");
  }

  const waktuPencatatan = waktu
    ? new Date(waktu)
    : new Date();

  if (Number.isNaN(waktuPencatatan.getTime())) {
    throw new Error("Format waktu pemilahan tidak valid.");
  }

  const timestamp = waktuPencatatan.getTime();
  const waktuISO = waktuPencatatan.toISOString();

  const mekanisme = await readFirebaseData(
  env,
  `pemilahan/${tps_id}/mekanisme`
);

const hasil = {
  tps_id,
  kategori: kategori ?? null,
  kelembapan,
  proses,
  sumber_data,
  status_mekanisme: mekanisme ?? null,
  timestamp,
  waktu: waktuISO,
};

  const idRiwayat = `${timestamp}_${crypto.randomUUID()}`;

  await writeFirebaseData(
    env,
    `pemilahan/${tps_id}/terbaru`,
    hasil
  );

  await writeFirebaseData(
    env,
    `pemilahan/${tps_id}/riwayat/${idRiwayat}`,
    hasil
  );

  return {
    success: true,
    message: "Hasil pemilahan berhasil disimpan.",
    hasil,
  };
}

// Mengambil data terbaru, riwayat, dan status mekanisme semua TPS.
export async function ambilDataPemilahan(env) {
  const hasil = await Promise.all(
    DAFTAR_TPS.map(async (tpsId) => {
      const data = await readFirebaseData(
        env,
        `pemilahan/${tpsId}`
      );

      const riwayat = data?.riwayat
        ? Object.values(data.riwayat)
            .filter(Boolean)
            .sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))
        : [];

      return {
        tps_id: tpsId,
        terbaru: data?.terbaru ?? null,
        riwayat,
        mekanisme: data?.mekanisme ?? null,
      };
    })
  );

  return {
    success: true,
    message: "Data pemilahan berhasil diambil.",
    hasil,
  };
}

// Memperbarui status sensor, servo, dan sistem.
export async function perbaruiMekanismePemilahan(env, tpsId, data) {
  validasiTPS(tpsId);

  if (!validasiObjek(data)) {
    throw new Error("Data mekanisme tidak valid.");
  }

  const kolomDiizinkan = ["sensor", "servo", "sistem"];
  const pembaruan = {};

  for (const [key, value] of Object.entries(data)) {
    if (!kolomDiizinkan.includes(key)) {
      throw new Error(`Kolom mekanisme ${key} tidak diizinkan.`);
    }

    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`Status ${key} tidak valid.`);
    }

    pembaruan[key] = value.trim();
  }

  if (Object.keys(pembaruan).length === 0) {
    throw new Error("Tidak ada status mekanisme yang diperbarui.");
  }

  pembaruan.waktu_update_terakhir = new Date().toISOString();
  await updateFirebaseData(
    env,
    `pemilahan/${tpsId}/mekanisme`,
    pembaruan
  );

  return {
    success: true,
    message: "Status mekanisme berhasil diperbarui.",
    hasil: pembaruan,
  };
}
