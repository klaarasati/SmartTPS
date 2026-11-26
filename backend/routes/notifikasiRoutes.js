
 // backend/routes/notifikasiRoutes.js
import {
  ambilNotifikasi,
  tandaiNotifikasiDibaca,
  tandaiSemuaDibaca,
} from "../services/notifikasiService.js";

// GET daftar notifikasi
export async function handleGetNotifikasi(env) {
  try {
    const data = await ambilNotifikasi(env);

    return Response.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Kesalahan mengambil notifikasi:", error.message);

    return Response.json(
      {
        success: false,
        message: "Gagal mengambil notifikasi.",
      },
      { status: 500 }
    );
  }
}

// PATCH satu notifikasi menjadi dibaca
export async function handleTandaiNotifikasiDibaca(env, id) {
  try {
    const hasil = await tandaiNotifikasiDibaca(env, id);

    return Response.json({
      success: true,
      message: "Notifikasi berhasil ditandai dibaca.",
      data: hasil,
    });
  } catch (error) {
    console.error("Kesalahan menandai notifikasi:", error.message);

    const status =
      error.message === "Notifikasi tidak ditemukan." ? 404 : 500;

    return Response.json(
      {
        success: false,
        message: error.message,
      },
      { status }
    );
  }
}

// PATCH semua notifikasi menjadi dibaca
export async function handleTandaiSemuaNotifikasiDibaca(env) {
  try {
    const hasil = await tandaiSemuaDibaca(env);

    return Response.json({
      success: true,
      message: "Semua notifikasi berhasil ditandai dibaca.",
      data: hasil,
    });
  } catch (error) {
    console.error("Kesalahan menandai semua notifikasi:", error.message);

    return Response.json(
      {
        success: false,
        message: "Gagal menandai semua notifikasi.",
      },
      { status: 500 }
    );
  }
}
