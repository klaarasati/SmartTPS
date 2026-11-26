import { getAllTPS } from "../services/tpsService.js";

export async function handleGetTPS(env) {
  try {
    const result = await getAllTPS(env);
    return Response.json(result);
  } catch (error) {
    console.error("Kesalahan membaca TPS:", error.message);

    return Response.json(
      {
        success: false,
        message: "Gagal mengambil data TPS dari Firebase",
      },
      { status: 500 }
    );
  }
}
