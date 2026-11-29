// Speech-to-text.
// Uses Chrome's built-in speech recognition, which sends audio to Google's
// servers. This matches the "cloud speech-to-text" concession in Section Three.
//
// Two timers:
//   waitMs:    how long to wait for the child to START talking (default 15 s)
//   silenceMs: once they start, how long a pause ends the answer (default 2.5 s)
// So kids can take time to think, and can pause mid-sentence without being cut off.
//
// listen() resolves with { text, reason }.
//   text is null when the child said nothing.
//
// Typed mode (for testing in a noisy room): the device still speaks, but instead of
// the microphone, a grown-up types what the child said, or presses "No answer".
// There is no timer in typed mode; the grown-up decides when the answer is done.

export const sttSettings = { waitMs: 15000, silenceMs: 2500, typed: false };

let typedAnswer = null; // resolver for the answer currently waiting to be typed
const typedListeners = new Set();
const notifyTyped = (waiting) => typedListeners.forEach((fn) => fn(waiting));

// The page subscribes to know when to show the answer box.
export function onTypedRequest(fn) {
  typedListeners.add(fn);
  return () => typedListeners.delete(fn);
}

// Called by the page with what the child said ("" = no answer).
export function submitTyped(text) {
  typedAnswer?.(text);
}

function listenTyped({ signal }) {
  return new Promise((resolve) => {
    const finish = (text, reason) => {
      typedAnswer = null;
      signal?.removeEventListener("abort", onAbort);
      notifyTyped(false);
      const t = (text ?? "").trim();
      resolve({ text: t || null, reason: t ? "result" : reason });
    };
    const onAbort = () => finish(null, "aborted");
    signal?.addEventListener("abort", onAbort);
    typedAnswer = (text) => finish(text, "no answer");
    notifyTyped(true);
  });
}

export function sttSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function listen({ waitMs = sttSettings.waitMs, silenceMs = sttSettings.silenceMs, signal, onPartial } = {}) {
  if (sttSettings.typed) return listenTyped({ signal });
  return new Promise((resolve) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      resolve({ text: null, reason: "unsupported" });
      return;
    }

    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;

    let done = false;
    let finalText = "";
    let interimText = "";
    let timer = setTimeout(() => finish("timeout"), waitMs);

    const current = () => `${finalText} ${interimText}`.trim();

    function finish(reason) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      try {
        rec.abort();
      } catch {
        // already stopped
      }
      const text = current();
      resolve({ text: text || null, reason: text ? "result" : reason });
    }

    const onAbort = () => finish("aborted");
    signal?.addEventListener("abort", onAbort);

    rec.onresult = (e) => {
      interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += ` ${t}`;
        else interimText += ` ${t}`;
      }
      onPartial?.(current());
      // The child is talking: reset the timer to the shorter silence window.
      clearTimeout(timer);
      timer = setTimeout(() => finish("silence"), silenceMs);
    };

    rec.onerror = (e) => {
      if (e.error === "no-speech") return; // keep waiting until our own timer ends
      finish(e.error);
    };

    // Chrome sometimes stops on its own; restart until our timers decide.
    rec.onend = () => {
      if (!done) {
        try {
          rec.start();
        } catch {
          finish("ended");
        }
      }
    };

    rec.start();
  });
}
