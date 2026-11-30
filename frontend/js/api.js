
const API_BASE_URL = "https://smarttps-backend.aisyahnurulwafa2.workers.dev";

async function requestAPI(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch (error) {
    throw new Error(
      "Tidak dapat terhubung ke backend. Pastikan Cloudflare Worker sedang berjalan."
    );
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
