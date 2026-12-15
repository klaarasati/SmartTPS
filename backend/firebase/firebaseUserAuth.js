
export async function verifikasiFirebaseIdToken(env, idToken) {
  if (!env.FIREBASE_WEB_API_KEY) {
    throw new Error("Firebase Web API Key belum dikonfigurasi.");
  }

  if (!idToken) {
    throw new Error("Firebase ID Token tidak ditemukan.");
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_WEB_API_KEY}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        idToken,
      }),
    }
  );

  const hasil = await response.json();

  if (!response.ok || !hasil.users?.length) {
    throw new Error(
      "Firebase ID Token tidak valid atau sudah kedaluwarsa."
    );
  }

  return {
    uid: hasil.users[0].localId,
    email: hasil.users[0].email || null,
  };
}