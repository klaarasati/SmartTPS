import {
  simpanRiwayatTPS,
  ambilRiwayatMonitoringTPS,
  simpanRingkasanMonitoringPerJam,
  ambilRingkasanMonitoringTPS,
} from "../services/riwayatService.js";

import {
  simpanHasilPemilahan,
  ambilDataPemilahan,
  perbaruiMekanismePemilahan,
} from "../services/pemilahanService.js";

import { jalankanSimulasiTPS } from "../simulator/tpsSimulator.js";
import { jalankanSimulasiPemilahan } from "../services/pemilahanSimulator.js";

import {
  handleTelegramStatus,
  handleTelegramLink,
  handleTelegramLinkStatus,
  handleTelegramWebhook,
} from "../routes/telegramRoutes.js";

import { kirimPesanTelegram } from "../services/telegramService.js";
import { deteksiPerubahanKapasitas } from "../services/notifikasiKapasitasDetector.js";

import { handleHealth } from "../routes/healthRoutes.js";
import { handleGetTPS } from "../routes/tpsRoutes.js";
import { handlePostSensorTPS01 } from "../routes/sensorRoutes.js";

import { hitungPertumbuhanTPS } from "../services/pertumbuhanService.js";
import { hitungPrediksiTPS } from "../services/prediksiService.js";
import { hitungPrioritasTPS } from "../services/prioritasService.js";
import {
  catatPengangkutan,
  ambilRiwayatPengangkutan
} from "../services/pengangkutanService.js";

import {
  readFirebaseData,
  updateFirebaseData,
  writeFirebaseData,
} from "../firebase/firebaseDatabase.js";

import {
  handleGetNotifikasi,
  handleTandaiNotifikasiDibaca,
  handleTandaiSemuaNotifikasiDibaca,
} from "../routes/notifikasiRoutes.js";

function isAdminRequest(request, env) {
  const apiKey = env.ADMIN_API_KEY;

  if (!apiKey) {
    return false;
  }

  const authorization = request.headers.get("Authorization");

  return authorization === `Bearer ${apiKey}`;
}

export default {
  async scheduled(controller, env, ctx) {
  // 1. Menjalankan simulasi TPS-02 dan TPS-03
  try {
    const hasilSimulasi = await jalankanSimulasiTPS(env);
    console.log("Hasil simulasi:", JSON.stringify(hasilSimulasi));
  } catch (error) {
    console.error("Cron simulasi gagal:", error.message);
  }

  // 2. Menyimpan riwayat simulasi TPS-02 dan TPS-03
  try {
    const hasilRiwayat = await simpanRiwayatTPS(env);
    console.log("Hasil penyimpanan riwayat:", JSON.stringify(hasilRiwayat));
  } catch (error) {
    console.error("Cron penyimpanan riwayat gagal:", error.message);
  }

  // 3. Menjalankan simulasi pemilahan TPS-02 dan TPS-03
try {
  const hasilPemilahan = await jalankanSimulasiPemilahan(env);
  console.log("Hasil simulasi pemilahan:", JSON.stringify(hasilPemilahan));

  } catch (error) {
    console.error("Cron simulasi pemilahan gagal:", error.message);
  }


  // 4. Mendeteksi perubahan status kapasitas TPS
  try {
    const hasilNotifikasi = await deteksiPerubahanKapasitas(env);

    console.log(
      "Hasil deteksi notifikasi kapasitas:",
      JSON.stringify(hasilNotifikasi)
    );

    // Mengirim Telegram hanya jika ada perubahan status naik
    for (const item of hasilNotifikasi.hasil ?? []) {
      if (!item.notifikasi_dibuat) {
        continue;
      }

      const statusLabel =
        item.status_sekarang === "hampir_penuh"
          ? "Hampir Penuh"
          : "Penuh";

      const pesan = `
🔔 <b>SmartTPS - ${statusLabel}</b>

TPS: <b>${item.tps}</b>
Kompartemen: <b>${item.kompartemen}</b>
Status: <b>${statusLabel}</b>
Waktu: ${new Date().toLocaleString("id-ID", {
  timeZone: "Asia/Jakarta",
})}
      `;

      try {
        await kirimPesanTelegram(env, pesan);
        console.log(
          `Telegram berhasil dikirim: ${item.tps} - ${item.kompartemen}`
        );
      } catch (error) {
        console.error(
          `Telegram gagal dikirim untuk ${item.tps}:`,
          error.message
        );
      }
    }
  } catch (error) {
    console.error(
      "Cron deteksi notifikasi kapasitas gagal:",
      error.message
    );
  }


  // 5. Menyimpan ringkasan monitoring per jam
  try {
    const hasilRingkasan =
      await simpanRingkasanMonitoringPerJam(env);

    console.log(
      "Hasil penyimpanan ringkasan monitoring:",
      JSON.stringify(hasilRingkasan)
    );
  } catch (error) {
    console.error(
      "Cron penyimpanan ringkasan monitoring gagal:",
      error.message
    );
  }
},

async fetch(request, env, ctx) {
  // Konfigurasi CORS
  const origin = request.headers.get("Origin");

  const allowedOrigins = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "https://smarttps-cdfc4.web.app"
  ];

  const corsHeaders = new Headers({
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  });

  if (allowedOrigins.includes(origin)) {
    corsHeaders.set("Access-Control-Allow-Origin", origin);
  }

  // Menangani permintaan preflight browser
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders
    });
  }

  // Menjalankan seluruh routing API
  const response = await (async () => {
    const url = new URL(request.url);

    // 1. Health check
    if (url.pathname === "/api/health" && request.method === "GET") {
      return handleHealth(request);
    }

    // POST data sensor TPS-01
    if (
      url.pathname === "/api/sensor/tps-01" &&
      request.method === "POST"
    ) {
     return handlePostSensorTPS01(request, env);
 }

    // 2. Membaca data TPS
    if (url.pathname === "/api/tps" && request.method === "GET") {
      return handleGetTPS(env);
    }

    // 3. Membaca riwayat monitoring TPS dengan pagination
if (
  url.pathname === "/api/riwayat-monitoring" &&
  request.method === "GET"
) {
  try {
    const tpsId = url.searchParams.get("tps");
    const batasTerakhir = url.searchParams.get("sebelum");
    const jumlahData = url.searchParams.get("limit") ?? "100";

    if (!tpsId) {
      return Response.json(
        {
          success: false,
          message: "Parameter tps wajib diisi."
        },
        { status: 400 }
      );
    }

    if (
      batasTerakhir !== null &&
      !/^\d+$/.test(batasTerakhir)
    ) {
      return Response.json(
        {
          success: false,
          message: "Parameter sebelum harus berupa timestamp."
        },
        { status: 400 }
      );
    }

    if (!/^\d+$/.test(jumlahData)) {
      return Response.json(
        {
          success: false,
          message: "Parameter limit harus berupa angka."
        },
        { status: 400 }
      );
    }

    const hasil = await ambilRiwayatMonitoringTPS(
      env,
      tpsId,
      batasTerakhir,
      Number(jumlahData)
    );

    return Response.json(hasil);
  } catch (error) {
    console.error("Gagal membaca riwayat monitoring:", error.message);

    return Response.json(
      {
        success: false,
        message: "Gagal mengambil riwayat monitoring",
        error: error.message
      },
      { status: 500 }
    );
  }
}

    // 4. Membaca ringkasan monitoring TPS
    if (
      url.pathname === "/api/ringkasan-monitoring" &&
      request.method === "GET"
    ) {
      try {
        const hasil = await ambilRingkasanMonitoringTPS(env);

        return Response.json(hasil);
      } catch (error) {
        console.error(
          "Gagal membaca ringkasan monitoring:",
          error.message
        );

        return Response.json(
          {
            success: false,
            message: "Gagal mengambil ringkasan monitoring",
            error: error.message,
          },
          { status: 500 }
        );
      }
    }

    // 4. Tes menulis data Firebase
    if (url.pathname === "/api/test-write" && request.method === "POST") {

  if (!isAdminRequest(request, env)) {
    return Response.json(
      { success: false, message: "Akses ditolak" },
      { status: 401 }
    );
  }

  try {
        const result = await writeFirebaseData(
          env,
          "tes_backend_write",
          {
            status: "berhasil",
            pesan: "Backend berhasil menulis data ke Firebase",
            waktu: new Date().toISOString(),
          }
        );

        return Response.json({
          success: true,
          message: "Berhasil menulis data ke Firebase",
          data: result,
        });
      } 
      
      catch (error) {
        console.error("Kesalahan menulis Firebase:", error.message);

        return Response.json(
          {
            success: false,
            message: error.message,
          },
          { status: 500 }
        );
      }
    }

    // 5. Menambahkan konfigurasi simulasi
   if (
  url.pathname === "/api/setup-simulasi" &&
  request.method === "POST"
) {
  if (!isAdminRequest(request, env)) {
    return Response.json(
      { success: false, message: "Akses ditolak" },
      { status: 401 }
    );
  }

  const konfigurasiSimulasi = {
        aktif: true,
        interval_menit: 1,
        zona_waktu: "Asia/Jakarta",
        parameter: {
          "TPS-02": {
            basah: {
              laju_dasar_liter_per_jam: 0.22,
              faktor_jam: {
                "00_00_05_59": 0.5,
                "06_00_10_59": 1.3,
                "11_00_14_59": 1.5,
                "15_00_17_59": 0.8,
                "18_00_23_59": 1.4
              },
              faktor_hari: {
                hari_kerja: 1.0,
                akhir_pekan: 1.25
              },
              variasi_harian: {
                min: 0.8,
                max: 1.2
              }
            },
            kering: {
              laju_dasar_liter_per_jam: 0.12,
              faktor_jam: {
                "00_00_05_59": 0.7,
                "06_00_10_59": 1.0,
                "11_00_14_59": 1.0,
                "15_00_17_59": 1.1,
                "18_00_23_59": 1.2
              },
              faktor_hari: {
                hari_kerja: 1.0,
                akhir_pekan: 1.25
              },
              variasi_harian: {
                min: 0.8,
                max: 1.2
              }
            }
          },
          "TPS-03": {
            basah: {
              laju_dasar_liter_per_jam: 0.20,
              faktor_jam: {
                "00_00_05_59": 0.5,
                "06_00_10_59": 0.9,
                "11_00_14_59": 1.6,
                "15_00_17_59": 1.0,
                "18_00_23_59": 1.0
              },
              faktor_hari: {
                hari_kerja: 1.15,
                akhir_pekan: 0.95
              },
              variasi_harian: {
                min: 0.75,
                max: 1.25
              }
            },
            kering: {
              laju_dasar_liter_per_jam: 0.16,
              faktor_jam: {
                "00_00_05_59": 0.7,
                "06_00_10_59": 1.0,
                "11_00_14_59": 1.3,
                "15_00_17_59": 1.2,
                "18_00_23_59": 0.9
              },
              faktor_hari: {
                hari_kerja: 1.15,
                akhir_pekan: 0.95
              },
              variasi_harian: {
                min: 0.75,
                max: 1.25
              }
            }
          }
        }
      };

      try {
        const result = await writeFirebaseData(
          env,
          "konfigurasi/simulasi",
          konfigurasiSimulasi
        );

        return Response.json({
          success: true,
          message: "Konfigurasi simulasi berhasil ditambahkan",
          data: result
        });
      } catch (error) {
        console.error("Kesalahan menyimpan konfigurasi simulasi:", error.message);

        return Response.json(
          {
            success: false,
            message: error.message
          },
          { status: 500 }
        );
      }
    }


    // 6. Menyiapkan kondisi awal simulasi TPS-02 dan TPS-03
    if (
  url.pathname === "/api/setup-kondisi-awal" &&
  request.method === "POST"
) {
  if (!isAdminRequest(request, env)) {
    return Response.json(
      { success: false, message: "Akses ditolak" },
      { status: 401 }
    );
  }

  try {
        const kondisiAwal = {
          volume_liter: 0,
          persentase: 0,
          status: "normal",
          data_valid: true,
          sumber_data: "simulasi",
          waktu_update_terakhir: new Date().toISOString()
        };

        const paths = [
          "tps/TPS-02/kompartemen/basah",
          "tps/TPS-02/kompartemen/kering",
          "tps/TPS-03/kompartemen/basah",
          "tps/TPS-03/kompartemen/kering"
        ];

        for (const path of paths) {
          await updateFirebaseData(env, path, kondisiAwal);
        }

        return Response.json({
          success: true,
          message: "Kondisi awal TPS-02 dan TPS-03 berhasil disiapkan",
          data: {
            volume_awal_liter: 0,
            jumlah_kompartemen: paths.length
          }
        });
      } catch (error) {
        console.error("Kesalahan menyiapkan kondisi awal:", error.message);

        return Response.json(
          {
            success: false,
            message: error.message
          },
          { status: 500 }
        );
      }
    }

    // Membaca konfigurasi simulasi dari Firebase
if (
  url.pathname === "/api/konfigurasi-simulasi" &&
  request.method === "GET"
) {
  try {
    const data = await readFirebaseData(env, "konfigurasi/simulasi");

    return Response.json({
      success: true,
      message: "Konfigurasi simulasi berhasil dibaca",
      data
    });
  } catch (error) {
    console.error("Gagal membaca konfigurasi simulasi:", error.message);

    return Response.json(
      {
        success: false,
        message: error.message
      },
      { status: 500 }
    );
  }
}
    // 7. Menghitung pertumbuhan sampah
if (
  url.pathname === "/api/pertumbuhan" &&
  request.method === "GET"
) {
  try {
    const hasil = await hitungPertumbuhanTPS(env);

    return Response.json(hasil);
  } catch (error) {
    console.error(
      "Gagal menghitung pertumbuhan sampah:",
      error.message
    );

    return Response.json(
      {
        success: false,
        message: error.message
      },
      { status: 500 }
    );
  }
}

    // Menghitung prediksi kapasitas TPS
if (
  url.pathname === "/api/prediksi" &&
  request.method === "GET"
) {
  try {
    const hasil = await hitungPrediksiTPS(env);

    return Response.json(hasil);
  } catch (error) {
    console.error(
      "Gagal menghitung prediksi TPS:",
      error.message
    );

    return Response.json(
      {
        success: false,
        message: error.message
      },
      { status: 500 }
    );
  }
}

    if (
  url.pathname === "/api/prioritas" &&
  request.method === "GET"
) {
  try {
    const hasil = await hitungPrioritasTPS(env);
    return Response.json(hasil);
  } catch (error) {
    console.error("Gagal menghitung prioritas TPS:", error.message);

    return Response.json(
      {
        success: false,
        message: error.message
      },
      { status: 500 }
    );
  }
}

    if (
  url.pathname === "/api/pengangkutan" &&
  request.method === "POST"
) {
  try {
    const input = await request.json();
    const hasil = await catatPengangkutan(env, input);

    return Response.json(hasil, { status: 201 });
  } catch (error) {
    console.error("Gagal mencatat pengangkutan:", error.message);

    return Response.json(
      {
        success: false,
        message: error.message
      },
      { status: 400 }
    );
  }
} 
    if (
  url.pathname === "/api/pengangkutan" &&
  request.method === "GET"
) {
  try {
    const hasil = await ambilRiwayatPengangkutan(env);
    return Response.json(hasil);
  } catch (error) {
    console.error("Gagal membaca riwayat pengangkutan:", error.message);

    return Response.json(
      {
        success: false,
        message: error.message
      },
      { status: 500 }
    );
  }
}


// GET: mengambil data pemilahan semua TPS
if (request.method === "GET" && url.pathname === "/api/pemilahan") {
  try {
    const hasil = await ambilDataPemilahan(env);
    return Response.json(hasil);
  } catch (error) {
    return Response.json(
      {
        success: false,
        message: error.message,
      },
      { status: 500 }
    );
  }
}

// POST: menyimpan hasil klasifikasi
if (request.method === "POST" && url.pathname === "/api/pemilahan") {
  try {
    const data = await request.json();
    const hasil = await simpanHasilPemilahan(env, data);
    return Response.json(hasil);
  } catch (error) {
    return Response.json(
      {
        success: false,
        message: error.message,
      },
      { status: 400 }
    );
  }
}

// PATCH: memperbarui status mekanisme TPS
const cocokMekanisme = url.pathname.match(
  /^\/api\/pemilahan\/(TPS-01|TPS-02|TPS-03)\/mekanisme$/
);

if (request.method === "PATCH" && cocokMekanisme) {
  try {
    const data = await request.json();
    const tpsId = cocokMekanisme[1];

    const hasil = await perbaruiMekanismePemilahan(
      env,
      tpsId,
      data
    );

    return Response.json(hasil);
  } catch (error) {
    return Response.json(
      {
        success: false,
        message: error.message,
      },
      { status: 400 }
    );
  }
}


    // Mengirim pesan percobaan Telegram
    if (
      url.pathname === "/api/telegram/test" &&
      request.method === "POST"
    ) {
      if (!isAdminRequest(request, env)) {
        return Response.json(
          { success: false, message: "Akses ditolak" },
          { status: 401 }
        );
      }

      try {
        const pesan =
          "🔔 <b>SmartTPS - Tes Notifikasi</b>\n\n" +
          "Notifikasi Telegram berhasil terhubung " +
          "ke backend SmartTPS.\n\n" +
          `Waktu pengujian: ${new Date().toLocaleString("id-ID", {
            timeZone: "Asia/Jakarta",
          })}`;

        const hasil = await kirimPesanTelegram(env, pesan);

        return Response.json({
          success: true,
          message: "Pesan percobaan berhasil dikirim ke Telegram.",
          data: {
            message_id: hasil.result.message_id,
          },
        });
      } catch (error) {
        console.error("Gagal mengirim tes Telegram:", error.message);

        return Response.json(
          {
            success: false,
            message: "Gagal mengirim pesan percobaan Telegram.",
            detail: error.message,
          },
          { status: 500 }
        );
      }
    }

    // Membuat tautan penghubung Telegram untuk petugas
    if (
      url.pathname === "/api/telegram/link" &&
      request.method === "POST"
    ) {
      return await handleTelegramLink(request, env);
    }

    // Memeriksa status koneksi Telegram petugas
    if (
      url.pathname === "/api/telegram/link-status" &&
      request.method === "GET"
    ) {
      return await handleTelegramLinkStatus(request, env);
    }

    // Menerima webhook dari Telegram
    if (
      url.pathname === "/api/telegram/webhook" &&
      request.method === "POST"
    ) {
      return await handleTelegramWebhook(request, env);
    }

    // Status koneksi Telegram Bot
    if (
      url.pathname === "/api/telegram/status" &&
      request.method === "GET"
    ) {
      return await handleTelegramStatus(env);
    }
    
    // GET daftar notifikasi
    if (url.pathname === "/api/notifikasi" && request.method === "GET") {
      return await handleGetNotifikasi(env);
    }

    // PATCH semua notifikasi menjadi dibaca
    if (
      url.pathname === "/api/notifikasi/dibaca-semua" &&
      request.method === "PATCH"
    ) {
      return await handleTandaiSemuaNotifikasiDibaca(env);
    }

    // PATCH satu notifikasi menjadi dibaca
    if (
      url.pathname.startsWith("/api/notifikasi/") &&
      url.pathname.endsWith("/dibaca") &&
      request.method === "PATCH"
    ) {
      const bagianPath = url.pathname.split("/");
      const id = bagianPath[3];

      if (!id) {
        return Response.json(
          { success: false, message: "ID notifikasi tidak valid." },
          { status: 400 }
        );
      }

      return await handleTandaiNotifikasiDibaca(env, id);
    }
// Endpoint khusus untuk tes perubahan status notifikasi kapasitas
if (
  url.pathname === "/api/test-status-notifikasi" &&
  request.method === "POST"
) {
  if (!isAdminRequest(request, env)) {
    return Response.json(
      { success: false, message: "Akses ditolak" },
      { status: 401 }
    );
  }

  try {
    await updateFirebaseData(
      env,
      "status_notifikasi_kapasitas/TPS-02/basah",
      { status: "normal" }
    );

    return Response.json({
      success: true,
      message: "Status pembanding notifikasi TPS-02 basah berhasil diatur menjadi normal."
    });
  } catch (error) {
    console.error("Gagal mengatur status pembanding:", error.message);

    return Response.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}
    // 7. Endpoint tidak ditemukan
        return Response.json(
      {
        success: false,
        message: "Endpoint tidak ditemukan"
      },
      { status: 404 }
    );
  })();

  // Menambahkan header CORS ke seluruh respons API
  const headers = new Headers(response.headers);

  for (const [key, value] of corsHeaders) {
    headers.set(key, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
  },
};