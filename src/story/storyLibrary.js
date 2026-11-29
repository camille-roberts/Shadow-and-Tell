// Saves finished stories on this laptop (browser storage) for the parent page.
// Nothing here leaves the device.

import { loadParentSettings } from "./parentSettings.js";

const KEY = "shadowTellStories";

export function loadStories() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? [];
  } catch {
    return [];
  }
}

function saveAll(stories) {
  try {
    localStorage.setItem(KEY, JSON.stringify(stories));
  } catch {
    // storage unavailable
  }
}

export function saveStory({ outline, cast = [], history = [] }) {
  const answered = history.filter((h) => h.answer);
  const story = {
    id: Date.now(),
    date: new Date().toISOString(),
    title: outline.title,
    summary: outline.summary,
    cast,
    // "In your child's words" and "Your child chose" lines for the parent summary.
    // Left empty when a parent turns off "child's own words" in Settings.
    childSaid: !loadParentSettings().words ? [] : history
      .filter((h) => h.answer && h.method?.startsWith("voice") && !/^(yes|no)$/i.test(h.answer))
      .map((h) => h.answer),
    childChose: history
      .filter((h) => h.answer && (h.method === "button" || /^(yes|no)$/i.test(h.answer)))
      .map((h) => `${h.question} (${h.answer})`),
    // Counts for "What your child did". Descriptive only, no scores.
    answers: {
      voice: answered.filter((h) => h.method === "voice").length,
      button: answered.filter((h) => h.method === "button").length,
      withHelp: answered.filter((h) => h.method === "voice-with-help").length,
    },
    filledIn: outline.filledIn ?? [],
    scenes: outline.scenes.map((s) => ({ sceneId: s.sceneId, prompt: s.prompt, description: s.description ?? "" })),
  };
  saveAll([story, ...loadStories()]);
  return story;
}

export function deleteStory(id) {
  saveAll(loadStories().filter((s) => s.id !== id));
}

export function deleteAllStories() {
  saveAll([]);
}
