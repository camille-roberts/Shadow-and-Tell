// USB connection to the ESP32 stage, using Chrome's Web Serial.
// Each line from the ESP32 is JSON (see esp32/shadow_tell_stage.ino).
// Button presses go straight to buttons.js, so they work exactly like G and R.

import { pressButton } from "./buttons.js";

export const stage = {
  connected: false,
  readers: [], // [{ slot, ok, version }]
  slots: {}, // slot number -> UID of the tag sitting on it
};

const listeners = new Set();
let port = null;
let reader = null;
let keepReading = false;

export const serialSupported = () => "serial" in navigator;

export function onStage(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(event) {
  listeners.forEach((fn) => fn(event, stage));
}

export async function connectESP32() {
  port = await navigator.serial.requestPort(); // Chrome shows a device picker
  await port.open({ baudRate: 115200 });
  // Opening the port can hold some ESP32 boards in reset; release it.
  try {
    await port.setSignals({ dataTerminalReady: false, requestToSend: false });
  } catch {
    // not supported on every adapter
  }
  stage.connected = true;
  emit({ type: "connected" });
  readLoop();
  // Ask for the current state once the board has finished booting.
  setTimeout(() => send("status").catch(() => {}), 1500);
}

// A tag tapped on the USB keyboard-style reader. It has no "removed" event,
// so slot 0 simply holds the most recent tag.
export function reportTag(uid) {
  stage.slots[0] = uid;
  emit({ type: "tag", slot: 0, event: "placed", uid, source: "usb" });
}

export async function disconnectESP32() {
  keepReading = false;
  try {
    await reader?.cancel();
  } catch {
    // already closed
  }
  try {
    await port?.close();
  } catch {
    // already closed
  }
  stage.connected = false;
  stage.slots = {};
  emit({ type: "disconnected" });
}

async function send(text) {
  if (!port?.writable) return;
  const writer = port.writable.getWriter();
  try {
    await writer.write(new TextEncoder().encode(`${text}\n`));
  } finally {
    writer.releaseLock();
  }
}

async function readLoop() {
  keepReading = true;
  const decoder = new TextDecoder();
  let buffer = "";
  while (port?.readable && keepReading) {
    reader = port.readable.getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let i;
        while ((i = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, i).trim();
          buffer = buffer.slice(i + 1);
          if (line) handleLine(line);
        }
      }
    } catch (err) {
      emit({ type: "error", message: err.message });
      break;
    } finally {
      reader.releaseLock();
    }
  }
  stage.connected = false;
  emit({ type: "disconnected" });
}

function handleLine(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    emit({ type: "log", text: line }); // boot messages and anything else
    return;
  }
  if (msg.type === "hello") {
    stage.readers = msg.readers ?? [];
    stage.slots = {};
  } else if (msg.type === "tag") {
    if (msg.event === "placed") stage.slots[msg.slot] = msg.uid;
    else if (stage.slots[msg.slot] === msg.uid) delete stage.slots[msg.slot];
  } else if (msg.type === "button") {
    pressButton(msg.color);
  }
  emit(msg);
}
