import { useEffect, useRef, useState } from "react";
import { speak, stopSpeaking, loadVoices, ttsSettings } from "./speech/tts.js";
import { listen, sttSupported, sttSettings, onTypedRequest, submitTyped } from "./speech/stt.js";
import { attachKeyboardButtons, onButton, pressButton } from "./input/buttons.js";
import { practiceQuestions } from "./story/practiceQuestions.js";
import { askWithFallback, helpSettings } from "./story/askWithFallback.js";
import { getNextQuestion, getOutline } from "./story/claudeClient.js";
import { runPerformance } from "./story/performance.js";
import { openProjectorWindow, showBlack, showScene } from "./projector.js";
import { stage, onStage, connectESP32, disconnectESP32, serialSupported } from "./input/serial.js";
import { loadCharacters, setCharacter, removeCharacter, describeForClaude } from "./story/characters.js";
import { loadParentSettings, saveParentSettings, HELP_LEVELS } from "./story/parentSettings.js";
import ParentApp from "./ParentApp.jsx";
import { runSetup } from "./story/setup.js";
import { enableKeyboardReader, disableKeyboardReader } from "./input/keyboardReader.js";

const MAX_QUESTIONS = 10;

// [DESIGN: grounding first, then open telling]
// Testing with a 5-year-old showed that structured questions right away (setting, problem,
// feelings) forced a narrative, and a fully open "tell me your story" led to retelling an
// existing story or losing track. So the session opens with two short grounding questions
// (where it starts, what the characters are doing), then one open "So what happened?" that
// leaves the events to the child. Claude's follow-up questions come after these.
// The fallback versions get easier the same way as any other question (FR16).
function openingQuestions(castList) {
  const [a, b] = castList;
  const who = castList.length > 1 ? `${castList.slice(0, -1).join(", ")} and ${castList[castList.length - 1]}` : a || "they";
  return [
    {
      stage: "place",
      open: "Where does your story start?",
      followUps: [
        a ? `Where is ${a} at the very beginning?` : "Where are your puppets at the beginning?",
        "Is it inside or outside?",
        "Say one place, like a forest or a house.",
      ],
      yesNo: "Does your story start outside?",
      done: false,
    },
    {
      stage: "characters",
      open: `What are ${who} doing there?`,
      followUps: [
        a ? `What is ${a} doing?` : "What are they doing?",
        a && b ? `Are ${a} and ${b} playing or going somewhere?` : "Are they playing or going somewhere?",
        "Say one thing they are doing.",
      ],
      yesNo: a ? `Is ${a} having fun?` : "Are they having fun?",
      done: false,
    },
    {
      stage: "telling",
      open: "Ooh! So what happened?",
      followUps: [
        "What happened first?",
        a ? `Did something surprising happen to ${a}?` : "Did something surprising happen?",
        "Say one thing that happened.",
      ],
      yesNo: "Did something surprising happen?",
      // Kids pause to think while telling, so wait longer before the answer counts as finished.
      silenceMs: 4500,
      done: false,
    },
  ];
}

function saved(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable
  }
}

export default function App() {
  const [voices, setVoices] = useState([]);
  const [voiceName, setVoiceName] = useState(saved("voiceName", ""));
  const [rate, setRate] = useState(saved("rate", ttsSettings.rate));
  const [pitch, setPitch] = useState(saved("pitch", ttsSettings.pitch));
  const [waitSec, setWaitSec] = useState(saved("waitSec", 15));
  const [pauseSec, setPauseSec] = useState(saved("pauseSec", 2.5));
  const [testText, setTestText] = useState("Hi! Let's make a story together. Who is in your story today?");
  const [heard, setHeard] = useState("");
  const [lastButton, setLastButton] = useState("");
  const [cast, setCast] = useState(saved("cast", "Bunny, Bear"));
  const [useClaude, setUseClaude] = useState(saved("useClaude", true));
  const [log, setLog] = useState([]);
  const [outline, setOutline] = useState(null);
  const [running, setRunning] = useState(false);
  const [library, setLibrary] = useState({ folder: null, scenes: [] });
  const [lastRun, setLastRun] = useState(null);
  const [stageInfo, setStageInfo] = useState({ connected: false, readers: [], slots: {} });
  const [stageError, setStageError] = useState("");
  const [characters, setCharacters] = useState(loadCharacters());
  const [nameDrafts, setNameDrafts] = useState({});
  const [usbReader, setUsbReader] = useState(saved("usbReader", false));
  const [typedMode, setTypedMode] = useState(saved("typedMode", false));
  const [awaitingTyped, setAwaitingTyped] = useState(false);
  const [typedText, setTypedText] = useState("");
  const [mode, setMode] = useState(saved("mode", "parent"));
  const [parentSettings, setParentSettings] = useState(loadParentSettings());
  const abortRef = useRef(null);

  async function refreshLibrary() {
    try {
      const res = await fetch("/api/scenes");
      setLibrary(await res.json());
    } catch {
      setLibrary({ folder: null, scenes: [], error: true });
    }
  }

  useEffect(() => {
    loadVoices().then((v) => {
      const english = v.filter((x) => x.lang.startsWith("en"));
      setVoices(english);
      setVoiceName((current) => {
        if (current && english.some((x) => x.name === current)) return current;
        const pick = english.find((x) => /samantha|google us english/i.test(x.name)) ?? english[0];
        return pick?.name ?? "";
      });
    });
    refreshLibrary();
    showBlack();
    const detachKeys = attachKeyboardButtons();
    const offButton = onButton((c) => setLastButton(`${c} at ${new Date().toLocaleTimeString()}`));
    const offStage = onStage((event, st) => {
      setStageInfo({ connected: st.connected, readers: [...st.readers], slots: { ...st.slots } });
      if (event.type === "error") setStageError(event.message);
    });
    return () => {
      detachKeys();
      offButton();
      offStage();
    };
  }, []);

  useEffect(() => {
    ttsSettings.voice = voices.find((v) => v.name === voiceName) ?? null;
    ttsSettings.rate = rate;
    ttsSettings.pitch = pitch;
    sttSettings.waitMs = waitSec * 1000 * HELP_LEVELS[parentSettings.help].waitScale;
    helpSettings.followUps = HELP_LEVELS[parentSettings.help].followUps;
    saveParentSettings(parentSettings);
    save("mode", mode);
    sttSettings.silenceMs = pauseSec * 1000;
    save("voiceName", voiceName);
    save("rate", rate);
    save("pitch", pitch);
    save("waitSec", waitSec);
    save("pauseSec", pauseSec);
    save("cast", cast);
    save("useClaude", useClaude);
    save("usbReader", usbReader);
    sttSettings.typed = typedMode;
    save("typedMode", typedMode);
  }, [voices, voiceName, rate, pitch, waitSec, pauseSec, cast, useClaude, usbReader, parentSettings, mode, typedMode]);

  // Typed mode: show the answer box while the device is waiting for an answer.
  useEffect(() => onTypedRequest((waiting) => {
    setAwaitingTyped(waiting);
    if (!waiting) setTypedText("");
  }), []);

  function sendTyped(text) {
    submitTyped(text);
    setTypedText("");
  }

  useEffect(() => {
    if (usbReader) enableKeyboardReader();
    else disableKeyboardReader();
  }, [usbReader]);

  const addLog = (entry) => setLog((l) => [...l, { ...entry, time: new Date().toLocaleTimeString() }]);

  async function testListen() {
    setHeard("Listening...");
    const { text, reason } = await listen({ onPartial: (t) => setHeard(`${t}...`) });
    setHeard(text ? `"${text}"` : `Nothing heard (${reason})`);
  }

  async function connectStage() {
    setStageError("");
    try {
      await connectESP32();
    } catch (err) {
      if (err.name !== "NotFoundError") setStageError(err.message); // NotFoundError = picker closed
    }
  }

  function nameCharacter(uid) {
    const name = (nameDrafts[uid] ?? "").trim();
    if (!name) return;
    setCharacter(uid, name);
    setCharacters(loadCharacters());
    setNameDrafts((d) => ({ ...d, [uid]: "" }));
  }

  function forgetCharacter(uid) {
    removeCharacter(uid);
    setCharacters(loadCharacters());
  }

  async function runPlanning() {
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setLog([]);
    setOutline(null);
    showBlack();

    let castList = cast.split(",").map((c) => c.trim()).filter(Boolean);
    if (stage.connected || usbReader) {
      castList = await runSetup({ log: addLog, signal: controller.signal });
      if (!castList) {
        setRunning(false);
        return;
      }
    }
    const history = [];
    let missedInARow = 0;
    let fillIn = false;
    // Claude gets each puppet's kind and look from the parent page; the saved story keeps just the names.
    const castForClaude = castList.map(describeForClaude);
    const planningEnds = Date.now() + parentSettings.minutes * 60 * 1000;

    try {
      for (let i = 0; i < MAX_QUESTIONS; i++) {
        if (controller.signal.aborted) return;
        if (Date.now() > planningEnds) {
          fillIn = true;
          addLog({ who: "system", text: `Planning time (${parentSettings.minutes} min) is up. Filling in the rest.` });
          break;
        }

        let q;
        const opening = openingQuestions(castList);
        if (i < opening.length) {
          q = opening[i];
        } else if (useClaude) {
          addLog({ who: "system", text: "Asking Claude for the next question..." });
          q = await getNextQuestion(castForClaude, history);
          if (q.done) break;
        } else {
          q = practiceQuestions[i - opening.length];
          if (!q) break;
        }

        addLog({ who: "system", text: `Stage: ${q.stage}` });
        const result = await askWithFallback(q, { log: addLog, signal: controller.signal });
        history.push({ stage: q.stage, question: q.open, answer: result.answer, method: result.method ?? null });

        if (result.answer) {
          missedInARow = 0;
        } else {
          missedInARow += 1;
          fillIn = true;
          if (missedInARow >= 2) {
            addLog({ who: "system", text: "Two questions in a row unanswered. Filling in the rest (FR7)." });
            break;
          }
        }
      }

      if (controller.signal.aborted) return;
      const done = "Great job! Now let's act out your story.";
      addLog({ who: "device", text: done });
      await speak(done);

      if (useClaude) {
        addLog({ who: "system", text: "Asking Claude for the outline..." });
        const o = await getOutline(castForClaude, history, fillIn);
        setOutline(o);
        setLastRun({ outline: o, cast: castList, history });
        addLog({ who: "system", text: "Outline ready. Starting performance: G = next scene, R = repeat." });
        await runPerformance(o, { log: addLog, signal: controller.signal, cast: castList, history });
      } else {
        addLog({ who: "system", text: `Collected answers:\n${JSON.stringify(history, null, 2)}` });
      }
    } catch (err) {
      addLog({ who: "system", text: `Error: ${err.message}` });
    } finally {
      setRunning(false);
    }
  }

  async function replayPerformance() {
    if (!lastRun) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    addLog({ who: "system", text: "Replaying performance: G = next scene, R = repeat." });
    try {
      await runPerformance(lastRun.outline, { log: addLog, signal: controller.signal, cast: lastRun.cast, history: lastRun.history });
    } finally {
      setRunning(false);
    }
  }

  function stopPlanning() {
    abortRef.current?.abort();
    stopSpeaking();
    showBlack();
    setRunning(false);
    addLog({ who: "system", text: "Stopped" });
  }

  const modeSwitch = (
    <div className="mode-switch" role="group" aria-label="Page">
      <button aria-pressed={mode === "parent"} onClick={() => setMode("parent")}>Parent page</button>
      <button aria-pressed={mode === "device"} onClick={() => setMode("device")}>Device controls</button>
    </div>
  );

  if (mode === "parent") {
    return (
      <>
        {modeSwitch}
        <ParentApp
          stageInfo={stageInfo}
          characters={characters}
          onCharactersChange={() => setCharacters(loadCharacters())}
          settings={parentSettings}
          setSettings={setParentSettings}
          usbReader={usbReader}
          onConnect={connectStage}
        />
      </>
    );
  }

  return (
    <>
      {modeSwitch}
    <main>
      <h1>Shadow &amp; Tell: device controls</h1>
      {!sttSupported() && <p className="warn">Speech recognition is not supported here. Use Chrome.</p>}

      <section>
        <h2>1. Voice</h2>
        <label>
          Voice
          <select value={voiceName} onChange={(e) => setVoiceName(e.target.value)}>
            {voices.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </label>
        <label>
          Speed {rate.toFixed(2)}
          <input type="range" min="0.6" max="1.3" step="0.05" value={rate} onChange={(e) => setRate(+e.target.value)} />
        </label>
        <label>
          Pitch {pitch.toFixed(2)}
          <input type="range" min="0.6" max="1.6" step="0.05" value={pitch} onChange={(e) => setPitch(+e.target.value)} />
        </label>
        <textarea rows={3} value={testText} onChange={(e) => setTestText(e.target.value)} />
        <div className="row">
          <button onClick={() => speak(testText)}>Speak</button>
          <button onClick={stopSpeaking}>Stop</button>
        </div>
      </section>

      <section>
        <h2>2. Listening</h2>
        <label>
          Wait for child to start talking: {waitSec} s
          <input type="range" min="5" max="30" step="1" value={waitSec} onChange={(e) => setWaitSec(+e.target.value)} />
        </label>
        <label>
          Pause that ends an answer: {pauseSec} s
          <input type="range" min="1" max="5" step="0.5" value={pauseSec} onChange={(e) => setPauseSec(+e.target.value)} />
        </label>
        <label className="inline">
          <input type="checkbox" checked={typedMode} onChange={(e) => setTypedMode(e.target.checked)} /> Type the
          {"child's"} answers instead of using the microphone (for noisy rooms)
        </label>
        <button onClick={testListen}>Test listening</button>
        <p>Heard: {heard}</p>
      </section>

      <section>
        <h2>3. Stage: puppets and buttons</h2>
        {!serialSupported() && <p className="warn">USB connection needs Chrome.</p>}
        <div className="row">
          {!stageInfo.connected ? (
            <button onClick={connectStage}>Connect ESP32</button>
          ) : (
            <button onClick={disconnectESP32}>Disconnect</button>
          )}
        </div>
        <label className="inline">
          <input type="checkbox" checked={usbReader} onChange={(e) => setUsbReader(e.target.checked)} /> USB tag
          reader (the kind that types the tag ID). Click on the page, outside any text box, before tapping.
        </label>
        <p>
          {stageInfo.connected
            ? "ESP32 connected."
            : usbReader
              ? "Using the USB tag reader."
              : "No reader. G and R keys and the typed cast are used instead."}
          {stageError && <span className="warn"> {stageError}</span>}
        </p>
        {usbReader && !stageInfo.connected && (
          <p>
            Last tag:{" "}
            {stageInfo.slots[0] ? (
              <strong>{characters[stageInfo.slots[0]]?.name ?? `unknown (${stageInfo.slots[0]})`}</strong>
            ) : (
              "none yet"
            )}
          </p>
        )}
        {(stageInfo.connected || usbReader) && (
          <>
            <ul>
              {stageInfo.readers.map((r) => (
                <li key={r.slot}>
                  Reader {r.slot + 1}:{" "}
                  {r.ok ? "working" : <span className="warn">not answering (check its wiring)</span>}{" "}
                  {stageInfo.slots[r.slot] ? (
                    <strong>{characters[stageInfo.slots[r.slot]]?.name ?? "unknown puppet"}</strong>
                  ) : (
                    "empty"
                  )}
                </li>
              ))}
            </ul>
            {Object.values(stageInfo.slots)
              .filter((uid) => !characters[uid])
              .map((uid) => (
                <div key={uid} className="row">
                  <span>
                    New puppet <code>{uid}</code>
                  </span>
                  <input
                    type="text"
                    placeholder="Character name"
                    value={nameDrafts[uid] ?? ""}
                    onChange={(e) => setNameDrafts((d) => ({ ...d, [uid]: e.target.value }))}
                    onKeyDown={(e) => e.key === "Enter" && nameCharacter(uid)}
                  />
                  <button onClick={() => nameCharacter(uid)}>Save</button>
                </div>
              ))}
          </>
        )}
        {Object.keys(characters).length > 0 && (
          <details>
            <summary>Registered puppets ({Object.keys(characters).length})</summary>
            <ul>
              {Object.entries(characters).map(([uid, c]) => (
                <li key={uid}>
                  {c.name} <code>{uid}</code> <button onClick={() => forgetCharacter(uid)}>Remove</button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <p>Buttons: the stage buttons, or G and R on the keyboard.</p>
        <div className="row">
          <button className="green" onClick={() => pressButton("green")}>Green</button>
          <button className="red" onClick={() => pressButton("red")}>Red</button>
        </div>
        <p>Last button: {lastButton || "none"}</p>
      </section>

      <section>
        <h2>4. Projector and scenes</h2>
        <p>
          Open the projector window, drag it onto the projector screen, and click it to go full screen.
          It stays black except during the performance.
        </p>
        <div className="row">
          <button onClick={openProjectorWindow}>Open projector window</button>
          <button onClick={showBlack}>Black screen</button>
          <button onClick={refreshLibrary}>Reload scenes</button>
        </div>
        <p>
          {library.error
            ? "Could not reach the server."
            : library.scenes.some((sc) => sc.url)
              ? `${library.scenes.length} scenes from ${library.folder}`
              : "No images found in a settings folder. Showing placeholders."}
        </p>
        <div className="grid">
          {library.scenes.map((sc) => (
            <button key={sc.id} className="thumb" onClick={() => showScene(sc)} title="Show on projector">
              {sc.url ? <img src={sc.url} alt="" loading="lazy" /> : <span className="ph" />}
              <span>{sc.description}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>5. Story planning and performance</h2>
        <label>
          Cast (used only when no tag reader is connected)
          <input type="text" value={cast} onChange={(e) => setCast(e.target.value)} />
        </label>
        <label className="inline">
          <input type="checkbox" checked={useClaude} onChange={(e) => setUseClaude(e.target.checked)} /> Use Claude
          (unchecked uses the five placeholder questions)
        </label>
        <div className="row">
          <button onClick={runPlanning} disabled={running}>Start</button>
          <button onClick={stopPlanning} disabled={!running}>Stop</button>
        </div>
        {awaitingTyped && (
          <form
            className="typed-answer"
            onSubmit={(e) => {
              e.preventDefault();
              if (typedText.trim()) sendTyped(typedText);
            }}
          >
            <label htmlFor="typedAnswer">What did the child say?</label>
            <textarea
              id="typedAnswer"
              rows={3}
              autoFocus
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (typedText.trim()) sendTyped(typedText);
                }
              }}
              placeholder="Type their answer, then press Enter"
            />
            <div className="row">
              <button type="submit" disabled={!typedText.trim()}>Send answer</button>
              <button type="button" onClick={() => sendTyped("")}>No answer</button>
            </div>
            <p className="hint">“No answer” moves to an easier question, the same as silence would.</p>
          </form>
        )}
        <ol className="log">
          {log.map((l, i) => (
            <li key={i} className={l.who}>
              <span className="time">{l.time}</span> <strong>{l.who}:</strong>{" "}
              {l.step !== undefined && <em>[step {l.step}] </em>}
              <pre>{l.text}</pre>
            </li>
          ))}
        </ol>
      </section>

      {outline && (
        <section>
          <h2>6. Outline: {outline.title}</h2>
          <ol>
            {outline.scenes.map((s, i) => (
              <li key={i} className="outline-scene">
                {s.url && <img src={s.url} alt="" />}
                <div>
                  <code>{s.description}</code>
                  <p>{s.prompt}</p>
                  <button onClick={() => speak(s.prompt)}>Speak</button>{" "}
                  <button onClick={() => showScene(s)}>Project</button>
                </div>
              </li>
            ))}
          </ol>
          <button onClick={replayPerformance} disabled={running}>Run performance again</button>
          <p><strong>Parent summary:</strong> {outline.summary}</p>
          {outline.filledIn?.length > 0 && (
            <p><strong>Filled in by the system:</strong> {outline.filledIn.join("; ")}</p>
          )}
        </section>
      )}
    </main>
    </>
  );
}
