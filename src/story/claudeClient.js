// Browser side: talks to the local server, which talks to Claude.

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed: ${res.status}`);
  return data;
}

// Returns { stage, open, followUps, yesNo, done }
export const getNextQuestion = (cast, history) => post("/api/question", { cast, history });

// Returns { title, scenes: [{ sceneId, prompt }], summary, filledIn }
export const getOutline = (cast, history, fillIn) => post("/api/outline", { cast, history, fillIn });
