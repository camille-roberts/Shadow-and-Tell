/* global process */
// Small local server that holds the Claude API key and makes the Claude calls.
// The browser talks to this server at /api/..., never to Claude directly,
// so the key stays out of the browser.

import "dotenv/config";
import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STORY_SYSTEM, OUTLINE_SYSTEM, SAFETY_SYSTEM } from "./prompts.js";

// ---------- scene library ----------
// Every image in the "settings" folder becomes a scene. The file name is the
// description Claude reads, so "forest_at_night.webp" becomes "forest at night".
// The folder is re-read on every request, so new images work without a restart.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SETTINGS_DIRS = [path.join(ROOT, "settings"), path.join(ROOT, "public", "settings")];
const IMAGE_EXT = /\.(webp|png|jpe?g|gif|avif)$/i;
const fallbackScenes = JSON.parse(readFileSync(path.join(ROOT, "shared", "scenes.json")));

function settingsDir() {
  return SETTINGS_DIRS.find((d) => existsSync(d)) ?? null;
}

function loadScenes() {
  const dir = settingsDir();
  const files = dir ? readdirSync(dir).filter((f) => IMAGE_EXT.test(f)).sort() : [];
  if (files.length) {
    return files.map((file) => {
      const id = file.replace(IMAGE_EXT, "");
      const description = id.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
      return { id, description, url: `/settings/${encodeURIComponent(file)}` };
    });
  }
  // No images yet: use the placeholder list (shown as colored cards).
  return fallbackScenes.map((s) => ({
    id: s.id,
    description: `${s.location}, ${s.mood}, ${s.theme}`,
    url: null,
  }));
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("\nMissing ANTHROPIC_API_KEY. Add it to the .env file in the project folder.\n");
  process.exit(1);
}

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from .env
const STORY_MODEL = process.env.STORY_MODEL || "claude-sonnet-5-5";
const SAFETY_MODEL = process.env.SAFETY_MODEL || "claude-haiku-5-5";
const MAX_TRIES = 3;

const app = express();
app.use(express.json());
app.use("/settings", (req, res, next) => {
  const dir = settingsDir();
  return dir ? express.static(dir)(req, res, next) : next();
});

// ---------- helpers ----------

class BadReply extends Error {}

async function askClaude(model, system, userText, maxTokens = 1500) {
  const msg = await client.messages.create({
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: userText }],
  });
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    return parseJson(text);
  } catch {
    // Print what actually came back so it's easy to see what went wrong.
    console.log("\n--- Reply was not usable JSON ---");
    console.log("Model:", model, "| stop_reason:", msg.stop_reason);
    console.log("Block types:", msg.content.map((b) => b.type).join(", ") || "(none)");
    console.log("Text:", text.slice(0, 500) || "(empty)");
    console.log("---------------------------------\n");
    throw new BadReply("Reply was not usable JSON");
  }
}

function parseJson(text) {
  const cleaned = text.replace(/```(?:json)?/gi, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON in reply");
  return JSON.parse(cleaned.slice(start, end + 1));
}

// Runs fn up to MAX_TRIES times, retrying when a reply is unusable.
async function retry(fn) {
  for (let i = 0; i < MAX_TRIES; i++) {
    try {
      const result = await fn();
      if (result) return result;
    } catch (err) {
      if (!(err instanceof BadReply)) throw err;
    }
  }
  return null;
}

// Second Claude call: the safety check (stands in for the trained checker, NFR2).
// If the checker's reply can't be read, treat it as a fail so nothing unchecked gets through.
async function safetyCheck(textToCheck, context) {
  const result = await retry(() =>
    askClaude(
      SAFETY_MODEL,
      SAFETY_SYSTEM,
      `Story context so far:\n${context}\n\nText to review:\n${textToCheck}`,
      600
    )
  );
  return result ?? { pass: false, reason: "Safety check reply was unreadable" };
}

const shortEnough = (s, words) => typeof s === "string" && s.trim().split(/\s+/).length <= words;

// Code checks on a question set (format and length).
function validQuestion(q) {
  return (
    q &&
    typeof q.stage === "string" &&
    shortEnough(q.open, 20) &&
    Array.isArray(q.followUps) &&
    q.followUps.length === 3 &&
    q.followUps.every((f) => shortEnough(f, 20)) &&
    shortEnough(q.yesNo, 16) &&
    typeof q.done === "boolean"
  );
}

// Code checks on an outline (scene IDs must exist in the library).
// An unknown ID is swapped for the first scene in the library and logged.
function cleanOutline(o, library) {
  if (!o || !Array.isArray(o.scenes) || o.scenes.length === 0) return null;
  const byId = new Map(library.map((s) => [s.id, s]));
  o.scenes = o.scenes
    .filter((s) => shortEnough(s.prompt, 60))
    .map((s) => {
      let scene = byId.get(s.sceneId);
      if (!scene) {
        console.log(`Unknown scene "${s.sceneId}", using default "${library[0].id}"`);
        scene = library[0];
      }
      return { sceneId: scene.id, url: scene.url, description: scene.description, prompt: s.prompt };
    });
  return o.scenes.length ? o : null;
}

function describeSession({ cast, history }) {
  const lines = history.map(
    (h) => `[${h.stage}] Q: ${h.question}\nChild: ${h.answer ?? "(no answer)"}`
  );
  return `Cast on stage: ${cast.join(", ")}\n\n${lines.join("\n\n") || "(no questions asked yet)"}`;
}

function sendError(res, err) {
  console.error(err.message);
  const message =
    err.status === 401
      ? "Claude API key was not accepted. Check the .env file."
      : err.status === 404
        ? "Model not found. Check STORY_MODEL and SAFETY_MODEL in .env."
        : err.message;
  res.status(500).json({ error: message });
}

// ---------- routes ----------

// Next question, with all its fallback versions.
app.post("/api/question", async (req, res) => {
  const { cast = [], history = [] } = req.body;
  const context = describeSession({ cast, history });
  try {
    const q = await retry(async () => {
      const q = await askClaude(
        STORY_MODEL,
        STORY_SYSTEM,
        `${context}\n\nQuestions asked so far: ${history.length}. Write the next question.`
      );
      if (!validQuestion(q)) {
        console.log("Failed code check, regenerating:", JSON.stringify(q).slice(0, 300));
        return null;
      }
      if (q.done) return q;
      const check = await safetyCheck([q.open, ...q.followUps, q.yesNo].join("\n"), context);
      if (!check.pass) {
        console.log("Failed safety check, regenerating:", check.reason);
        return null;
      }
      return q;
    });
    if (q) res.json(q);
    else res.status(502).json({ error: "Could not get a usable question after 3 tries. See Terminal." });
  } catch (err) {
    sendError(res, err);
  }
});

// Story outline with a scene for each part.
app.post("/api/outline", async (req, res) => {
  const { cast = [], history = [], fillIn = false } = req.body;
  const context = describeSession({ cast, history });
  const library = loadScenes();
  const sceneList = library.map((sc) => `${sc.id}: ${sc.description}`).join("\n");
  try {
    const outline = await retry(async () => {
      const raw = await askClaude(
        STORY_MODEL,
        OUTLINE_SYSTEM,
        `${context}\n\nfillIn: ${fillIn}\n\nScene list (ID: description):\n${sceneList}`,
        2000
      );
      const o = cleanOutline(raw, library);
      if (!o) {
        console.log("Outline failed code check, regenerating");
        return null;
      }
      // Each scene should end with a short "Show us..." cue. A missing cue is only noted,
      // never a reason to throw the outline away.
      o.scenes
        .filter((sc) => !/\bshow (us|me)\b/i.test(sc.prompt))
        .forEach((sc) => console.log("Note: scene has no acting cue:", sc.prompt));
      const check = await safetyCheck(o.scenes.map((sc) => sc.prompt).join("\n"), context);
      if (!check.pass) {
        console.log("Outline failed safety check, regenerating:", check.reason);
        return null;
      }
      return o;
    });
    if (outline) res.json(outline);
    else res.status(502).json({ error: "Could not get a usable outline after 3 tries. See Terminal." });
  } catch (err) {
    sendError(res, err);
  }
});

app.get("/api/scenes", (_req, res) => res.json({ folder: settingsDir(), scenes: loadScenes() }));

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`Claude server running on http://localhost:${PORT} (story: ${STORY_MODEL}, safety: ${SAFETY_MODEL})`);
  const dir = settingsDir();
  const count = loadScenes().filter((sc) => sc.url).length;
  console.log(dir ? `Scene images: ${count} found in ${dir}` : "No settings folder found. Using placeholder scenes.");
});
