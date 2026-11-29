// Green and red button input.
// For now the keyboard stands in for the physical buttons:
//   G = green (yes / confirm / next)
//   R = red (no)
// When the ESP32 is connected, the Web Serial code will call
// pressButton("green") or pressButton("red") and nothing else changes.

const listeners = new Set();

export function pressButton(color) {
  listeners.forEach((fn) => fn(color));
}

export function onButton(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Resolves with "green" or "red", or null on timeout or abort.
export function waitForButton({ timeoutMs = 10000, signal } = {}) {
  return new Promise((resolve) => {
    let off = () => {};
    const finish = (value) => {
      clearTimeout(timer);
      off();
      signal?.removeEventListener("abort", onAbort);
      resolve(value);
    };
    const onAbort = () => finish(null);
    signal?.addEventListener("abort", onAbort);
    const timer = setTimeout(() => finish(null), timeoutMs);
    off = onButton((color) => finish(color));
  });
}

export function attachKeyboardButtons() {
  const handler = (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    const key = e.key.toLowerCase();
    if (key === "g") pressButton("green");
    if (key === "r") pressButton("red");
  };
  window.addEventListener("keydown", handler);
  return () => window.removeEventListener("keydown", handler);
}
