let cachedToken = null;
let tokenExpiresAt = 0;

function base64UrlEncode(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}


function base64UrlEncodeBytes(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodePrivateKey(base64Key) {
  const pem = new TextDecoder().decode(
    Uint8Array.from(atob(base64Key), (c) => c.charCodeAt(0))
  );

  const cleanPem = pem
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s/g, "");

  const binary = atob(cleanPem);

  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export async function getFirebaseAccessToken(env) {
  if (cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  const required = [
    "FIREBASE_CLIENT_EMAIL",
    "FIREBASE_PRIVATE_KEY_BASE64",
  ];

  for (const key of required) {
    if (!env[key]) {
      throw new Error(`Konfigurasi ${key} belum tersedia.`);
    }
  }

  const now = Math.floor(Date.now() / 1000);

  const header = base64UrlEncode(
    JSON.stringify({ alg: "RS256", typ: "JWT" })
  );

  
const payload = base64UrlEncode(
  JSON.stringify({
    iss: env.FIREBASE_CLIENT_EMAIL,
    scope: [
      "https://www.googleapis.com/auth/userinfo.email",
      "https://www.googleapis.com/auth/firebase.database",
    ].join(" "),
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })
);

  const unsignedToken = `${header}.${payload}`;

  const privateKeyBytes = decodePrivateKey(
    env.FIREBASE_PRIVATE_KEY_BASE64
  );

  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    privateKeyBytes,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsignedToken)
  );

  const signatureBase64 = base64UrlEncodeBytes(
  new Uint8Array(signature)
);

  const assertion = `${unsignedToken}.${signatureBase64}`;

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type:
          "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    }
  );

  if (!response.ok) {
  const errorText = await response.text();

  console.error(
    "Firebase OAuth Error:",
    response.status,
    errorText
  );

  throw new Error(
    `Gagal mendapatkan token autentikasi Firebase. HTTP ${response.status}`
  );
}

  const result = await response.json();

  cachedToken = result.access_token;
  tokenExpiresAt = Date.now() + (result.expires_in - 60) * 1000;

  return cachedToken;
}
