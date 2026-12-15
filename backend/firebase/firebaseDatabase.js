import { getFirebaseAccessToken } from "./firebaseAuth.js";


export async function readFirebaseData(env, path, options = {}) {
  if (!env.FIREBASE_DATABASE_URL) {
    throw new Error("URL Firebase belum dikonfigurasi.");
  }

  const token = await getFirebaseAccessToken(env);

  const cleanPath = path.replace(/^\/+|\/+$/g, "");
  const params = new URLSearchParams();

  if (options.orderBy) {
    params.set("orderBy", JSON.stringify(options.orderBy));
  }

  if (options.limitToLast) {
    params.set("limitToLast", String(options.limitToLast));
  }

  if (options.startAt !== undefined) {
    params.set("startAt", JSON.stringify(options.startAt));
  }

  if (options.endAt !== undefined) {
    params.set("endAt", JSON.stringify(options.endAt));
  }

  const query = params.toString();
  const url = `${env.FIREBASE_DATABASE_URL}/${cleanPath}.json${query ? `?${query}` : ""}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(
      `Firebase gagal membaca data. HTTP ${response.status}`
    );
  }

  const isiRespons = await response.text();
  const ukuranByte = new TextEncoder().encode(isiRespons).byteLength;

  console.log(
    `[FIREBASE READ] path=${cleanPath} bytes=${ukuranByte}`
  );

  return isiRespons ? JSON.parse(isiRespons) : null;
}

export async function writeFirebaseData(env, path, data) {
  if (!env.FIREBASE_DATABASE_URL) {
    throw new Error("URL Firebase belum dikonfigurasi.");
  }

  const token = await getFirebaseAccessToken(env);

  const cleanPath = path.replace(/^\/+|\/+$/g, "");
  const url = `${env.FIREBASE_DATABASE_URL}/${cleanPath}.json`;

  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(
      `Firebase gagal menyimpan data. HTTP ${response.status}`
    );
  }

  return await response.json();
}


export async function updateFirebaseData(env, path, data) {
  if (!env.FIREBASE_DATABASE_URL) {
    throw new Error("URL Firebase belum dikonfigurasi.");
  }

  const token = await getFirebaseAccessToken(env);

  const cleanPath = path.replace(/^\/+|\/+$/g, "");
  const url = `${env.FIREBASE_DATABASE_URL}/${cleanPath}.json`;

  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(
      `Firebase gagal memperbarui data. HTTP ${response.status}`
    );
  }

  return await response.json();
}
