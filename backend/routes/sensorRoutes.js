import { simpanDataSensorTPS01 } from "../services/sensorservice.js";

export async function handlePostSensorTPS01(request, env) {
  try {
    const token = request.headers.get("Authorization");

    if (
      !env.SENSOR_API_KEY ||
      token !== `Bearer ${env.SENSOR_API_KEY}`
    ) {
      return Response.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    let input;

    try {
      input = await request.json();
    } catch {
      return Response.json(
        { success: false, message: "Format JSON tidak valid." },
        { status: 400 }
      );
    }

    const hasil = await simpanDataSensorTPS01(env, input);

    return Response.json(hasil, { status: 200 });
  } catch (error) {
    console.error("Kesalahan menerima sensor TPS-01:", error.message);

    return Response.json(
      {
        success: false,
        message: error.message || "Gagal menyimpan data sensor."
      },
      { status: 400 }
    );
  }
}