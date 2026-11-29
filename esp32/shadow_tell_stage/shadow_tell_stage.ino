/*
  Shadow & Tell: stage firmware for the ESP32 (I2C RFID reader version)

  Reads the I2C RC522 RFID reader and the green/red buttons, and sends each event
  to the laptop over USB as one line of JSON:

    {"type":"hello","readers":[{"slot":0,"ok":true,"version":"0x92"}]}
    {"type":"tag","slot":0,"event":"placed","uid":"04A1B2C3D4E580"}
    {"type":"tag","slot":0,"event":"removed","uid":"04A1B2C3D4E580"}
    {"type":"button","color":"green"}

  The app can send "status" to get the hello message and the tag currently
  on the reader again.

  Wiring (use the cable that came with the reader):
    Reader G   -> GND
    Reader V   -> 3V3   (not 5V)
    Reader SDA -> D21
    Reader SCL -> D22
    Buttons go to GND (so only the reader needs 3.3V):
      GPIO 33 -> green button -> GND
      GPIO 32 -> red button   -> GND
    The pins use the ESP32's built-in pull-up: they read HIGH, and a press reads LOW.
    Button lights, driven by the ESP32 (on while the button is held):
      GPIO 25 -> 220 ohm -> green LED (long leg) -> LED short leg -> GND
      GPIO 26 -> 220 ohm -> red LED (long leg)   -> LED short leg -> GND

  Needs the "RFID_MFRC522v2" library by GithubCommunity
  (Arduino IDE: Library Manager, search MFRC522v2).
*/

#include <Wire.h>
#include <MFRC522v2.h>
#include <MFRC522DriverI2C.h>

// ---------- settings you might change ----------

const int SDA_PIN = 21;
const int SCL_PIN = 22;
const byte READER_ADDRESS = 0x28;   // the address the test sketch found

const uint8_t GREEN_PIN = 33;
const uint8_t RED_PIN = 32;
const uint8_t GREEN_LED_PIN = 25;
const uint8_t RED_LED_PIN = 26;

// Buttons are wired to GND, so pressed = LOW.
const bool PRESSED = LOW;

// How often the reader is checked, in milliseconds.
const unsigned long POLL_MS = 80;

// A tag has to be missing for this many checks in a row before it counts as
// removed. Raise it if puppets "flicker" off and on.
const uint8_t MISSES_BEFORE_REMOVED = 4;

const unsigned long DEBOUNCE_MS = 30;

// ---------- end of settings ----------

MFRC522DriverI2C driver{READER_ADDRESS, Wire};
MFRC522 reader{driver};

bool readerOk = false;
byte readerVersion = 0;
String currentUid = "";
uint8_t misses = 0;

struct Button {
  uint8_t pin;
  uint8_t ledPin;
  const char* color;
  bool lastReading;
  bool stableState;
  unsigned long lastChange;
};

Button buttons[] = {
  {GREEN_PIN, GREEN_LED_PIN, "green", !PRESSED, !PRESSED, 0},
  {RED_PIN, RED_LED_PIN, "red", !PRESSED, !PRESSED, 0},
};
const uint8_t NUM_BUTTONS = sizeof(buttons) / sizeof(buttons[0]);

unsigned long lastPoll = 0;
unsigned long lastReaderCheck = 0;
String incoming;

// ---------- output ----------

void sendHello() {
  Serial.print("{\"type\":\"hello\",\"readers\":[{\"slot\":0,\"ok\":");
  Serial.print(readerOk ? "true" : "false");
  Serial.print(",\"version\":\"0x");
  Serial.print(readerVersion, HEX);
  Serial.println("\"}]}");
}

void sendTag(const char* event, const String& uid) {
  Serial.print("{\"type\":\"tag\",\"slot\":0,\"event\":\"");
  Serial.print(event);
  Serial.print("\",\"uid\":\"");
  Serial.print(uid);
  Serial.println("\"}");
}

void sendButton(const char* color) {
  Serial.print("{\"type\":\"button\",\"color\":\"");
  Serial.print(color);
  Serial.println("\"}");
}

void sendStatus() {
  sendHello();
  if (currentUid.length()) sendTag("placed", currentUid);
}

// ---------- RFID ----------

// Is the reader answering on the I2C wires?
bool readerAnswers() {
  Wire.beginTransmission(READER_ADDRESS);
  return Wire.endTransmission() == 0;
}

void startReader() {
  reader.PCD_Init();
  reader.PCD_SetAntennaGain(MFRC522Constants::RxGain_max);   // stronger read range for small stickers
  readerVersion = driver.PCD_ReadRegister(MFRC522Constants::VersionReg);
}

// Returns the UID of the tag on the reader, or "" if there is none.
// WakeupA also wakes a tag that was put to sleep on the last check, so a tag
// left sitting on the reader keeps being seen.
String readUid() {
  byte atqa[2];
  byte size = sizeof(atqa);
  MFRC522Constants::StatusCode status = reader.PICC_WakeupA(atqa, &size);
  if (status != MFRC522Constants::STATUS_OK && status != MFRC522Constants::STATUS_COLLISION) return "";
  if (!reader.PICC_ReadCardSerial()) return "";

  String uid;
  for (byte i = 0; i < reader.uid.size; i++) {
    if (reader.uid.uidByte[i] < 0x10) uid += "0";
    uid += String(reader.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();
  reader.PICC_HaltA();
  return uid;
}

void pollReader() {
  if (!readerOk) return;
  String uid = readUid();

  if (uid.length()) {
    misses = 0;
    if (uid != currentUid) {
      if (currentUid.length()) sendTag("removed", currentUid);
      currentUid = uid;
      sendTag("placed", uid);
    }
  } else if (currentUid.length()) {
    misses++;
    if (misses >= MISSES_BEFORE_REMOVED) {
      sendTag("removed", currentUid);
      currentUid = "";
      misses = 0;
    }
  }
}

// Once a second, make sure the reader is still connected. If a wire was
// bumped and it comes back, set it up again and tell the app.
void checkReader() {
  bool ok = readerAnswers();
  if (ok && !readerOk) startReader();
  if (ok != readerOk) {
    readerOk = ok;
    sendHello();
  }
}

// ---------- buttons ----------

void pollButtons() {
  unsigned long now = millis();
  for (uint8_t i = 0; i < NUM_BUTTONS; i++) {
    Button& b = buttons[i];
    bool reading = digitalRead(b.pin);
    if (reading != b.lastReading) {
      b.lastChange = now;
      b.lastReading = reading;
    }
    if (now - b.lastChange > DEBOUNCE_MS && reading != b.stableState) {
      b.stableState = reading;
      digitalWrite(b.ledPin, reading == PRESSED ? HIGH : LOW);   // light on while held
      if (reading == PRESSED) sendButton(b.color);
    }
  }
}

// ---------- commands from the app ----------

void readCommands() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') {
      incoming.trim();
      if (incoming == "status") sendStatus();
      incoming = "";
    } else if (incoming.length() < 32) {
      incoming += c;
    }
  }
}

// ---------- setup and loop ----------

void setup() {
  Serial.begin(115200);
  delay(200);

  for (uint8_t i = 0; i < NUM_BUTTONS; i++) {
    pinMode(buttons[i].pin, INPUT_PULLUP);   // reads HIGH until the button connects it to GND
    pinMode(buttons[i].ledPin, OUTPUT);
    digitalWrite(buttons[i].ledPin, LOW);
  }

  Wire.begin(SDA_PIN, SCL_PIN, 100000);
  Wire.setTimeOut(50);   // don't hang if a wire is loose

  readerOk = readerAnswers();
  if (readerOk) startReader();

  sendHello();
}

void loop() {
  readCommands();
  pollButtons();
  unsigned long now = millis();
  if (now - lastReaderCheck >= 1000) {
    lastReaderCheck = now;
    checkReader();
  }
  if (now - lastPoll >= POLL_MS) {
    lastPoll = now;
    pollReader();
  }
}
