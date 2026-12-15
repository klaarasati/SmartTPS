
import { cekBotTelegram } from "../services/telegramService.js";
import {
  readFirebaseData,
  writeFirebaseData,
  updateFirebaseData,
} from "../firebase/firebaseDatabase.js";
import { verifikasiFirebaseIdToken } from "../firebase/firebaseUserAuth.js";

const MASA_BERLAKU_TOKEN = 10 * 60 * 1000;

// Mengambil identitas petugas dari Firebase ID Token.
async function ambilPengguna(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const idToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!idToken) {
    throw new Error("Token autentikasi tidak ditemukan.");
  }

  return verifikasiFirebaseIdToken(env, idToken);
}

// Membuat token acak yang sulit ditebak.
function buatTokenAcak() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);

  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// Membuat tautan penghubung Telegram.
export async function handleTelegramLink(request, env) {
  try {
    const pengguna = await ambilPengguna(request, env);
    const bot = await cekBotTelegram(env);

    if (!bot.username) {
      throw new Error("Username Telegram Bot tidak tersedia.");
    }

    const token = buatTokenAcak();
    const sekarang = Date.now();

    await writeFirebaseData(
      env,
      `telegram_link_tokens/${token}`,
      {
        uid: pengguna.uid,
        email: pengguna.email,
        dibuat_pada: sekarang,
        kedaluwarsa_pada: sekarang + MASA_BERLAKU_TOKEN,
        digunakan: false,
      }
    );

    return Response.json({
      success: true,
      message: "Tautan Telegram berhasil dibuat.",
      link: `https://t.me/${bot.username}?start=${token}`,
      expires_in: 600,
    });
  } catch (error) {
    console.error("Gagal membuat tautan Telegram:", error.message);

    return Response.json(
      {
        success: false,
        message: error.message,
      },
      { status: 400 }
    );
  }
}

// Memeriksa status Telegram milik petugas yang sedang login.
export async function handleTelegramLinkStatus(request, env) {
  try {
    const pengguna = await ambilPengguna(request, env);

    const telegram = await readFirebaseData(
      env,
      `profil/${pengguna.uid}/telegram`
    );

    return Response.json({
      success: true,
      connected: Boolean(telegram?.chat_id),
      telegram: telegram || null,
    });
  } catch (error) {
    console.error("Gagal memeriksa Telegram:", error.message);

    return Response.json(
      {
        success: false,
        message: error.message,
      },
      { status: 401 }
    );
  }
}

// Menerima pesan /start dari Telegram Bot.
export async function handleTelegramWebhook(request, env) {
  try {
    const secret = env.TELEGRAM_WEBHOOK_SECRET;
    const secretHeader = request.headers.get(
      "X-Telegram-Bot-Api-Secret-Token"
    );

    if (!secret || secretHeader !== secret) {
      return Response.json(
        { success: false, message: "Webhook tidak terautentikasi." },
        { status: 401 }
      );
    }

    const update = await request.json();
    const message = update.message;

    if (!message?.text || !message?.chat?.id) {
      return Response.json({ success: true });
    }

    const cocok = message.text.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]+)$/);

    if (!cocok) {
      return Response.json({ success: true });
    }

    const token = cocok[1];

    const dataToken = await readFirebaseData(
      env,
      `telegram_link_tokens/${token}`
    );

    if (
      !dataToken ||
      dataToken.digunakan ||
      Date.now() > dataToken.kedaluwarsa_pada
    ) {
      return Response.json({
        success: false,
        message: "Tautan tidak valid atau sudah kedaluwarsa.",
      });
    }

    const chatId = String(message.chat.id);

    await updateFirebaseData(
      env,
      `profil/${dataToken.uid}/telegram`,
      {
        chat_id: chatId,
        username: message.from?.username || null,
        first_name: message.from?.first_name || null,
        terhubung_pada: new Date().toISOString(),
      }
    );

    await updateFirebaseData(
      env,
      `telegram_link_tokens/${token}`,
      {
        digunakan: true,
        digunakan_pada: Date.now(),
      }
    );

    const telegramToken = env.TELEGRAM_BOT_TOKEN;

    await fetch(
      `https://api.telegram.org/bot${telegramToken}/sendMessage`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: "Akun Telegram berhasil dihubungkan dengan SmartTPS. Kamu akan menerima notifikasi melalui Telegram.",
        }),
      }
    );

    return Response.json({ success: true });
  } catch (error) {
    console.error("Kesalahan Telegram Webhook:", error.message);

    return Response.json(
      { success: false, message: "Gagal memproses webhook Telegram." },
      { status: 500 }
    );
  }
}

// Mempertahankan pemeriksaan koneksi bot yang sudah ada.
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
