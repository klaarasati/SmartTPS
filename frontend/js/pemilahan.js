import { IKON } from "./tps-data.js";
import { apiGet } from "./api.js";
import { mulai } from "./session.js";

const $ = id => document.getElementById(id);

// ---------- 1. AMBIL DATA DARI BACKEND ----------

async function getDataPemilahan() {
  const respons = await apiGet("/api/pemilahan");

  if (!respons.success || !Array.isArray(respons.hasil)) {
    throw new Error("Data pemilahan tidak dapat dibaca.");
  }

  return respons.hasil;
}

// ---------- 2. ATURAN TAMPILAN ----------

const MEKANISME = [
  {
    kunci: "sensor",
    label: "Sensor kelembapan",
    normal: "terhubung",
    status: {
      terhubung: ["badge-normal", "Terhubung"],
      terputus: ["badge-penuh", "Terputus"]
    }
  },
  {
    kunci: "servo",
    label: "Motor servo",
    normal: "siap",
    status: {
      siap: ["badge-normal", "Siap"],
      gangguan: ["badge-penuh", "Gangguan"]
    }
  },
  {
    kunci: "sistem",
    label: "Sistem pemilahan",
    normal: "aktif",
    status: {
      aktif: ["badge-normal", "Aktif"],
      nonaktif: ["badge-abu", "Nonaktif"]
    }
  },
];

// ---------- 3. FORMAT WAKTU ----------

const ZONA_WAKTU = "Asia/Jakarta";

const IKON_INFO = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`;

// ---------- 4. RENDER STATUS MEKANISME ----------

function renderMekanisme(daftarTPS) {
  const list = $("mekList");
  const seluruhStatus = [];
  const tpsBelumTersedia = [];
  let adaMasalah = false;

  list.innerHTML = daftarTPS.map(t => {
    const mekanisme = t.mekanisme;
    let kosong = false;

    const baris = MEKANISME.map(x => {
      const nilai = mekanisme?.[x.kunci];
      const [kelas, teks] = x.status[nilai] ||
        ["badge-abu", "Belum tersedia"];

      seluruhStatus.push({
        tersedia: Boolean(nilai),
        normal: nilai === x.normal
      });

      if (!nilai) kosong = true;
      else if (nilai !== x.normal) adaMasalah = true;

      return `
        <li>
          <span>${x.label}</span>
          <span class="badge ${kelas}">${teks}</span>
        </li>`;
    }).join("");

    if (kosong) tpsBelumTersedia.push(t.tps_id);

    return `
      <div class="mek-kolom">
        <p class="mek-tps">${t.tps_id}</p>
        <ul class="mek-list">${baris}</ul>
      </div>`;
  }).join("");

  const tersedia = seluruhStatus.some(x => x.tersedia);
  const aman = seluruhStatus.every(x => x.normal);

  const note = $("mekNote");

  note.classList.toggle("warn", tersedia && adaMasalah);
  note.classList.toggle("netral", tersedia && !adaMasalah && !aman);

  let pesan;

  if (!tersedia) {
    pesan = "Status mekanisme belum tersedia.";
  } else if (aman) {
    pesan = "Mekanisme siap; tidak ada gangguan terdeteksi.";
  } else if (!adaMasalah) {
    pesan = `Status ${tpsBelumTersedia.join(", ")} belum tersedia. Tidak ada gangguan terdeteksi di TPS lain.`;
  } else {
    pesan = "Ada gangguan atau perangkat belum aktif; periksa mekanisme.";
  }

  note.innerHTML = `${IKON_INFO} ${pesan}`;
}

// ---------- 5. INIT ----------

async function init() {
  $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: ZONA_WAKTU
  });

  $("iconBasah").innerHTML = IKON.basah;
  $("iconKering").innerHTML = IKON.kering;

  try {
    const data = await getDataPemilahan();

    renderMekanisme(data);

  } catch (error) {
    console.error("Gagal memuat data pemilahan:", error);

    $("mekList").innerHTML = `
      <p class="muted">Status mekanisme tidak dapat dimuat.</p>`;

    $("mekNote").textContent =
      "Periksa koneksi backend dan Firebase.";
  }
}

mulai(init);