/*
  Bare button test: prints what GPIO 32 and 33 read, 4 times a second.
  No RFID code, no debounce. Serial Monitor at 115200.

  Not pressed should print 0. Pressed (or touched to 3V3) should print 1.
  The blue LED stays on while either pin reads 1.
*/

void setup() {
  Serial.begin(115200);
  delay(300);
  pinMode(32, INPUT_PULLDOWN);
  pinMode(33, INPUT_PULLDOWN);
  pinMode(2, OUTPUT);
  Serial.println("Button pin test. Press a button or touch 3V3 to D32 / D33.");
}

void loop() {
  int p32 = digitalRead(32);
  int p33 = digitalRead(33);
  Serial.print("D32 (red): ");
  Serial.print(p32);
  Serial.print("    D33 (green): ");
  Serial.println(p33);
  digitalWrite(2, p32 || p33);   // blue LED on while either pin reads 1
  delay(250);
}
