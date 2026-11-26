const fs = require("fs");
const path = require("path");
const readline = require("readline");

const backendDir = path.resolve(__dirname, "..");
const credentialPath = path.join(
  backendDir,
  "secrets",
  "service-account.json"
);
const outputPath = path.join(backendDir, ".dev.vars");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

async function main() {
  if (!fs.existsSync(credentialPath)) {
    throw new Error(
      "File secrets/service-account.json tidak ditemukan."
    );
  }

  const serviceAccount = JSON.parse(
    fs.readFileSync(credentialPath, "utf8")
  );

  if (
    !serviceAccount.project_id ||
    !serviceAccount.client_email ||
    !serviceAccount.private_key
  ) {
    throw new Error("Isi Service Account JSON tidak lengkap.");
  }

  const databaseUrl = await new Promise((resolve) => {
    rl.question("Masukkan URL Firebase Realtime Database: ", resolve);
  });

  const cleanUrl = databaseUrl.trim().replace(/\/+$/, "");

  if (!/^https:\/\/.+/.test(cleanUrl)) {
    throw new Error("URL Firebase tidak valid.");
  }

  const privateKeyBase64 = Buffer.from(
    serviceAccount.private_key,
    "utf8"
  ).toString("base64");

  const content = [
    `FIREBASE_PROJECT_ID="${serviceAccount.project_id}"`,
    `FIREBASE_CLIENT_EMAIL="${serviceAccount.client_email}"`,
    `FIREBASE_PRIVATE_KEY_BASE64="${privateKeyBase64}"`,
    `FIREBASE_DATABASE_URL="${cleanUrl}"`,
  ].join("\n");

  fs.writeFileSync(outputPath, content, {
    encoding: "utf8",
    mode: 0o600,
  });

  console.log("\nBerhasil membuat backend/.dev.vars");
  console.log("Project ID dan email Service Account sudah disiapkan.");
  console.log("Private key disimpan dalam format Base64.");
  console.log("Isi kredensial tidak ditampilkan.");
}

main()
  .catch((error) => {
    console.error("\nGagal:", error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    rl.close();
  });
