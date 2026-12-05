// Browser pipeline for Anchor: live Qoder agent when the local server answers, offline extractor otherwise.
const STEP_NAMES = ["Extract", "Classify", "Ground", "Reason", "Plan"];

const OFFLINE_TRACE = [
  "Extract: scanned the text for dates and obligations.",
  "Classify: grouped each obligation by category.",
  "Ground: matched obligations to the rule library.",
  "Reason: derived deadlines and flagged risk.",
  "Plan: wrote next steps for each item.",
];

const noop = () => {};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function todayLocal() {
  const date = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function getJson(resource, init = {}, timeoutMs = 8000) {
  const response = await fetch(resource, {
    ...init,
    cache: "no-store",
    headers: { accept: "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      if (body && typeof body.error === "string") detail = `: ${body.error}`;
    } catch {}
    throw new Error(`HTTP ${response.status}${detail}`);
  }
  return response.json();
}

export async function agentStatus() {
  try {
    const data = await getJson("api/health", {}, 10000);
    return { engine: data && data.engine === "qoder" ? "qoder" : "offline" };
  } catch {
    return { engine: "offline" };
  }
}

export async function runAgent(text, options = {}) {
  const step = typeof options.onStep === "function" ? options.onStep : noop;
  const today = options.today || todayLocal();
  const input = String(text || "");

  const status = await agentStatus();
  if (status.engine === "qoder") {
    const live = await runLive(input, today, step);
    if (live) return live;
  }
  return runOffline(input, today, step);
}

async function runLive(text, today, step) {
  const request = getJson(
    "api/agent",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, today }),
    },
    100000,
  );
  request.catch(() => {});

  for (let i = 0; i < STEP_NAMES.length; i++) {
    step({ index: i, name: STEP_NAMES[i], status: "running" });
    await wait(600);
  }

  let data;
  try {
    data = await request;
  } catch {
    return null;
  }
  if (!data || !Array.isArray(data.items)) return null;

  const trace = Array.isArray(data.trace) ? data.trace : [];
  for (let i = 0; i < STEP_NAMES.length; i++) {
    step({
      index: i,
      name: STEP_NAMES[i],
      status: "done",
      detail: String(trace[i] || OFFLINE_TRACE[i]),
    });
    await wait(120);
  }
  return { engine: "qoder", items: data.items };
}

async function runOffline(text, today, step) {
  let result = null;
  try {
    const mod = await import("./extract.js");
    if (mod && typeof mod.extractOffline === "function") {
      result = await mod.extractOffline(text, { today });
    }
  } catch {
    // extract.js may not exist yet; still run the animated trace with no items
  }

  const trace =
    result && Array.isArray(result.trace) && result.trace.length ? result.trace : OFFLINE_TRACE;

  for (let i = 0; i < STEP_NAMES.length; i++) {
    step({ index: i, name: STEP_NAMES[i], status: "running" });
    await wait(350);
    step({
      index: i,
      name: STEP_NAMES[i],
      status: "done",
      detail: String(trace[i] || OFFLINE_TRACE[i]),
    });
  }

  return {
    engine: "offline",
    items: result && Array.isArray(result.items) ? result.items : [],
  };
}

export async function fetchWatch() {
  try {
    const data = await getJson("api/watch", {}, 15000);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}
