
const API_BASE_URL = "https://smarttps-backend.aisyahnurulwafa2.workers.dev";
const API_TIMEOUT = 15000;

async function requestAPI(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT);

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        `Permintaan ke ${path} melewati batas waktu 15 detik.`
      );
    }

    throw new Error(
      "Tidak dapat terhubung ke backend. Periksa koneksi dan Cloudflare Worker."
    );
  } finally {
    clearTimeout(timeout);
  }

  let hasil;

  try {
    hasil = await response.json();
  } catch {
    throw new Error("Respons backend bukan JSON yang valid.");
  }

  if (!response.ok) {
    throw new Error(
      hasil.message || `Permintaan gagal. HTTP ${response.status}`
    );
  }

  return hasil;
}

export function apiGet(path) {
  return requestAPI(path);
}

export function apiPost(path, data) {
  return requestAPI(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
}

export function apiPatch(path, data) {
  return requestAPI(path, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
}
