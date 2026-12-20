#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

const char* WIFI_SSID = "********";
const char* WIFI_PASSWORD = "*******";

const char* API_URL =
  "*******";

const char* SENSOR_API_KEY = "********";

unsigned long waktuKirimTerakhir = 0;
const unsigned long INTERVAL_KIRIM = 15000;

// PIN SENSOR ULTRASONIK

// Kompartemen Basah
const int TRIG_BASAH = 5;
const int ECHO_BASAH = 18;

// Kompartemen Kering
const int TRIG_KERING = 19;
const int ECHO_KERING = 21;

// PIN LED BASAH

const int LED_MERAH_BASAH = 23;
const int LED_KUNING_BASAH = 33;
const int LED_HIJAU_BASAH = 25;

// PIN LED KERING

const int LED_MERAH_KERING = 27;
const int LED_KUNING_KERING = 26;
const int LED_HIJAU_KERING = 32;

// KONFIGURASI JARAK

const float JARAK_KOSONG = 25.57;

const float BATAS_HIJAU = 17.05;
const float BATAS_KUNING = 8.52;

const float JARAK_MINIMUM = 2.0;

const unsigned long TIMEOUT_ECHO = 40000;

// KONEKSI WI-FI

void hubungkanWiFi() {

  if (WiFi.status() == WL_CONNECTED) {
    return;
  }

  Serial.println();
  Serial.println("Menghubungkan ke Wi-Fi...");

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int percobaan = 0;

  while (
    WiFi.status() != WL_CONNECTED &&
    percobaan < 30
  ) {
    delay(500);
    Serial.print(".");
    percobaan++;
  }

  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("Wi-Fi berhasil terhubung.");

    Serial.print("IP ESP32: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("Gagal terhubung ke Wi-Fi.");
  }
}

// FUNGSI MEMBACA JARAK

float bacaJarak(int pinTrig, int pinEcho) {

  digitalWrite(pinTrig, LOW);
  delayMicroseconds(3);

  digitalWrite(pinTrig, HIGH);
  delayMicroseconds(10);

  digitalWrite(pinTrig, LOW);

  unsigned long durasi = pulseIn(
    pinEcho,
    HIGH,
    TIMEOUT_ECHO
  );

  if (durasi == 0) {
    return -1;
  }

  float jarak = durasi * 0.0343 / 2.0;

  if (jarak < JARAK_MINIMUM) {
    return -1;
  }

  return jarak;
}

// FUNGSI MEMBACA JARAK STABIL

float bacaJarakStabil(int pinTrig, int pinEcho) {

  const int JUMLAH_PERCOBAAN = 3;

  float totalJarak = 0;
  int jumlahValid = 0;

  for (int i = 0; i < JUMLAH_PERCOBAAN; i++) {

    float jarak = bacaJarak(pinTrig, pinEcho);

    if (jarak > 0) {
      totalJarak += jarak;
      jumlahValid++;
    }

    delay(60);
  }

  if (jumlahValid == 0) {
    return -1;
  }

  return totalJarak / jumlahValid;
}

// FUNGSI MEMATIKAN LED

void matikanLED(
  int merah,
  int kuning,
  int hijau
) {

  digitalWrite(merah, LOW);
  digitalWrite(kuning, LOW);
  digitalWrite(hijau, LOW);
}

// FUNGSI MENGATUR INDIKATOR LED

void aturIndikator(
  float jarak,
  int merah,
  int kuning,
  int hijau,
  const char* nama
) {

  Serial.println();
  Serial.println(nama);

  if (jarak < 0) {

    Serial.println("Status: DATA TIDAK VALID");
    Serial.println("Periksa sensor dan kabel.");

    matikanLED(merah, kuning, hijau);
    return;
  }

  if (jarak > JARAK_KOSONG) {
    jarak = JARAK_KOSONG;
  }

  Serial.print("Jarak: ");
  Serial.print(jarak, 2);
  Serial.println(" cm");

  matikanLED(merah, kuning, hijau);

  if (jarak > BATAS_HIJAU) {

    digitalWrite(hijau, HIGH);

    Serial.println("Indikator: HIJAU");
    Serial.println("Kondisi: Kapasitas rendah");

  } else if (jarak > BATAS_KUNING) {

    digitalWrite(kuning, HIGH);

    Serial.println("Indikator: KUNING");
    Serial.println("Kondisi: Kapasitas sedang");

  } else {

    digitalWrite(merah, HIGH);

    Serial.println("Indikator: MERAH");
    Serial.println("Kondisi: Kapasitas tinggi");
  }
}

// FUNGSI MENGIRIM DATA KE BACKEND

void kirimDataBackend(
  float jarakBasah,
  float jarakKering
) {

  // Pastikan kedua sensor valid
  if (jarakBasah < 0 || jarakKering < 0) {
    Serial.println(
      "Pengiriman dibatalkan: pembacaan sensor tidak valid."
    );
    return;
  }

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Wi-Fi terputus. Mencoba menghubungkan ulang...");
    hubungkanWiFi();
  }

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Data tidak terkirim: Wi-Fi tidak tersedia.");
    return;
  }

  // Batasi jarak sesuai tinggi maksimum
  jarakBasah = min(jarakBasah, JARAK_KOSONG);
  jarakKering = min(jarakKering, JARAK_KOSONG);

  // Membentuk JSON
  String payload = "{";
  payload += "\"basah\":{\"jarak_sensor_cm\":";
  payload += String(jarakBasah, 2);
  payload += "},";
  payload += "\"kering\":{\"jarak_sensor_cm\":";
  payload += String(jarakKering, 2);
  payload += "}";
  payload += "}";

  Serial.println();
  Serial.println("Mengirim data ke backend...");
  Serial.println(payload);

  WiFiClientSecure client;
  HTTPClient http;

  client.setInsecure();

  if (!http.begin(client, API_URL)) {
    Serial.println("Gagal memulai koneksi HTTP.");
    return;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader(
    "Authorization",
    String("Bearer ") + SENSOR_API_KEY
  );

  http.setTimeout(10000);

  int kodeHTTP = http.POST(payload);

  if (kodeHTTP > 0) {

    Serial.print("HTTP Status: ");
    Serial.println(kodeHTTP);

    Serial.println("Respons backend:");
    Serial.println(http.getString());

    if (kodeHTTP == 200) {
      Serial.println("DATA BERHASIL DISIMPAN KE FIREBASE.");
    } else {
      Serial.println("Backend menolak atau gagal memproses data.");
    }

  } else {

    Serial.print("HTTP POST gagal: ");
    Serial.println(http.errorToString(kodeHTTP));
  }

  http.end();
}

// SETUP

void setup() {

  Serial.begin(115200);

  // Pin sensor basah
  pinMode(TRIG_BASAH, OUTPUT);
  pinMode(ECHO_BASAH, INPUT);

  // Pin sensor kering
  pinMode(TRIG_KERING, OUTPUT);
  pinMode(ECHO_KERING, INPUT);

  // Pin LED basah
  pinMode(LED_MERAH_BASAH, OUTPUT);
  pinMode(LED_KUNING_BASAH, OUTPUT);
  pinMode(LED_HIJAU_BASAH, OUTPUT);

  // Pin LED kering
  pinMode(LED_MERAH_KERING, OUTPUT);
  pinMode(LED_KUNING_KERING, OUTPUT);
  pinMode(LED_HIJAU_KERING, OUTPUT);

  // Kondisi awal semua LED mati
  matikanLED(
    LED_MERAH_BASAH,
    LED_KUNING_BASAH,
    LED_HIJAU_BASAH
  );

  matikanLED(
    LED_MERAH_KERING,
    LED_KUNING_KERING,
    LED_HIJAU_KERING
  );

  Serial.println("================================");
  Serial.println("SMARTTPS - MONITORING TPS-01");
  Serial.println("Kompartemen Basah dan Kering");
  Serial.println("================================");

  hubungkanWiFi();

  delay(1000);
}

// LOOP

void loop() {

  Serial.println();
  Serial.println("========= MONITORING TPS =========");

  // Membaca sensor basah
  float jarakBasah = bacaJarakStabil(
    TRIG_BASAH,
    ECHO_BASAH
  );

  // Jeda antar sensor
  delay(100);

  // Membaca sensor kering
  float jarakKering = bacaJarakStabil(
    TRIG_KERING,
    ECHO_KERING
  );

  // Mengatur indikator LED basah
  aturIndikator(
    jarakBasah,
    LED_MERAH_BASAH,
    LED_KUNING_BASAH,
    LED_HIJAU_BASAH,
    "KOMPARTEMEN BASAH"
  );

  // Mengatur indikator LED kering
  aturIndikator(
    jarakKering,
    LED_MERAH_KERING,
    LED_KUNING_KERING,
    LED_HIJAU_KERING,
    "KOMPARTEMEN KERING"
  );

  Serial.println();
  Serial.println("==================================");

  // Mengirim data setiap 15 detik
  if (millis() - waktuKirimTerakhir >= INTERVAL_KIRIM) {

    waktuKirimTerakhir = millis();

    kirimDataBackend(
      jarakBasah,
      jarakKering
    );
  }

  delay(1000);
}