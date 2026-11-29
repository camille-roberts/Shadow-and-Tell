// Performance mode (Section 4.1): one scene per green press.
// Each scene is told like a storybook ("Once upon a time...") while the child acts it out.
//   Green = scene is done, go to the next one (FR9)
//   Red   = repeat the scene prompt
// After the last scene the projector goes black and the story is saved.

import { speak } from "../speech/tts.js";
import { waitForButton } from "../input/buttons.js";
import { showScene, showBlack } from "../projector.js";
import { saveStory } from "./storyLibrary.js";

const ONE_HOUR = 60 * 60 * 1000;

export async function runPerformance(outline, { log = () => {}, signal, cast, history } = {}) {
  for (let i = 0; i < outline.scenes.length; i++) {
    if (signal?.aborted) break;
    const scene = outline.scenes[i];
    showScene(scene);
    log({ who: "system", text: `Scene ${i + 1} of ${outline.scenes.length}: ${scene.description}` });
    log({ who: "device", text: scene.prompt });
    await speak(scene.prompt);

    // Wait for green (next) or red (repeat).
    for (;;) {
      const color = await waitForButton({ timeoutMs: ONE_HOUR, signal });
      if (color === "red") {
        log({ who: "system", text: "Red: repeating prompt" });
        await speak(scene.prompt);
        continue;
      }
      break; // green, or stopped
    }
  }

  showBlack();
  if (signal?.aborted) return;

  const ending = "The end! Great storytelling.";
  log({ who: "device", text: ending });
  await speak(ending);

  saveStory({ outline, cast, history });
  log({ who: "system", text: "Story saved for the parent library." });
}
