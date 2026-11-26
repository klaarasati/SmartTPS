
import { readFirebaseData } from "../firebase/firebaseDatabase.js";
import { hitungPrediksiTPS } from "./prediksiService.js";

const DAFTAR_TPS = ["TPS-01", "TPS-02", "TPS-03"];
const DAFTAR_KOMPARTEMEN = ["basah", "kering"];

export async function hitungPrioritasTPS(env) {
  const konfigurasi = await readFirebaseData(env, "konfigurasi");
  const prediksi = await hitungPrediksiTPS(env);

  const batasNormal = Number(konfigurasi?.batas_normal ?? 59);
  const batasPenuh = Number(konfigurasi?.batas_penuh ?? 85);
  const batasEstimasi = Number(
    konfigurasi?.batas_estimasi_prioritas_jam ?? 6
  );

  const hasil = [];

  for (const tpsId of DAFTAR_TPS) {
    const dataKompartemen = [];

    for (const jenis of DAFTAR_KOMPARTEMEN) {
      const data = prediksi.hasil?.[tpsId]?.[jenis];

      if (!data || data.status !== "tersedia") {
        dataKompartemen.push({
          jenis,
          status: "menunggu_data_valid",
          tingkat_prioritas: null,
          alasan: "Belum ada data kompartemen yang valid",
          estimasi_menuju_85_persen_jam: null
        });

        continue;
      }

      const persentase = Number(data.persentase_sekarang);
      const volume = Number(data.volume_sekarang_liter);
      const estimasi = data.prediksi?.menuju_85_persen;

      if (
        !Number.isFinite(persentase) ||
        !Number.isFinite(volume) ||
        persentase < 0 ||
        volume < 0
      ) {
        dataKompartemen.push({
          jenis,
          status: "data_tidak_valid",
          tingkat_prioritas: null,
          alasan: "Nilai kapasitas atau volume tidak valid",
          estimasi_menuju_85_persen_jam: null
        });

        continue;
      }

      const estimasiJam =
        estimasi?.status === "tersedia" &&
        Number.isFinite(Number(estimasi.estimasi_jam)) &&
        Number(estimasi.estimasi_jam) >= 0
          ? Number(estimasi.estimasi_jam)
          : null;

      let tingkatPrioritas;
      let alasan;

      if (persentase >= batasPenuh) {
        tingkatPrioritas = 1;
        alasan = "Kapasitas sudah mencapai atau melewati 85%";
      } else if (persentase > batasNormal) {
        tingkatPrioritas = 2;
        alasan = "Kapasitas hampir penuh";
      } else if (
        estimasiJam !== null &&
        estimasiJam <= batasEstimasi
      ) {
        tingkatPrioritas = 3;
        alasan =
          "Diprediksi mencapai 85% dalam batas waktu prioritas";
      } else {
        tingkatPrioritas = 4;
        alasan = estimasiJam === null
          ? "Kapasitas normal, estimasi belum tersedia"
          : "Kapasitas normal dan estimasi masih lebih dari batas waktu prioritas";
      }

      dataKompartemen.push({
        jenis,
        status: "tersedia",
        persentase,
        volume_liter: volume,
        tingkat_prioritas: tingkatPrioritas,
        alasan,
        estimasi_menuju_85_persen_jam: estimasiJam
      });
    }

    const kompartemenValid = dataKompartemen.filter(
      item => item.status === "tersedia"
    );

    if (kompartemenValid.length === 0) {
      hasil.push({
        tps_id: tpsId,
        status: "menunggu_data_valid",
        tingkat_prioritas: null,
        alasan: "Belum ada data kompartemen yang valid",
        kompartemen: dataKompartemen
      });

      continue;
    }

    const prioritasTertinggi = Math.min(
      ...kompartemenValid.map(item => item.tingkat_prioritas)
    );

    const kompartemenPrioritas = kompartemenValid
      .filter(item => item.tingkat_prioritas === prioritasTertinggi)
      .sort((a, b) => {
        const estimasiA =
          a.estimasi_menuju_85_persen_jam ?? Infinity;
        const estimasiB =
          b.estimasi_menuju_85_persen_jam ?? Infinity;

        if (estimasiA !== estimasiB) {
          return estimasiA - estimasiB;
        }

        return b.persentase - a.persentase;
      });

    hasil.push({
      tps_id: tpsId,
      status: "tersedia",
      tingkat_prioritas: prioritasTertinggi,
      alasan: kompartemenPrioritas[0].alasan,
      estimasi_menuju_85_persen_jam:
        kompartemenPrioritas[0].estimasi_menuju_85_persen_jam,
      persentase_tertinggi: Math.max(
        ...kompartemenValid.map(item => item.persentase)
      ),
      kompartemen: dataKompartemen
    });
  }

  hasil.sort((a, b) => {
    if (a.tingkat_prioritas === null) return 1;
    if (b.tingkat_prioritas === null) return -1;

    if (a.tingkat_prioritas !== b.tingkat_prioritas) {
      return a.tingkat_prioritas - b.tingkat_prioritas;
    }

    const estimasiA =
      a.estimasi_menuju_85_persen_jam ?? Infinity;
    const estimasiB =
      b.estimasi_menuju_85_persen_jam ?? Infinity;

    if (estimasiA !== estimasiB) {
      return estimasiA - estimasiB;
    }

    return (
      (b.persentase_tertinggi ?? 0) -
      (a.persentase_tertinggi ?? 0)
    );
  });

  return {
    success: true,
    message: "Prioritas TPS berhasil dihitung",
    batas_estimasi_prioritas_jam: batasEstimasi,
    hasil
  };
}
