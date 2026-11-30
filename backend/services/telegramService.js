
export async function cekBotTelegram(env) {
  const token = env.TELEGRAM_BOT_TOKEN;

  if (!token) {
    throw new Error("Token Telegram belum tersedia.");
  }

  const response = await fetch(
    `https://api.telegram.org/bot${token}/getMe`
  );

  const hasil = await response.json();

  if (!response.ok || !hasil.ok) {
    throw new Error(
      hasil.description || "Gagal menghubungkan Telegram Bot."
    );
  }

  return hasil.result;
}

export async function kirimPesanTelegram(env, pesan) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    throw new Error("Token atau Chat ID Telegram belum tersedia.");
  }

  const response = await fetch(
    `https://api.telegram.org/bot${token}/sendMessage`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: pesan,
        parse_mode: "HTML",
      }),
    }
  );

  const hasil = await response.json();

  if (!response.ok || !hasil.ok) {
    throw new Error(
      hasil.description || "Gagal mengirim pesan Telegram."
    );
  }

  return hasil;
}
