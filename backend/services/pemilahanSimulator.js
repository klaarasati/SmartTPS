
import {
  simpanHasilPemilahan,
  perbaruiMekanismePemilahan,
} from "./pemilahanService.js";

const TPS_SIMULASI = ["TPS-02", "TPS-03"];

function buatHasilKlasifikasi() {
  // Simulasi hasil kategori sampah
  const kategori = Math.random() < 0.5 ? "basah" : "kering";

  // Simulasi nilai kelembapan berdasarkan kategori
  const kelembapan =
    kategori === "basah"
      ? Math.floor(Math.random() * 26) + 65 // 65–90%
      : Math.floor(Math.random() * 31) + 10; // 10–40%

  return {
    kategori,
    kelembapan,
    proses: "selesai",
    sumber_data: "simulasi",
  };
}

export async function jalankanSimulasiPemilahan(env) {
  const hasilSimulasi = await Promise.all(
    TPS_SIMULASI.map(async (tpsId) => {
      // Simulasi status seluruh mekanisme tetap terhubung
      await perbaruiMekanismePemilahan(env, tpsId, {
        sensor: "terhubung",
        servo: "siap",
        sistem: "aktif",
      });

      // Simulasi hasil pemilahan
      const hasil = buatHasilKlasifikasi();

      return simpanHasilPemilahan(env, {
        tps_id: tpsId,
        ...hasil,
      });
    })
  );

  return {
    success: true,
    message: "Simulasi pemilahan TPS-02 dan TPS-03 berhasil dijalankan.",
    hasil: hasilSimulasi,
  };
}
