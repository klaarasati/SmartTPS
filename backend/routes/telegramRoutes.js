// backend/routes/telegramRoutes.js
import { cekBotTelegram } from "../services/telegramService.js";

export async function handleTelegramStatus(env) {
  try {
    const bot = await cekBotTelegram(env);

    return Response.json({
      success: true,
      message: "Telegram Bot berhasil terhubung.",
      bot: {
        username: bot.username,
        nama: bot.first_name,
      },
    });
  } catch (error) {
    console.error("Kesalahan Telegram:", error.message);

    return Response.json(
      {
        success: false,
        message: "Telegram Bot gagal terhubung.",
        detail: error.message,
      },
      { status: 500 }
    );
  }
}