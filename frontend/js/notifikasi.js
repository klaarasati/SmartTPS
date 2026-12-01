
// ===== notifikasi.js — Halaman Notifikasi SmartTPS =====

import { IKON, formatWaktuPendek } from "./tps-data.js";
import { requireLogin, tampilkanUser, logout } from "./session.js";
import { apiGet, apiPatch } from "./api.js";

// ---------- KONFIGURASI ----------

const IKON_TIPE = {
  penuh: IKON.alert,
  hampir: IKON.alert,
  kapasitas: IKON.alert,
  pengingat: IKON.kanan,
  sensor: IKON.chip,
  koneksi: IKON.refresh,
  sukses: IKON.cek,
};

const $ = (id) => document.getElementById(id);

// ---------- STATE ----------

let semua = [];
let tabAktif = "semua";
let filterTps = "semua";

// ---------- AMBIL DATA BACKEND ----------

async function getNotifikasi() {
  const respons = await apiGet("/api/notifikasi");

  if (!respons.success || !Array.isArray(respons.data)) {
    throw new Error("Data notifikasi tidak dapat dibaca.");
  }

  return respons.data.map((n) => {
    const kategori = String(n.kategori || "").toLowerCase();
    const statusPenuh = String(n.judul || "").toLowerCase();

    let tipe = "kapasitas";

    if (statusPenuh.includes("hampir")) {
      tipe = "hampir";
    } else if (statusPenuh.includes("penuh")) {
      tipe = "penuh";
    } else if (kategori === "sensor") {
      tipe = "sensor";
    } else if (kategori === "koneksi") {
      tipe = "koneksi";
    } else if (kategori === "sukses") {
      tipe = "sukses";
    }

    return {
      id: n.id,
      tipe,
      judul: n.judul || "Notifikasi SmartTPS",
      isi: n.pesan || "-",
      tps: n.id_tps || "-",
      sumber: "SmartTPS",
      waktu: n.waktu,
      link: "monitoring.html",
      dibaca: n.dibaca === true,
    };
  });
}

// ---------- RENDER ----------

function render() {
  const belum = semua.filter((n) => !n.dibaca).length;

  $("cntSemua").textContent = semua.length;
  $("cntBelum").textContent = belum;
  $("notifDot").hidden = belum === 0;
  $("btnTandaiSemua").disabled = belum === 0;

  const tampil = semua.filter(
    (n) =>
      (tabAktif === "semua" || !n.dibaca) &&
      (filterTps === "semua" || n.tps === filterTps)
  );

  if (tampil.length === 0) {
    $("notifList").innerHTML =
      `<li class="card state-msg">Tidak ada notifikasi.</li>`;
    return;
  }

  $("notifList").innerHTML = tampil
    .map(
      (n) => `
      <li class="notif-item ${n.dibaca ? "dibaca" : ""}">
        <span class="notif-icon ${n.tipe}">
          ${IKON_TIPE[n.tipe] || IKON.alert}
        </span>

        <div class="notif-body">
          <div class="notif-title">${n.judul}</div>
          <div class="notif-desc">${n.isi}</div>
          <div class="notif-meta">
            ${n.tps} · ${n.sumber} · ${formatWaktuPendek(n.waktu)}
          </div>
        </div>

        <div class="notif-actions">
          <span class="badge badge-status ${n.dibaca ? "baca" : "baru"}">
            ${n.dibaca ? "Dibaca" : "Belum Dibaca"}
          </span>

          <a href="${n.link}" class="btn-light" data-id="${n.id}">
            Lihat Detail
          </a>
        </div>
      </li>
    `
    )
    .join("");
}

// ---------- TOAST ----------

let timerToast;

function toast(teks) {
  const el = $("toast");
  el.textContent = teks;
  el.hidden = false;

  clearTimeout(timerToast);

  timerToast = setTimeout(() => {
    el.hidden = true;
  }, 2500);
}

// ---------- TANDAI SATU NOTIFIKASI ----------

async function tandaiDibaca(id) {
  const notifikasi = semua.find((n) => n.id === id);

  if (!notifikasi || notifikasi.dibaca) return;

  await apiPatch(
    `/api/notifikasi/${encodeURIComponent(id)}/dibaca`,
    {}
  );

  semua = semua.map((n) =>
    n.id === id ? { ...n, dibaca: true } : n
  );

  render();
}

// ---------- TANDAI SEMUA NOTIFIKASI ----------

async function tandaiSemuaDibaca() {
  const tombol = $("btnTandaiSemua");

  try {
    tombol.disabled = true;

    await apiPatch("/api/notifikasi/dibaca-semua", {});

    semua = semua.map((n) => ({
      ...n,
      dibaca: true,
    }));

    render();
    toast("Semua notifikasi ditandai sudah dibaca.");
  } catch (error) {
    console.error("Gagal menandai semua:", error);
    toast("Gagal memperbarui notifikasi.");
    tombol.disabled = false;
  }
}

// ---------- EVENT ----------

function pasangEvent() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      tabAktif = btn.dataset.tab;

      document.querySelectorAll(".tab").forEach((b) => {
        const aktif = b === btn;

        b.classList.toggle("active", aktif);
        b.setAttribute("aria-selected", String(aktif));
      });

      render();
    });
  });

  $("filterTps").addEventListener("change", (e) => {
    filterTps = e.target.value;
    render();
  });

  $("btnTandaiSemua").addEventListener("click", tandaiSemuaDibaca);

  $("notifList").addEventListener("click", async (e) => {
    const link = e.target.closest("a[data-id]");

    if (!link) return;

    e.preventDefault();

    try {
      await tandaiDibaca(link.dataset.id);
      window.location.href = link.href;
    } catch (error) {
      console.error("Gagal menandai notifikasi:", error);
      toast("Gagal memperbarui status notifikasi.");
    }
  });
}

// ---------- INIT ----------

async function init() {
  $("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  $("notifList").innerHTML =
    `<li class="state-msg">Memuat notifikasi...</li>`;

  try {
    semua = await getNotifikasi();
    render();
  } catch (error) {
    console.error("Gagal memuat notifikasi:", error);

    $("notifList").innerHTML = `
      <li class="card state-msg">
        <p>Notifikasi gagal dimuat. Periksa koneksi, lalu coba lagi.</p>
        <button class="btn-dark" id="btnCoba">Coba lagi</button>
      </li>
    `;

    $("btnCoba").addEventListener("click", init);
  }
}

// ---------- MULAI ----------

if (requireLogin()) {
  tampilkanUser();
  $("btnLogout").addEventListener("click", logout);
  pasangEvent();
  init();
}
