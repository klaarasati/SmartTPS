
#include <ESP32Servo.h>

// PIN ESP32

const int PIN_TRIG = 5;
const int PIN_ECHO = 18;
const int PIN_SOIL = 34;
const int PIN_SERVO = 13;

// KONFIGURASI PEMILAHAN

const float JARAK_DETEKSI = 10.0;
const int BATAS_BASAH = 2420;

const int SUDUT_TENGAH = 100;
const int SUDUT_KIRI = 30;
const int SUDUT_KANAN = 170;

const unsigned long WAKTU_TUNGGU_SAMPAH = 1500;
const unsigned long WAKTU_BUANG = 2000;

// VARIABEL GLOBAL

Servo servoPemilah;
bool sedangMemproses = false;

// MEMBACA JARAK ULTRASONIK

float bacaJarak() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);

  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  unsigned long durasi = pulseIn(PIN_ECHO, HIGH, 30000);

  if (durasi == 0) {
    return -1;
  }

  return durasi * 0.0343 / 2.0;
}

// MENDETEKSI SAMPAH

bool deteksiSampah() {
  int jumlahTerdeteksi = 0;

  for (int i = 0; i < 3; i++) {
    float jarak = bacaJarak();

    if (jarak > 0 && jarak <= JARAK_DETEKSI) {
      jumlahTerdeteksi++;
    }

    delay(100);
  }

  return jumlahTerdeteksi >= 2;
}

// MEMBACA SOIL MOISTURE

int bacaKelembapanADC() {
  long total = 0;

  for (int i = 0; i < 20; i++) {
    total += analogRead(PIN_SOIL);
    delay(50);
  }

  return total / 20;
}

// KONVERSI ADC KE PERSENTASE

float hitungKelembapanPersen(int nilaiADC) {
  float persen = ((4095.0 - nilaiADC) / 4095.0) * 100.0;

  return constrain(persen, 0.0, 100.0);
}

// MENUNGGU SAMPAH KELUAR

void tungguSampahKeluar() {
  int jumlahKosong = 0;

  while (jumlahKosong < 3) {
    float jarak = bacaJarak();

    if (jarak < 0 || jarak > JARAK_DETEKSI) {
      jumlahKosong++;
    } else {
      jumlahKosong = 0;
    }

    delay(200);
  }
}

// SETUP

void setup() {
  Serial.begin(115200);

  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  pinMode(PIN_SOIL, INPUT);

  analogReadResolution(12);

  servoPemilah.setPeriodHertz(50);
  servoPemilah.attach(PIN_SERVO, 500, 2400);
  servoPemilah.write(SUDUT_TENGAH);

  Serial.println("\nSmartTPS - ESP32 Pemilahan");
  Serial.println("Sistem pemilahan siap");
  Serial.println("Aturan: ADC < 2000 = BASAH");
  Serial.println("Aturan: ADC >= 2000 = KERING");
}

// LOOP UTAMA

void loop() {
  if (sedangMemproses) {
    return;
  }

  if (deteksiSampah()) {
    sedangMemproses = true;

    Serial.println("\nSampah terdeteksi");

    delay(WAKTU_TUNGGU_SAMPAH);

    // Membaca kelembapan sampah
    int nilaiADC = bacaKelembapanADC();
    float kelembapan = hitungKelembapanPersen(nilaiADC);

    Serial.print("Nilai ADC: ");
    Serial.println(nilaiADC);

    Serial.print("Kelembapan: ");
    Serial.print(kelembapan);
    Serial.println("%");

    // KLASIFIKASI BASAH DAN KERING

    if (nilaiADC < BATAS_BASAH) {
      Serial.println("Kategori: BASAH");

      servoPemilah.write(SUDUT_KANAN);

    } else {
      Serial.println("Kategori: KERING");

      servoPemilah.write(SUDUT_KIRI);
    }

    // Menunggu proses pembuangan sampah
    delay(WAKTU_BUANG);

    // Mengembalikan servo ke posisi tengah
    servoPemilah.write(SUDUT_TENGAH);

    Serial.println("\nPemilahan selesai");
    Serial.println("Menunggu sampah berikutnya...");

    // Menunggu sampah dikeluarkan
    tungguSampahKeluar();

    sedangMemproses = false;
  }

  delay(200);
}
