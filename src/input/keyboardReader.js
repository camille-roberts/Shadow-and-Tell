// USB RFID/NFC reader that acts like a keyboard ("keyboard emulation").
// When a tag is tapped, the reader types the tag's ID very fast and presses Enter.
// This tells those fast keystrokes apart from a person typing, and reports the
// ID as a tag tap, exactly like the ESP32 reader would.

import { reportTag } from "./serial.js";

const MAX_GAP_MS = 40;   // readers type a character every few ms; people are much slower
const MIN_LENGTH = 4;    // shortest ID we accept

let buffer = "";
let lastTime = 0;
let detach = null;

function onKeyDown(e) {
  const now = performance.now();
  const gap = now - lastTime;
  lastTime = now;

  if (e.key === "Enter") {
    if (buffer.length >= MIN_LENGTH) {
      // A scan: keep the Enter from submitting anything on the page.
      e.preventDefault();
      e.stopPropagation();
      reportTag(buffer.toUpperCase());
    }
    buffer = "";
    return;
  }

  if (e.key.length !== 1 || e.metaKey || e.ctrlKey || e.altKey) {
    buffer = "";
    return;
  }

  if (gap > MAX_GAP_MS) buffer = "";   // too slow to be the reader: start over
  else {
    // Second character onward arriving at reader speed: keep it out of text boxes.
    e.preventDefault();
    e.stopPropagation();
  }
  buffer += e.key;
}

export function enableKeyboardReader() {
  if (detach) return detach;
  window.addEventListener("keydown", onKeyDown, true); // capture: runs before the page sees the keys
  detach = () => {
    window.removeEventListener("keydown", onKeyDown, true);
    detach = null;
  };
  return detach;
}

export function disableKeyboardReader() {
  detach?.();
}
