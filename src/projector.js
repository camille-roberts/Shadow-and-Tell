// Sends what the projector should show to the projector window.
// The projector window is a second browser window (open it from the test page,
// drag it to the projector screen, and click it to go full screen).

const channel = new BroadcastChannel("shadow-tell-projector");
let current = { type: "black" };

export function showScene(scene) {
  current = { type: "scene", url: scene.url, description: scene.description, id: scene.sceneId ?? scene.id };
  channel.postMessage(current);
}

export function showBlack() {
  current = { type: "black" };
  channel.postMessage(current);
}

export function openProjectorWindow() {
  const w = window.open("/#projector", "shadow-tell-projector", "popup,width=960,height=540");
  // Send the current state once the window has loaded.
  setTimeout(() => channel.postMessage(current), 800);
  return w;
}

export function onProjectorMessage(fn) {
  const handler = (e) => fn(e.data);
  channel.addEventListener("message", handler);
  return () => channel.removeEventListener("message", handler);
}
