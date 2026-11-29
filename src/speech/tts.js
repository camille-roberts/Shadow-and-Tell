// Text-to-speech.
// Uses the browser's built-in speech synthesis for now (free, no API key).
// To switch to a cloud TTS service later, replace the body of speak()
// and keep the same signature so the rest of the app doesn't change.

export const ttsSettings = {
  voice: null, // a SpeechSynthesisVoice, chosen in the app
  rate: 0.95, // slightly slower than normal for young listeners
  pitch: 1.1,
};

export function speak(text) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) {
      console.warn("Speech synthesis not supported in this browser.");
      resolve();
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    if (ttsSettings.voice) u.voice = ttsSettings.voice;
    u.rate = ttsSettings.rate;
    u.pitch = ttsSettings.pitch;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

// Voices load asynchronously in Chrome, so wait for them.
export function loadVoices() {
  return new Promise((resolve) => {
    const voices = window.speechSynthesis?.getVoices() ?? [];
    if (voices.length) {
      resolve(voices);
      return;
    }
    window.speechSynthesis.onvoiceschanged = () =>
      resolve(window.speechSynthesis.getVoices());
  });
}
