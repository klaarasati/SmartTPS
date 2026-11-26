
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

const KATEGORI = {
  basah: {
    nama: "Sampah Basah",
    badge: "Kategori basah",
    kelas: "badge-normal",
    tujuan: "basah"
  },
  kering: {
    nama: "Sampah Kering",
    badge: "Kategori kering (non-basah)",
    kelas: "badge-abu",
    tujuan: "kering"
  },
};

const PROSES = {
  selesai: {
    kelas: "badge-normal",
    singkat: "Selesai",
    panjang: k => `Selesai — dialihkan ke kompartemen ${k}`
  },
  berjalan: {
    kelas: "badge-hampir",
    singkat: "Diproses",
    panjang: () => "Sedang diproses"
  },
  gagal: {
    kelas: "badge-penuh",
    singkat: "Gagal",
    panjang: () => "Gagal — periksa mekanisme"
  },
};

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

function formatWaktuPanjang(iso) {
  const d = new Date(iso);

  if (Number.isNaN(d.getTime())) return "Waktu tidak tersedia";

  const tgl = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: ZONA_WAKTU
  });

  const jam = d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: ZONA_WAKTU
  }).replace(":", ".");

  return `${tgl} · ${jam} WIB`;
}


function formatSlotJam(iso) {
  const d = new Date(iso);

  const tanggal = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta"
  });

  const jam = d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta"
  });

  return `${tanggal} · ${jam}.00 WIB`;
}

function waktuValid(iso) {
  return iso && !Number.isNaN(new Date(iso).getTime());
}

function timestamp(data) {
  return data.timestamp ?? new Date(data.waktu).getTime();
}

const IKON_INFO = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`;

// ---------- 4. RENDER HASIL TERBARU ----------

function renderHasil(daftarTPS) {
  const el = $("hasilCard");

  const hasilTerbaru = daftarTPS
    .map(t => t.terbaru)
    .filter(h =>
      h &&
      KATEGORI[h.kategori] &&
      PROSES[h.proses] &&
      waktuValid(h.waktu)
    )
    .sort((a, b) => timestamp(b) - timestamp(a))[0];

  if (!hasilTerbaru) {
    el.innerHTML = `
      <div class="hasil-top">
        <span class="eyebrow">Hasil klasifikasi terbaru</span>
      </div>
      <p class="muted">Belum ada hasil klasifikasi dari sistem.</p>`;
    return;
  }

  const h = hasilTerbaru;
  const kat = KATEGORI[h.kategori];
  const proses = PROSES[h.proses];
  const adaNilai =
    typeof h.kelembapan === "number" &&
    Number.isFinite(h.kelembapan);

  el.innerHTML = `
    <div class="hasil-top">
      <span class="eyebrow">Hasil klasifikasi terbaru</span>
      <span class="badge badge-abu">${h.tps_id}</span>
    </div>

    <div class="hasil-body">
      <div>
        <div class="hasil-title">
          <span class="hasil-icon ${h.kategori}">
            ${IKON[h.kategori]}
          </span>
          <h2>${kat.nama}</h2>
        </div>

        <span class="badge ${kat.kelas}">${kat.badge}</span>

        <p class="hasil-meta">
          ${formatWaktuPanjang(h.waktu)}
        </p>

        <div class="proses">
          Status proses:
          <span class="badge ${proses.kelas}">
            ${proses.panjang(kat.tujuan)}
          </span>
        </div>
      </div>

      <div class="kelembapan ${adaNilai ? "ada" : ""}">
        <span class="lbl">Kelembapan</span>
        <strong>${adaNilai ? h.kelembapan + "%" : "— —"}</strong>
        <small>
          ${adaNilai ? "Dari sensor kelembapan" : "Nilai belum tersedia"}
        </small>
      </div>
    </div>

    <p class="hasil-note">
      Kategori sampah ditentukan berdasarkan tingkat kelembapan.
      Nilai kelembapan tidak ditampilkan bila sensor belum mengirim data.
    </p>`;
}

// ---------- 5. RENDER STATUS MEKANISME ----------

function renderMekanisme(daftarTPS) {
  const list = $("mekList");
  const seluruhStatus = [];

  list.innerHTML = daftarTPS.map(t => {
    const mekanisme = t.mekanisme;

    const baris = MEKANISME.map(x => {
      const nilai = mekanisme?.[x.kunci];
      const [kelas, teks] = x.status[nilai] ||
        ["badge-abu", "Belum tersedia"];

      seluruhStatus.push({
        tersedia: Boolean(nilai),
        normal: nilai === x.normal
      });

      return `
        <li>
          <span>${x.label}</span>
          <span class="badge ${kelas}">${teks}</span>
        </li>`;
    }).join("");

    return `
      <li class="mek-tps">
        <strong>${t.tps_id}</strong>
      </li>
      ${baris}`;
  }).join("");

  const tersedia = seluruhStatus.some(x => x.tersedia);
  const aman = seluruhStatus.every(x => x.normal);

  const note = $("mekNote");

  note.classList.toggle("warn", tersedia && !aman);

  let pesan;

  if (!tersedia) {
    pesan = "Status mekanisme belum tersedia.";
  } else if (aman) {
    pesan = "Mekanisme siap; tidak ada gangguan terdeteksi.";
  } else {
    pesan = "Ada gangguan atau perangkat belum aktif; periksa mekanisme.";
  }

  note.innerHTML = `${IKON_INFO} ${pesan}`;
}

// ---------- 6. KELOMPOKKAN RIWAYAT PER JAM ----------

function kelompokkanRiwayat(daftarTPS) {
  const semuaRiwayat = [];

  for (const t of daftarTPS) {
    for (const r of t.riwayat ?? []) {
      if (!waktuValid(r.waktu)) continue;

      semuaRiwayat.push({
        ...r,
        tps_id: t.tps_id
      });
    }
  }

  const kelompok = new Map();

  for (const r of semuaRiwayat) {
    const d = new Date(r.waktu);

    const bagianWaktu = new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONA_WAKTU,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23"
    }).formatToParts(d);

    const ambil = jenis =>
      bagianWaktu.find(p => p.type === jenis)?.value;

    const kunciJam =
      `${ambil("year")}-${ambil("month")}-${ambil("day")}-${ambil("hour")}`;

    const kunci = `${r.tps_id}_${kunciJam}`;

    const sebelumnya = kelompok.get(kunci);

    // Satu catatan terbaru untuk setiap TPS pada setiap jam.
    if (!sebelumnya || timestamp(r) > timestamp(sebelumnya)) {
      kelompok.set(kunci, r);
    }
  }

  return [...kelompok.values()]
    .sort((a, b) => timestamp(b) - timestamp(a));
}

// ---------- 7. RENDER RIWAYAT ----------

function renderRiwayat(daftarTPS) {
  const riwayat = kelompokkanRiwayat(daftarTPS);

  const kosong = riwayat.length === 0;

  $("riwayatKosong").hidden = !kosong;

  $("riwayatBadge").textContent = kosong
    ? "Belum tersedia"
    : `${riwayat.length} catatan`;

  $("riwayatBody").innerHTML = riwayat.map(r => {
    const kat = KATEGORI[r.kategori];
    const pr = PROSES[r.proses];

    const kategoriHTML = kat
      ? `<span class="badge ${kat.kelas}">${kat.nama}</span>`
      : `<span class="mut">Belum tersedia</span>`;

    const prosesHTML = pr
      ? `<span class="badge ${pr.kelas}">${pr.singkat}</span>`
      : `<span class="mut">Belum tersedia</span>`;

    const kelembapan =
      typeof r.kelembapan === "number"
        ? `${r.kelembapan}%`
        : `<span class="mut">—</span>`;

    return `
      <tr>
        <td>
          <strong>${r.tps_id}</strong><br>
          ${formatSlotJam(r.waktu)}
        </td>
        <td>${kategoriHTML}</td>
        <td>${kelembapan}</td>
        <td>${prosesHTML}</td>
      </tr>`;
  }).join("");
}

// ---------- 8. INIT ----------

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

    renderHasil(data);
    renderMekanisme(data);
    renderRiwayat(data);

  } catch (error) {
    console.error("Gagal memuat data pemilahan:", error);

    $("hasilCard").innerHTML = `
      <p class="muted">Gagal mengambil data pemilahan dari backend.</p>`;

    $("mekList").innerHTML = `
      <li><span>Status mekanisme tidak dapat dimuat.</span></li>`;

    $("mekNote").textContent =
      "Periksa koneksi backend dan Firebase.";

    $("riwayatKosong").hidden = false;
    $("riwayatBadge").textContent = "Gagal dimuat";
    $("riwayatBody").innerHTML = "";
  }
}

mulai(init);
