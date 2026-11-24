const toast = document.getElementById("pfToast");

// ===== 1. Tanggal hari ini di header =====
document.getElementById("todayDate").textContent = new Date().toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

// ===== 2. Pesan singkat (toast) =====
let toastTimer;
function showToast(pesan, isError = false) {
  toast.textContent = pesan;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

// ===== 3. Tombol mata (lihat / sembunyikan kata sandi) =====
document.querySelectorAll(".pf-eye").forEach((tombol) => {
  tombol.addEventListener("click", () => {
    const input = document.getElementById(tombol.dataset.target);
    input.type = input.type === "password" ? "text" : "password";
  });
});

// ===== 4. Fungsi bantu =====
function setError(inputId, errId, pesan) {
  document.getElementById(errId).textContent = pesan;
  document.getElementById(inputId).classList.toggle("pf-invalid", pesan !== "");
}

function ambilInisial(nama) {
  const kata = nama.trim().split(/\s+/).filter(Boolean);
  if (kata.length === 0) return "PT";
  if (kata.length === 1) return kata[0].slice(0, 2).toUpperCase();
  return (kata[0][0] + kata[1][0]).toUpperCase();
}

// ===== 5. Form Informasi Akun =====
document.getElementById("formAkun").addEventListener("submit", (e) => {
  e.preventDefault();

  const nama = document.getElementById("inputNama").value.trim();
  const telepon = document.getElementById("inputTelepon").value.trim();
  let valid = true;

  setError("inputNama", "errNama", "");
  setError("inputTelepon", "errTelepon", "");

  if (nama === "") {
    setError("inputNama", "errNama", "Nama tampilan tidak boleh kosong.");
    valid = false;
  }
  if (telepon !== "" && !/^[0-9+\-\s]{8,16}$/.test(telepon)) {
    setError("inputTelepon", "errTelepon", "Nomor telepon tidak valid.");
    valid = false;
  }
  if (!valid) return;

  // Perbarui tampilan nama dan inisial di halaman ini saja
  const inisial = ambilInisial(nama);
  document.getElementById("profileName").textContent = nama;
  document.getElementById("userName").textContent = nama;
  ["bigAvatar", "sideAvatar", "headerAvatar"].forEach((id) => {
    document.getElementById(id).textContent = inisial;
  });

  // TODO (menunggu backend): kirim { nama, telepon } ke API.
  showToast("Perubahan siap disimpan (menunggu integrasi backend).");
});

// ===== 6. Form Ubah Kata Sandi =====
document.getElementById("formSandi").addEventListener("submit", (e) => {
  e.preventDefault();

  const lama = document.getElementById("sandiLama").value;
  const baru = document.getElementById("sandiBaru").value;
  const ulang = document.getElementById("sandiUlang").value;
  let valid = true;

  setError("sandiLama", "errSandiLama", "");
  setError("sandiBaru", "errSandiBaru", "");
  setError("sandiUlang", "errSandiUlang", "");

  if (lama === "") {
    setError("sandiLama", "errSandiLama", "Masukkan kata sandi saat ini.");
    valid = false;
  }
  if (baru.length < 6) {
    setError("sandiBaru", "errSandiBaru", "Kata sandi baru minimal 6 karakter.");
    valid = false;
  } else if (baru === lama) {
    setError("sandiBaru", "errSandiBaru", "Kata sandi baru harus berbeda dari yang lama.");
    valid = false;
  }
  if (ulang !== baru) {
    setError("sandiUlang", "errSandiUlang", "Kata sandi tidak sama.");
    valid = false;
  }

  if (!valid) {
    showToast("Periksa kembali isian kata sandi.", true);
    return;
  }

  // TODO (menunggu backend): kirim kata sandi lama dan baru ke API.
  e.target.reset();
  showToast("Isian valid (menunggu integrasi backend).");
});