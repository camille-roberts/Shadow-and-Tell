/*
  Stage test: RFID reader + green and red buttons, shown on the ESP32's blue LED.

    Tag tapped on the reader -> 1 blink
    Red button               -> 2 quick blinks
    Green button             -> 3 quick blinks

  Serial Monitor (115200) also prints each one.

  Wiring:
    Reader G -> GND, V -> 3V3, SDA -> D21, SCL -> D22
    GPIO 33 -> green button -> GND
    GPIO 32 -> red button   -> GND
    GPIO 25 -> 220 ohm -> green LED -> GND   (lights while green is held)
    GPIO 26 -> 220 ohm -> red LED   -> GND   (lights while red is held)

  Library: "RFID_MFRC522v2" by GithubCommunity
*/

#include <Wire.h>
#include <MFRC522v2.h>
#include <MFRC522DriverI2C.h>

const int SDA_PIN = 21;
const int SCL_PIN = 22;
const int LED_PIN = 2;
const int GREEN_PIN = 33;
const int RED_PIN = 32;
const int GREEN_LED = 25;
const int RED_LED = 26;
const unsigned long DEBOUNCE_MS = 30;

MFRC522DriverI2C driver{0x28, Wire};
MFRC522 reader{driver};

bool greenLast = HIGH, redLast = HIGH;
unsigned long greenChanged = 0, redChanged = 0;
bool greenStable = HIGH, redStable = HIGH;

void blink(int times, int onMs, int offMs) {
  for (int i = 0; i < times; i++) {
    digitalWrite(LED_PIN, HIGH);
    delay(onMs);
    digitalWrite(LED_PIN, LOW);
    delay(offMs);
  }
}

// Returns true once per press (pressed = LOW, since the buttons go to GND).
bool pressed(int pin, bool &last, bool &stable, unsigned long &changed) {
  bool reading = digitalRead(pin);
  if (reading != last) {
    last = reading;
    changed = millis();
  }
  if (millis() - changed > DEBOUNCE_MS && reading != stable) {
    stable = reading;
    return stable == LOW;
  }
  return false;
}

void setup() {
  Serial.begin(115200);
  delay(300);
  pinMode(LED_PIN, OUTPUT);
  pinMode(GREEN_PIN, INPUT_PULLUP);
  pinMode(RED_PIN, INPUT_PULLUP);
  pinMode(GREEN_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);

  Wire.begin(SDA_PIN, SCL_PIN, 100000);
  Wire.setTimeOut(50);
  reader.PCD_Init();
  reader.PCD_SetAntennaGain(MFRC522Constants::RxGain_max);

  Wire.beginTransmission(0x28);
  bool ok = Wire.endTransmission() == 0;
  Serial.println(ok ? "Reader found. Tap a tag, or press a button." : "Reader NOT found: check G, V, SDA, SCL.");
  // One long blink = ready.
  blink(1, 800, 300);
}

void loop() {
  // Button lights follow the buttons.
  digitalWrite(GREEN_LED, digitalRead(GREEN_PIN) == LOW);
  digitalWrite(RED_LED, digitalRead(RED_PIN) == LOW);

  if (pressed(GREEN_PIN, greenLast, greenStable, greenChanged)) {
    Serial.println("Green");
    blink(3, 120, 120);
  }
  if (pressed(RED_PIN, redLast, redStable, redChanged)) {
    Serial.println("Red");
    blink(2, 120, 120);
  }

  if (reader.PICC_IsNewCardPresent() && reader.PICC_ReadCardSerial()) {
    Serial.print("Tag: ");
    for (byte i = 0; i < reader.uid.size; i++) {
      if (reader.uid.uidByte[i] < 0x10) Serial.print("0");
      Serial.print(reader.uid.uidByte[i], HEX);
    }
    Serial.println();
    reader.PICC_HaltA();
    reader.PCD_StopCrypto1();
    blink(1, 400, 200);
  }
}
