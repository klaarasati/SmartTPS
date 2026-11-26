// backend/services/telegramService.js

const URL_TELEGRAM = "https://api.telegram.org";

export async function cekBotTelegram(env) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new Error("Token Telegram belum dikonfigurasi.");
  }

  const url = `${URL_TELEGRAM}/bot${env.TELEGRAM_BOT_TOKEN}/getMe`;

  const response = await fetch(url);
  const hasil = await response.json();

  if (!response.ok || !hasil.ok) {
    throw new Error("Gagal memverifikasi Telegram Bot.");
  }

  return hasil.result;
}

export async function kirimPesanTelegram(env, chatId, pesan) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new Error("Token Telegram belum dikonfigurasi.");
  }

  if (!chatId || !pesan) {
    throw new Error("Chat ID dan pesan wajib diisi.");
  }

  const url =
    `${URL_TELEGRAM}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      chat_id: chatId,
      text: pesan,
    }),
  });

  const hasil = await response.json();

  if (!response.ok || !hasil.ok) {
    throw new Error(
      hasil.description || "Gagal mengirim pesan Telegram."
    );
  }

  return hasil.result;
}