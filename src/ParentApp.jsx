/* eslint-disable react/prop-types, react/no-unescaped-entities -- this project does not use PropTypes */
// Parent page (Section 4.2): story library, character registration, settings.
// Uses the same saved stories, puppets and tag reader as the device page.
// Home is the hand-drawn reading room; the Story library page holds the shelves of
// story spines that fill in as stories are finished. A story opens like a book.

import { useEffect, useState } from "react";
import { loadStories, deleteStory, deleteAllStories } from "./story/storyLibrary.js";
import { setCharacter, removeCharacter } from "./story/characters.js";
import { HELP_LEVELS } from "./story/parentSettings.js";
import { serialSupported } from "./input/serial.js";
import roomImage from "./assets/reading-room.jpg";
import "./parent.css";

// Spine colors taken from the colored drawing.
const SPINE_COLORS = ["#A9482A", "#6E3F82", "#9A6420", "#8E3527", "#B5562C", "#7A4F24", "#9E3B2A"];

// Click areas on the drawing, in percent of the picture: [left, top, width, height].
const SPOTS = [
  { go: "library", label: "Story library", box: [19, 5, 36, 70] },
  { go: "library", label: "Story library", box: [77, 6, 19, 19] },
  { go: "chars", label: "Register new characters", box: [68, 29, 27, 49] },
  { go: "newest", label: "Newest story", box: [24, 76, 14, 19] },
  { go: "settings", label: "Settings", box: [70, 80, 21, 15] },
];
const SPINE_HEIGHTS = [138, 122, 146, 128, 140, 116, 132, 148, 124, 136];
const PALE = ["#ECE4D6", "#E6DECF", "#EFE8DC", "#E3DBCE"];
const PER_SHELF = 18;

const shortDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const plural = (n, word) => `${n} ${n === 1 ? word : word === "story" ? "stories" : `${word}s`}`;

// "What your child did": plain descriptions, no praise or scores.
function didLines(story) {
  const a = story.answers ?? { voice: story.childSaid?.length ?? 0, button: story.childChose?.length ?? 0, withHelp: 0 };
  const lines = [];
  if (a.voice && a.button) lines.push(`Answered ${plural(a.voice, "question")} out loud and ${a.button} with the buttons.`);
  else if (a.voice) lines.push(`Answered ${plural(a.voice, "question")} out loud.`);
  else if (a.button) lines.push(`Answered ${plural(a.button, "question")} with the buttons.`);
  if (a.withHelp) lines.push(`Answered ${plural(a.withHelp, "question")} with a grown-up's help.`);
  (story.childChose ?? []).forEach((c) => lines.push(`Chose: ${c}`));
  return lines;
}

export default function ParentApp({ stageInfo, characters, onCharactersChange, settings, setSettings, usbReader, onConnect }) {
  const [view, setView] = useState("home");
  const [stories, setStories] = useState(() => [...loadStories()].reverse()); // oldest first
  const [openId, setOpenId] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const go = (v) => {
    setView(v);
    setConfirmDelete(false);
    if (v === "home" || v === "library") setStories([...loadStories()].reverse());
  };
  const openStory = (id) => {
    setOpenId(id);
    setView("story");
  };

  const colorOf = (story) => SPINE_COLORS[stories.indexOf(story) % SPINE_COLORS.length];
  const newest = stories[stories.length - 1];

  // Shelves fill from the bottom, oldest story first, like a real shelf.
  const shelfCount = Math.max(4, Math.ceil((stories.length + 1) / PER_SHELF));
  const shelves = [];
  for (let r = 0; r < shelfCount; r++) {
    const slots = [];
    for (let c = 0; c < PER_SHELF; c++) {
      const i = r * PER_SHELF + c;
      slots.push({ i, story: stories[i], h: SPINE_HEIGHTS[(i * 3 + r) % SPINE_HEIGHTS.length] });
    }
    shelves.push(slots);
  }
  shelves.reverse();

  const story = stories.find((s) => s.id === openId) ?? newest;

  // Tags sitting on a reader that are not registered yet.
  // A tapped puppet that isn't registered yet stays on screen after it's lifted off the
  // reader, until it's added or cancelled, so there's time to type its name.
  const [pending, setPending] = useState([]);
  const onReader = Object.values(stageInfo.slots ?? {});
  const onReaderKey = onReader.join(",");
  useEffect(() => {
    const fresh = onReaderKey.split(",").filter((uid) => uid && !characters[uid]);
    if (fresh.length) setPending((p) => [...p, ...fresh.filter((uid) => !p.includes(uid))]);
  }, [onReaderKey, characters]);
  const newTags = pending.filter((uid) => !characters[uid]);
  const dropPending = (uid) => setPending((p) => p.filter((u) => u !== uid));
  const readerReady = stageInfo.connected || usbReader;
  const draft = (uid) => drafts[uid] ?? { name: "", kind: "", look: "" };
  const setDraft = (uid, field, value) => setDrafts((d) => ({ ...d, [uid]: { ...draft(uid), [field]: value } }));

  function saveCharacter(uid) {
    const d = draft(uid);
    if (!d.name.trim()) return;
    setCharacter(uid, d.name, { kind: d.kind, look: d.look });
    setDrafts((all) => ({ ...all, [uid]: undefined }));
    dropPending(uid);
    onCharactersChange();
  }

  function forgetCharacter(uid) {
    removeCharacter(uid);
    onCharactersChange();
  }

  return (
    <div className="parent">
      <header className="p-header">
        <div className="p-logo">
          Shadow &amp; Tell <span>for grown-ups</span>
        </div>
        <nav aria-label="Parent page">
          <button className="p-nav" aria-current={view === "home"} onClick={() => go("home")}>Reading room</button>
          <button className="p-nav" aria-current={view === "library" || view === "story"} onClick={() => go("library")}>Story library</button>
          <button className="p-nav" aria-current={view === "chars"} onClick={() => go("chars")}>Characters</button>
          <button className="p-nav" aria-current={view === "settings"} onClick={() => go("settings")}>Settings</button>
        </nav>
      </header>

      {view === "home" && (
        <div className="p-home">
          <div className="p-drawing">
            <img src={roomImage} alt="A cozy reading room with a tall bookshelf, a lamp, a bear reading in an armchair, a stack of books and a notebook" />
            {SPOTS.map((spot, i) => (
              <button
                key={i}
                className="p-spot"
                aria-label={spot.label}
                title={spot.label}
                disabled={spot.go === "newest" && !newest}
                style={{ left: `${spot.box[0]}%`, top: `${spot.box[1]}%`, width: `${spot.box[2]}%`, height: `${spot.box[3]}%` }}
                onClick={() => (spot.go === "newest" ? openStory(newest.id) : go(spot.go))}
              >
                <span className="p-tip" aria-hidden="true">{spot.label}</span>
              </button>
            ))}
          </div>
          <p className="p-hint">Tap the bookshelf for stories, the bear to add a puppet, the tea table for the newest story, or the notebook for settings.</p>
        </div>
      )}

      {view === "library" && (
        <div className="p-page">
          <div className="p-library-head">
            <h1 className="p-title">Story library</h1>
            <span className="p-muted">
              {stories.length === 0
                ? "No stories yet. Each finished story becomes a book on the bottom shelf."
                : `${plural(stories.length, "story")} so far. Tap a book to open it. Pale books fill in as new stories are made.`}
            </span>
          </div>
          <div className="p-case">
            {shelves.map((slots, r) => (
              <div className="p-shelf" key={r}>
                {slots.map(({ i, story: st, h }) =>
                  st ? (
                    <button
                      key={i}
                      className="p-spine"
                      style={{ height: h, background: colorOf(st) }}
                      aria-label={`${st.title}, ${shortDate(st.date)}`}
                      onClick={() => openStory(st.id)}
                    >
                      {st.title.length > 16 ? `${st.title.slice(0, 15)}…` : st.title}
                    </button>
                  ) : (
                    <span key={i} aria-hidden="true" className="p-spine-empty" style={{ height: h, background: PALE[i % PALE.length] }} />
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {view === "story" && story && (
        <div className="p-reader">
          <div className="p-row">
            <button className="p-btn" onClick={() => go("library")}>Back to the library</button>
          </div>
          {/* key makes the cover swing open again each time a different story is opened */}
          <article className="p-openbook" key={story.id} aria-label={story.title}>
            <div className="p-leaf left">
              <div>
                <h1 className="p-title">{story.title}</h1>
                <p className="p-muted">
                  {new Date(story.date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
                  {story.cast?.length > 0 && ` · Cast: ${story.cast.join(", ")}`}
                </p>
              </div>
              <div>
                <h2>What happened</h2>
                <p>{story.summary}</p>
              </div>
              {settings.words && story.childSaid?.length > 0 && (
                <div>
                  <h2>In your child's words</h2>
                  <ul>{story.childSaid.map((line, i) => <li key={i}>“{line}”</li>)}</ul>
                </div>
              )}
              <p className="p-folio" aria-hidden="true">1</p>
            </div>
            <div className="p-leaf right">
              {didLines(story).length > 0 && (
                <div>
                  <h2>What your child did</h2>
                  <ul>{didLines(story).map((line, i) => <li key={i}>{line}</li>)}</ul>
                </div>
              )}
              {story.scenes?.length > 0 && (
                <div>
                  <h2>Scenes</h2>
                  <ol>{story.scenes.map((sc, i) => <li key={i}>{sc.prompt}</li>)}</ol>
                </div>
              )}
              {story.filledIn?.length > 0 && <p className="p-note">Filled in by the device: {story.filledIn.join("; ")}</p>}
              <p className="p-folio" aria-hidden="true">2</p>
            </div>
            <div className="p-flap" aria-hidden="true">
              <div className="front" style={{ background: colorOf(story) }}>
                {story.title}
                <small>{shortDate(story.date)}</small>
              </div>
              <div className="back" />
            </div>
          </article>
          <div className="p-row">
            <button
              className="p-btn"
              onClick={() => {
                deleteStory(story.id);
                go("library");
              }}
            >
              Delete this story
            </button>
          </div>
        </div>
      )}

      {view === "chars" && (
        <div className="p-page p-two">
          <div className="p-col">
            <h1 className="p-title">Add a new character</h1>
            <p className="p-muted">
              Tap the new puppet's base on the reader. Once the device finds its tag, you can lift the puppet off and fill in its details.
            </p>
            {!readerReady && (
              <div className="p-note">
                <p>No tag reader is connected.</p>
                {serialSupported() && <button className="p-btn" onClick={onConnect}>Connect the stage</button>}
                <p className="p-muted">Using a USB tag reader? Turn it on in Device controls, section 3.</p>
              </div>
            )}
            {readerReady && newTags.length === 0 && <p className="p-dashed">Waiting for a new puppet…</p>}
            {newTags.map((uid) => (
              <form
                key={uid}
                className="p-col"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveCharacter(uid);
                }}
              >
                <p className="p-dashed">New puppet found: tag {uid}{!onReader.includes(uid) && " (lifted off, still saved here)"}</p>
                <label className="p-field">
                  Name
                  <input type="text" value={draft(uid).name} onChange={(e) => setDraft(uid, "name", e.target.value)} placeholder="Pip" />
                </label>
                <label className="p-field">
                  What kind of animal or character
                  <input type="text" value={draft(uid).kind} onChange={(e) => setDraft(uid, "kind", e.target.value)} placeholder="Owl" />
                </label>
                <label className="p-field">
                  What it looks like (helps the questions)
                  <input type="text" value={draft(uid).look} onChange={(e) => setDraft(uid, "look", e.target.value)} placeholder="Small, with big round eyes" />
                </label>
                <div className="p-row">
                  <button className="p-btn dark" type="submit">Add character</button>
                  <button
                    className="p-btn"
                    type="button"
                    onClick={() => {
                      setDrafts((all) => ({ ...all, [uid]: undefined }));
                      dropPending(uid);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ))}
          </div>
          <div className="p-col">
            <h2>Characters ({Object.keys(characters).length})</h2>
            {Object.keys(characters).length === 0 && <p className="p-muted">No puppets registered yet.</p>}
            <ul className="p-chars">
              {Object.entries(characters).map(([uid, c]) => (
                <li key={uid}>
                  <span>
                    <strong>{c.name}</strong> <span className="p-muted">{[c.kind, c.look].filter(Boolean).join(", ")}</span>
                  </span>
                  <span className="p-row">
                    {stageInfo.slots && Object.values(stageInfo.slots).includes(uid) && <span className="p-muted">on the stage</span>}
                    <button className="p-btn small" onClick={() => forgetCharacter(uid)} aria-label={`Remove ${c.name}`}>Remove</button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {view === "settings" && (
        <div className="p-page p-settings">
          <h1 className="p-title">Settings</h1>
          <div className="p-col">
            <h2>How much the device helps</h2>
            <div role="group" aria-label="How much the device helps" className="p-row">
              {Object.entries(HELP_LEVELS).map(([id, h]) => (
                <button
                  key={id}
                  className={`p-btn${settings.help === id ? " dark" : ""}`}
                  aria-pressed={settings.help === id}
                  onClick={() => setSettings({ ...settings, help: id })}
                >
                  {h.label}
                </button>
              ))}
            </div>
            <p className="p-muted">{HELP_LEVELS[settings.help].text}</p>
          </div>
          <div className="p-col">
            <label className="p-field narrow">
              Time for story planning
              <select value={settings.minutes} onChange={(e) => setSettings({ ...settings, minutes: Number(e.target.value) })}>
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={20}>20 minutes</option>
              </select>
            </label>
            <p className="p-muted">When time is up, the device stops asking and fills in the rest of the story.</p>
          </div>
          <div className="p-col">
            <label className="p-check">
              <input type="checkbox" checked={settings.words} onChange={(e) => setSettings({ ...settings, words: e.target.checked })} />
              Save my child's own words with each story
            </label>
            <p className="p-muted">Stories, words and puppets are saved on this laptop only.</p>
          </div>
          <div className="p-row">
            {!confirmDelete ? (
              <button className="p-btn" onClick={() => setConfirmDelete(true)} disabled={stories.length === 0}>Delete all stories</button>
            ) : (
              <>
                <span>Delete all {plural(stories.length, "story")}? This cannot be undone.</span>
                <button
                  className="p-btn dark"
                  onClick={() => {
                    deleteAllStories();
                    setStories([]);
                    setConfirmDelete(false);
                  }}
                >
                  Yes, delete
                </button>
                <button className="p-btn" onClick={() => setConfirmDelete(false)}>Cancel</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
