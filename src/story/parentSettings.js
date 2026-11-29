// Settings a parent changes on the parent page. They change how the device runs:
//   help:     how quickly the device steps down to easier questions (FR16)
//   minutes:  time limit for story planning; after it, the device fills in the rest (FR7)
//   words:    whether the child's own words are saved with each story

const KEY = "shadowTellParentSettings";

export const DEFAULT_SETTINGS = { help: "balanced", minutes: 10, words: true };

export const HELP_LEVELS = {
  less: {
    label: "Less help",
    text: "Waits longer for an answer and uses all three easier questions before a yes or no question.",
    followUps: 3,
    waitScale: 1.5,
  },
  balanced: {
    label: "Balanced",
    text: "Starts with an open question and steps down to easier ones when your child gets stuck.",
    followUps: 3,
    waitScale: 1,
  },
  more: {
    label: "More help",
    text: "Offers one easier question, then a yes or no question with the buttons.",
    followUps: 1,
    waitScale: 1,
  },
};

export function loadParentSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveParentSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // storage unavailable
  }
}
