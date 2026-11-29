import { useEffect, useState } from "react";
import { onProjectorMessage } from "./projector.js";

// Full-screen view for the projector. Black unless a scene is showing.
export default function Projector() {
  const [view, setView] = useState({ type: "black" });
  const [hint, setHint] = useState(true);

  useEffect(() => onProjectorMessage(setView), []);

  function goFullscreen() {
    document.documentElement.requestFullscreen?.().catch(() => {});
    setHint(false);
  }

  return (
    <div className="projector" onClick={goFullscreen}>
      {view.type === "scene" && view.url && <img src={view.url} alt="" />}
      {view.type === "scene" && !view.url && <div className="placeholder">{view.description}</div>}
      {hint && <p className="hint">Click to go full screen</p>}
    </div>
  );
}
