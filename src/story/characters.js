// Registered puppets: each RFID tag UID is linked to a character (FR12).
// { name, kind, look, added } per tag. Stored on this laptop only.

const KEY = "shadowTellCharacters";

export function loadCharacters() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

function saveAll(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // storage unavailable
  }
}

export function getCharacterName(uid) {
  return loadCharacters()[uid]?.name ?? null;
}

export function setCharacter(uid, name, { kind = "", look = "" } = {}) {
  const all = loadCharacters();
  const before = all[uid] ?? {};
  all[uid] = {
    ...before,
    name: name.trim(),
    kind: kind.trim() || before.kind || "",
    look: look.trim() || before.look || "",
    added: before.added ?? new Date().toISOString(),
  };
  saveAll(all);
}

export function removeCharacter(uid) {
  const all = loadCharacters();
  delete all[uid];
  saveAll(all);
}

// What Claude is told about each puppet: "Pip (an owl; small, with big round eyes)".
// The kind and look come from the parent page and help the questions fit the puppet.
export function describeForClaude(name) {
  const c = Object.values(loadCharacters()).find((x) => x.name === name);
  if (!c) return name;
  const details = [c.kind && `a ${c.kind}`, c.look].filter(Boolean).join("; ");
  return details ? `${name} (${details})` : name;
}
