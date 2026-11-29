/*
  RFID test for the I2C RC522 reader (4-wire plug: G, V, SDA, SCL).

  Wiring (use the cable that came with it):
    G   -> GND
    V   -> 3V3   (not 5V: the ESP32's pins can't take 5V)
    SDA -> D21
    SCL -> D22
  Unplug the old 7-pin reader first. It used D21 and D22 too.

  Library: in Arduino IDE, Library Manager, install "RFID_MFRC522v2" (by GithubCommunity).

  Serial Monitor at 115200 baud shows what it finds.
  Blue LED on the ESP32:
    - 3 slow blinks at startup: the code is running
    - Fast blinking: no reader found on the wires
    - Short flash: a tag was read (lift it and tap again for another read)
*/

#include <Wire.h>
#include <MFRC522v2.h>
#include <MFRC522DriverI2C.h>

const int SDA_PIN = 21;
const int SCL_PIN = 22;
const int LED_PIN = 2;

MFRC522DriverI2C *driver = nullptr;
MFRC522 *reader = nullptr;
byte readerAddress = 0;

// Look for anything on the I2C wires and print what answers.
byte findReader() {
  byte found = 0;
  Serial.println("Looking for the reader...");
  Serial.flush();
  for (byte addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      Serial.print("  Found something at 0x");
      Serial.println(addr, HEX);
      if (found == 0 || addr == 0x28) found = addr;   // 0x28 is the usual RC522 address
    }
  }
  Serial.println("  Done looking.");
  if (!found) Serial.println("  Nothing answered. Check the 4 wires and that V is on 3V3.");
  return found;
}

void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println();
  Serial.println("=== Shadow & Tell I2C reader test ===");
  pinMode(LED_PIN, OUTPUT);
  for (int i = 0; i < 3; i++) {   // "I'm running"
    digitalWrite(LED_PIN, HIGH);
    delay(200);
    digitalWrite(LED_PIN, LOW);
    delay(200);
  }
  Serial.println("Starting I2C on SDA=21, SCL=22");
  Wire.begin(SDA_PIN, SCL_PIN, 100000);
  Wire.setTimeOut(50);   // don't hang if a wire is loose

  readerAddress = findReader();
  if (readerAddress) {
    driver = new MFRC522DriverI2C(readerAddress, Wire);
    reader = new MFRC522(*driver);
    reader->PCD_Init();
    Serial.print("Reader ready at 0x");
    Serial.println(readerAddress, HEX);
    Serial.println("Tap a tag on the reader.");
  }
}

void loop() {
  // Status line every 5 seconds, so it's clear the code is still running.
  static unsigned long lastStatus = 0;
  if (millis() - lastStatus > 5000) {
    lastStatus = millis();
    Serial.println(reader ? "(running: reader ready, waiting for a tag)" : "(running: no reader found yet)");
  }

  // No reader: blink fast and keep looking every 3 seconds.
  if (!reader) {
    digitalWrite(LED_PIN, (millis() / 100) % 2);
    static unsigned long lastTry = 0;
    if (millis() - lastTry > 3000) {
      lastTry = millis();
      readerAddress = findReader();
      if (readerAddress) {
        driver = new MFRC522DriverI2C(readerAddress, Wire);
        reader = new MFRC522(*driver);
        reader->PCD_Init();
        digitalWrite(LED_PIN, LOW);
        Serial.println("Reader ready. Tap a tag on the reader.");
      }
    }
    return;
  }

  if (!reader->PICC_IsNewCardPresent()) return;
  if (!reader->PICC_ReadCardSerial()) return;

  digitalWrite(LED_PIN, HIGH);
  Serial.print("Tag: ");
  for (byte i = 0; i < reader->uid.size; i++) {
    if (reader->uid.uidByte[i] < 0x10) Serial.print("0");
    Serial.print(reader->uid.uidByte[i], HEX);
  }
  Serial.println();

  reader->PICC_HaltA();
  reader->PCD_StopCrypto1();
  delay(300);
  digitalWrite(LED_PIN, LOW);
}
