
const API_ML = "http://127.0.0.1:8000/predict";

const daftarPrediksi = [
  { tps: "TPS-02", kompartemen: "basah" },
  { tps: "TPS-02", kompartemen: "kering" },
  { tps: "TPS-03", kompartemen: "basah" },
  { tps: "TPS-03", kompartemen: "kering" },
];

const formatLiter = nilai => Number(nilai).toFixed(3);
const formatPersen = nilai => Number(nilai).toFixed(2);

async function prediksiSatu(item) {
  const url = new URL(API_ML);
  url.searchParams.set("tps", item.tps);
  url.searchParams.set("kompartemen", item.kompartemen);

  const response = await fetch(url);

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || `HTTP ${response.status}`);
  }

  return response.json();
}

// Mengambil setiap prediksi secara independen.
export async function ambilPrediksiML() {
  const hasil = await Promise.allSettled(
    daftarPrediksi.map(prediksiSatu)
  );

  return hasil
    .filter(item => item.status === "fulfilled")
    .map(item => item.value);
}

function buatKartu(data) {
  const namaKompartemen =
    data.kompartemen === "basah" ? "Basah" : "Kering";

  return `
    <div class="ml-item">
      <div class="ml-header">
        <strong>${data.tps}</strong>
        <span>${namaKompartemen}</span>
      </div>

      <div class="ml-label">Keterisian saat ini</div>
      <div class="ml-value">${formatPersen(data.v_now_persen)}%</div>

      <div class="ml-label">Prediksi 60 menit ke depan</div>
      <div class="ml-value ml-highlight">
        ${formatPersen(data.prediksi_persen)}%
      </div>

      <div class="ml-liter">
        ${formatLiter(data.prediksi_liter)} L
      </div>
    </div>
  `;
}

// Tetap digunakan oleh halaman Analisis Data.
export async function renderPrediksiML() {
  const wadah = document.getElementById("hasilPrediksiML");

  if (!wadah) return;

  wadah.innerHTML = "<p>Mengambil prediksi dari ML API...</p>";

  try {
    const hasil = await ambilPrediksiML();

    if (hasil.length === 0) {
      throw new Error("Tidak ada prediksi yang berhasil diperoleh.");
    }

    wadah.innerHTML = `
      <div class="ml-grid">
        ${hasil.map(buatKartu).join("")}
      </div>
      <p class="ml-catatan">
        Prediksi menggunakan model Random Forest untuk 60 menit ke depan.
        TPS-01 tidak ditampilkan karena belum memiliki data historis
        valid untuk model.
      </p>
    `;
  } catch (error) {
    wadah.innerHTML = `
      <div class="ml-error">
        <strong>Prediksi ML belum dapat dimuat.</strong>
        <p>${error.message}</p>
        <p>Pastikan Python ML API sedang berjalan.</p>
      </div>
    `;
  }
}
