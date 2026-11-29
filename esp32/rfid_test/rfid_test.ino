/*
  RFID reader test for one RC522 on the ESP32.
  Open the Serial Monitor at 115200 baud, then tap the card or fob.

  Wiring:  SDA->5  SCK->18  MOSI->23  MISO->19  RST->22  GND->GND  3.3V->3V3
  Library: "MFRC522" by GithubCommunity
*/

#include <SPI.h>
#include <MFRC522.h>

const uint8_t SS_PIN = 5;
const uint8_t RST_PIN = 22;

MFRC522 reader(SS_PIN, RST_PIN);

void setup() {
  Serial.begin(115200);
  delay(500);
  SPI.begin();          // SCK 18, MISO 19, MOSI 23
  reader.PCD_Init();
  delay(10);

  byte version = reader.PCD_ReadRegister(MFRC522::VersionReg);
  Serial.println();
  Serial.print("Reader version: 0x");
  Serial.println(version, HEX);

  if (version == 0x00 || version == 0xFF) {
    Serial.println("NOT FOUND. Check 3.3V, GND, SDA, SCK, MOSI, MISO wiring, then press reset.");
  } else {
    Serial.println("Reader found. Tap the card or fob...");
  }
}

void loop() {
  if (!reader.PICC_IsNewCardPresent()) return;
  if (!reader.PICC_ReadCardSerial()) return;

  Serial.print("Tag detected! ID: ");
  for (byte i = 0; i < reader.uid.size; i++) {
    if (reader.uid.uidByte[i] < 0x10) Serial.print("0");
    Serial.print(reader.uid.uidByte[i], HEX);
    Serial.print(" ");
  }
  Serial.println();

  reader.PICC_HaltA();  // one message per tap
  delay(500);
}
