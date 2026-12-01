#include <Arduino.h>

void setup() {
    Serial.begin(115200);
    Serial.println("SmartTPS ESP32 Started!");
}

void loop() {
    Serial.println("SmartTPS is running...");
    delay(2000);
}