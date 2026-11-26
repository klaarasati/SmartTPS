
// backend/services/notifikasiService.js

import {
  readFirebaseData,
  writeFirebaseData,
  updateFirebaseData,
} from "../firebase/firebaseDatabase.js";

// =====================================================
// 1. MEMBUAT DAN MENYIMPAN NOTIFIKASI
// =====================================================

export async function buatNotifikasi(env, data) {
  const id = `notif-${Date.now()}-${crypto.randomUUID()}`;

  const notifikasi = {
    id,
    judul: data.judul,
    pesan: data.pesan,
    kategori: data.kategori,
    id_tps: data.id_tps ?? null,
    waktu: Date.now(),
    dibaca: false,
  };

  await writeFirebaseData(env, `notifikasi/${id}`, notifikasi);

  return notifikasi;
}

// =====================================================
// 2. MENGAMBIL DAFTAR NOTIFIKASI
// =====================================================

export async function ambilNotifikasi(env) {
  const data = await readFirebaseData(env, "notifikasi");

  if (!data || typeof data !== "object") {
    return [];
  }

  return Object.values(data)
    .filter(item => item && typeof item === "object")
    .sort((a, b) => (b.waktu || 0) - (a.waktu || 0));
}

// =====================================================
// 3. MENANDAI SATU NOTIFIKASI SUDAH DIBACA
// =====================================================

export async function tandaiNotifikasiDibaca(env, id) {
  if (!id) {
    throw new Error("ID notifikasi wajib diisi.");
  }

  const data = await readFirebaseData(env, `notifikasi/${id}`);

  if (!data) {
    throw new Error("Notifikasi tidak ditemukan.");
  }

  await updateFirebaseData(env, `notifikasi/${id}`, {
    dibaca: true,
  });

  return {
    id,
    dibaca: true,
  };
}

// =====================================================
// 4. MENANDAI SEMUA NOTIFIKASI SUDAH DIBACA
// =====================================================

export async function tandaiSemuaDibaca(env) {
  const data = await readFirebaseData(env, "notifikasi");

  if (!data || typeof data !== "object") {
    return {
      jumlah: 0,
    };
  }

  const belumDibaca = Object.values(data).filter(
    item => item && item.dibaca !== true
  );

  const perubahan = {};

  for (const item of belumDibaca) {
    if (item.id) {
      perubahan[`${item.id}/dibaca`] = true;
    }
  }

  if (Object.keys(perubahan).length > 0) {
    await updateFirebaseData(env, "notifikasi", perubahan);
  }

  return {
    jumlah: belumDibaca.length,
  };
}
