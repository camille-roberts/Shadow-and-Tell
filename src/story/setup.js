// Setup (Section 4.1, FR1, FR2): the child taps each puppet on the reader
// (or sets them on the stage, if there are several readers). The device names each puppet as it arrives. Green asks
// "Is that everyone?", and a second green confirms. Red starts the cast over.
// Returns the list of character names, or null if stopped.

import { speak } from "../speech/tts.js";
import { waitForButton } from "../input/buttons.js";
import { stage, onStage } from "../input/serial.js";
import { getCharacterName } from "./characters.js";

const ONE_HOUR = 60 * 60 * 1000;

function listNames(names) {
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export async function runSetup({ log = () => {}, signal } = {}) {
  const seen = new Map(); // uid -> name (null if not registered)

  const add = (uid, announce) => {
    if (seen.has(uid)) return;
    const name = getCharacterName(uid);
    seen.set(uid, name);
    if (name) {
      log({ who: "system", text: `Puppet on stage: ${name}` });
      if (announce) speak(`${name}!`);
    } else {
      log({ who: "system", text: `Unknown puppet ${uid}. Add it on the parent page under Characters.` });
      if (announce) speak("I don't know this puppet yet. A grown-up can add it.");
    }
  };

  const startOver = () => {
    seen.clear();
    Object.values(stage.slots).forEach((uid) => add(uid, false));
  };

  startOver();
  const off = onStage((event) => {
    if (event.type === "tag" && event.event === "placed") add(event.uid, true);
  });

  try {
    const intro = "Who's in your story? Tap each puppet on the stage. Press green when everyone is here.";
    log({ who: "device", text: intro });
    await speak(intro);

    for (;;) {
      const color = await waitForButton({ timeoutMs: ONE_HOUR, signal });
      if (!color) return null;
      if (color === "red") {
        startOver();
        await speak("Okay, let's start over. Tap each puppet on the stage, then press green.");
        continue;
      }

      const names = [...seen.values()].filter(Boolean);
      if (names.length === 0) {
        await speak("I don't see any puppets yet. Tap one on the stage.");
        continue;
      }

      const check = `I see ${listNames(names)}. Is that everyone? Press green for yes, or red for no.`;
      log({ who: "device", text: check });
      await speak(check);
      const answer = await waitForButton({ timeoutMs: ONE_HOUR, signal });
      if (!answer) return null;
      if (answer === "green") {
        log({ who: "system", text: `Cast confirmed: ${names.join(", ")}` });
        return names;
      }
      // Keep who's already here; the child just adds whoever is missing.
      await speak("Okay. Tap the puppets that are missing, then press green.");
    }
  } finally {
    off();
  }
}
