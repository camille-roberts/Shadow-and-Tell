// Asks one question and steps down through the fallback sequence (FR16):
//   0. Ask the open question
//   1-3. Up to three easier follow-ups
//   4. Yes/no question, answered by voice or green/red button (FR14)
//   5. Suggest parent help and listen once more
//   Then give up on this question and move on.
//
// Resolves with { answer, method, step } or { answer: null } if the child
// never answered.

import { speak } from "../speech/tts.js";
import { listen, sttSettings } from "../speech/stt.js";
import { waitForButton } from "../input/buttons.js";

// Set from the parent page's "How much the device helps" setting.
export const helpSettings = { followUps: 3 };

const NON_ANSWERS = ["i don't know", "i dont know", "dunno", "don't know", "um", "uh"];

function isRealAnswer(text) {
  if (!text) return false;
  const t = text.toLowerCase().trim();
  if (t.length < 2) return false;
  return !NON_ANSWERS.includes(t);
}

function parseYesNo(text) {
  if (!text) return null;
  const t = text.toLowerCase();
  if (/\b(yes|yeah|yep|uh huh|sure)\b/.test(t)) return "yes";
  if (/\b(no|nope|nah)\b/.test(t)) return "no";
  return null;
}

// Listen for speech and a button press at the same time; whichever comes first wins.
async function listenOrButton({ signal }) {
  const timeoutMs = sttSettings.waitMs;
  const race = new AbortController();
  const stopRace = () => race.abort();
  signal?.addEventListener("abort", stopRace);

  const voice = listen({ signal: race.signal }).then((r) => {
    const yn = parseYesNo(r.text);
    return yn ? { answer: yn, method: "voice" } : null;
  });
  const button = waitForButton({ timeoutMs, signal: race.signal }).then((color) =>
    color ? { answer: color === "green" ? "yes" : "no", method: "button" } : null
  );

  // Resolve on the first non-null result, or null if both come back empty.
  const result = await new Promise((resolve) => {
    let pending = 2;
    const settle = (r) => {
      if (r) resolve(r);
      else if (--pending === 0) resolve(null);
    };
    voice.then(settle);
    button.then(settle);
  });

  race.abort();
  signal?.removeEventListener("abort", stopRace);
  return result;
}

export async function askWithFallback(question, { log = () => {}, signal } = {}) {
  const prompts = [question.open, ...question.followUps.slice(0, helpSettings.followUps)];

  // Steps 0 to 3: open question, then easier follow-ups.
  for (let step = 0; step < prompts.length; step++) {
    if (signal?.aborted) return { answer: null };
    log({ who: "device", text: prompts[step], step });
    await speak(prompts[step]);
    log({ who: "system", text: "Listening..." });
    // A question can ask for a longer pause before the answer counts as finished
    // (used when the child is telling the story itself, not answering a question).
    const { text, reason } = await listen({ signal, silenceMs: step === 0 ? question.silenceMs : undefined });
    if (isRealAnswer(text)) {
      log({ who: "child", text });
      return { answer: text, method: "voice", step };
    }
    log({ who: "system", text: text ? `Heard "${text}", not counted as an answer` : `No answer (${reason})` });
  }

  // Step 4: yes/no by voice or button.
  if (signal?.aborted) return { answer: null };
  const yesNoPrompt = `${question.yesNo} Press green for yes, or red for no.`;
  log({ who: "device", text: yesNoPrompt, step: 4 });
  await speak(yesNoPrompt);
  log({ who: "system", text: "Listening or waiting for a button..." });
  const yn = await listenOrButton({ signal });
  if (yn) {
    log({ who: "child", text: `${yn.answer} (${yn.method})` });
    return { answer: yn.answer, method: yn.method, step: 4 };
  }
  log({ who: "system", text: "No yes/no answer" });

  // Step 5: suggest parent help, then one more try.
  if (signal?.aborted) return { answer: null };
  const helpPrompt = "Can your grown-up help you answer?";
  log({ who: "device", text: helpPrompt, step: 5 });
  await speak(helpPrompt);
  log({ who: "system", text: "Listening..." });
  const last = await listen({ signal });
  if (isRealAnswer(last.text)) {
    log({ who: "child", text: `${last.text} (with help)` });
    return { answer: last.text, method: "voice-with-help", step: 5 };
  }

  log({ who: "system", text: "Moving on to the next question" });
  return { answer: null };
}
