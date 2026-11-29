# Shadow & Tell

A screenless storytelling toy for children ages 5 to 7. A child brings puppets onto a small stage, tells a story with the help of AI questions, then acts it out with the puppets' shadows while a matching scene is projected. A parent page keeps a library of finished stories.

This repository is the first working prototype for INFO 693 (Fall 2026), by Camille Roberts. It is a course prototype, not a validated educational product.

## AI disclosure

The reading room illustration in the parent interface (`src/assets/reading-room.jpg`) is the author's original artwork. All code in this repository (the React app, the local server, and the ESP32 firmware) and the 3D puppet models were vibe coded entirely with Claude (Anthropic, 2026, Opus 5.5 version) from the author's design direction, testing, and revisions. Claude was also used during the research process, to organize the design report, and to give feedback on the writing and outline. The product concept, design decisions, and testing are the author's own.

While the app runs, it calls the Claude API to write story questions, check them for age-appropriateness, and build the story outline.

## How it works

1. **Setup:** the child taps each puppet on the RFID reader and the device says its name. Green confirms the cast.
2. **Story planning:** the device asks where the story starts and what the characters are doing, then "So what happened?" Claude then asks follow-up questions that go deeper into what the child told. If the child doesn't answer, the questions get easier: three easier versions, then a yes/no question with the green and red buttons, then a suggestion to ask a grown-up, then moving on.
3. **Performance:** Claude turns the child's answers into scenes. For each scene the projector shows a matching image and the device reads a storybook line ending in a cue to act it out ("Show us..."). Green moves to the next scene, red repeats it.
4. **Parent page:** finished stories appear as books on a shelf. Clicking a book opens a summary of what happened and what the child did. Parents register new puppets and choose how much the device helps.

Every question and outline passes two checks before the child hears it: code checks (length, format, one question at a time, scenes exist) and a separate Claude call that reviews it for ages 5 to 7. Anything that fails is regenerated.

## What you need

- A laptop with Chrome, a microphone, speakers, and HDMI
- Node.js (LTS) from [nodejs.org](https://nodejs.org)
- A Claude API key
- A projector (HDMI)
- For the stage: an ESP32 DevKit (30-pin), an I2C RC522 RFID reader, NTAG213 stickers (one per puppet), two push buttons, two LEDs, and two 220 Ω resistors

## Setup

1. Download or clone this repository.
2. Copy `.env.example` to a new file named `.env` and paste your Claude API key after `ANTHROPIC_API_KEY=`. **Never commit or share `.env`.**
3. In Terminal, from this folder:
   ```
   npm install
   ```
4. Add scene images to a folder named `settings` next to `package.json`. The file name is the description Claude reads, so name files plainly, for example `forest_at_night.webp`. WebP, PNG, and JPG work. Without this folder the app uses placeholder scenes.

## Run it

```
npm run dev
```

This starts the app and the local Claude server. Open http://localhost:5173 in **Chrome** and allow the microphone. Press Control+C in Terminal to stop.

The bar at the top switches between **Parent page** and **Device controls**.

- **Device controls:** connect the stage (Section 3, "Connect ESP32"), open the projector window (Section 4), then start a story (Section 5). Check "Use Claude" to use Claude's questions; unchecked uses five placeholder questions with no API cost.
- **Typed answers:** in a noisy room, check "Type the child's answers instead of using the microphone" (Section 2). The device still reads every question aloud, and an adult types what the child says.
- **Keyboard stand-ins:** G and R act as the green and red buttons.
- **Projector:** drag the projector window onto the projector screen and click inside it to go full screen. It stays black until the performance.

Chrome forgets the ESP32 connection after a page refresh, so press "Connect ESP32" again after restarting.

## ESP32 stage

1. Install the Arduino IDE and the ESP32 board package (Boards Manager: "esp32" by Espressif).
2. In Library Manager, install **RFID_MFRC522v2** by GithubCommunity.
3. Wire it as below.
4. Open `esp32/shadow_tell_stage/shadow_tell_stage.ino`, choose "ESP32 Dev Module", pick the port, and upload.
5. Close Arduino's Serial Monitor before connecting from the app.

| Part | ESP32 pin |
|---|---|
| RFID reader G | GND |
| RFID reader V | 3V3 (not 5V) |
| RFID reader SDA | GPIO 21 |
| RFID reader SCL | GPIO 22 |
| Green button | GPIO 33 to GND |
| Red button | GPIO 32 to GND |
| Green LED | GPIO 25 to 220 Ω to LED to GND |
| Red LED | GPIO 26 to 220 Ω to LED to GND |

The buttons use the ESP32's internal pull-ups, so they need no resistors. Stickers read from about 1 to 3 cm, so place the sticker near the bottom of each puppet's base.

### Test sketches

In `esp32/`:

- `rfid_i2c_test`: finds the I2C reader and prints each tag
- `stage_blink_test`: tag = 1 blink, red = 2 blinks, green = 3 blinks on the board's blue LED
- `button_pin_test`: prints the raw reading of each button pin
- `rfid_test`, `rfid_led_test`: for the earlier 7-pin SPI version of the RC522 reader

## Puppets

The `puppets/` folder has the 3D-printable characters:

| File | What it is | Size |
|---|---|---|
| `lion.stl`, `mouse.stl`, `bird.stl`, `bear.stl` | Flat shadow silhouettes with a tab at the bottom | 4 mm thick |
| `base.stl` | Oval stand with a slot for the tab and a 27 mm pocket underneath for the RFID sticker | 84 × 40 × 9 mm |
| `shadow_tell_puppets.3mf` | All four puppets and four bases laid out on one plate | |

Print one base per puppet. Put an NTAG213 sticker in the pocket under each base, then register the puppet on the parent page. Any color works, since only the shadow shows.

## Project structure

```
server/            local server that holds the API key and calls Claude
  prompts.js       instructions for the story questions, outline, and safety check
  index.js         Claude calls, code checks, safety check, scene library
src/
  App.jsx          device controls and the story session
  ParentApp.jsx    parent page: reading room, story library, characters, settings
  story/           questioning, fallback steps, performance, saved stories
  speech/          speech-to-text and text-to-speech (Chrome)
  input/           ESP32 connection, buttons, USB tag reader
esp32/             ESP32 firmware and test sketches
puppets/           3D-printable puppets and bases (STL and 3MF)
shared/scenes.json placeholder scene list
```

## Privacy

Stories, the child's words, and registered puppets are saved in the browser on this laptop only. Only conversation text is sent to Claude; no audio is sent to Claude. Speech recognition uses Chrome's built-in service, which sends audio to Google. This is one of the prototype's concessions; the full design uses on-device speech-to-text.
