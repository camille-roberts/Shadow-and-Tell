/*
  RFID test with LED feedback (no serial needed).

  Blue LED on the ESP32:
  - 3 slow blinks at startup: the new code is running.
  - Short flash each time a tag is read. Lift the tag and tap again for another read.
  - Fast blinking: the reader is not answering (a pin has lost contact).
    The code keeps retrying, so it recovers by itself once contact is back.

  Serial (115200 baud) prints tag IDs and whenever the reader drops out or comes back.

  Wiring: SDA->21  SCK->18  MOSI->23  MISO->19  RST->22  GND->GND  3.3V->3V3  (IRQ not connected)
  Library: "MFRC522" by GithubCommunity
*/

#include <SPI.h>
#include <MFRC522.h>

const uint8_t SS_PIN = 21;
const uint8_t RST_PIN = 22;
const uint8_t LED_PIN = 2;   // blue LED on most ESP32 DevKit boards

MFRC522 reader(SS_PIN, RST_PIN);
bool readerOk = false;
unsigned long lastCheck = 0;

// A working RC522 answers 0x91 or 0x92 (some clones 0x88 or 0x12).
// 0x00 or 0xFF means nothing is answering.
bool readerAnswers() {
  byte v = reader.PCD_ReadRegister(MFRC522::VersionReg);
  return v != 0x00 && v != 0xFF;
}

void startReader() {
  reader.PCD_Init();
  reader.PCD_SetAntennaGain(MFRC522::RxGain_max);   // stronger read range
}

void setup() {
  pinMode(LED_PIN, OUTPUT);
  for (int i = 0; i < 3; i++) {   // "I'm running" signal
    digitalWrite(LED_PIN, HIGH);
    delay(200);
    digitalWrite(LED_PIN, LOW);
    delay(200);
  }
  Serial.begin(115200);
  SPI.begin();
  startReader();
  readerOk = readerAnswers();
  Serial.println(readerOk ? "Reader OK" : "Reader not answering");
}

void loop() {
  // Once a second, check the reader is still there. If it froze, set it up again.
  if (millis() - lastCheck > 1000) {
    lastCheck = millis();
    bool ok = readerAnswers();
    if (!ok) startReader();   // try to bring it back
    if (ok != readerOk) Serial.println(ok ? "Reader back" : "Reader lost: check 3.3V, GND and SDA");
    readerOk = ok;
  }

  if (!readerOk) {   // fast blink while the reader is missing
    digitalWrite(LED_PIN, (millis() / 100) % 2);
    return;
  }
  digitalWrite(LED_PIN, LOW);

  if (!reader.PICC_IsNewCardPresent()) return;
  if (!reader.PICC_ReadCardSerial()) return;

  digitalWrite(LED_PIN, HIGH);
  Serial.print("Tag: ");
  for (byte i = 0; i < reader.uid.size; i++) {
    if (reader.uid.uidByte[i] < 0x10) Serial.print("0");
    Serial.print(reader.uid.uidByte[i], HEX);
  }
  Serial.println();

  reader.PICC_HaltA();
  reader.PCD_StopCrypto1();
  delay(300);
  digitalWrite(LED_PIN, LOW);
}
