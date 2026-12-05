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

const TOTAL_BUDGET_MS = 95_000;
const OFFLINE_RESERVE_MS = 5_000;
const MAX_DETAIL_CHARS = 220;
const STATUS_CACHE_MS = 60_000;
const STATUS_MAX_WAIT_MS = 4_000;
const SNAPSHOT_URL = "data/watch-snapshot.json";

const remainingMs = (deadline) => Math.max(0, deadline - Date.now());

// Server trace lines can be long; show the first sentence (<= 220 chars) and keep the rest out of the UI.
function splitDetail(text) {
  const full = String(text == null ? "" : text);
  if (full.length <= MAX_DETAIL_CHARS) return { detail: full };
  const sentence = full.match(/^[\s\S]*?[.!?](?=\s|$)/);
  let detail = sentence ? sentence[0].trim() : full.trim();
  if (detail.length > MAX_DETAIL_CHARS) detail = detail.slice(0, MAX_DETAIL_CHARS);
  return { detail, fullDetail: full };
}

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

let statusCacheAt = 0;
let statusCacheValue = { engine: "offline" };
let statusInflight = null;

export async function agentStatus(timeoutMs = 10000) {
  // Serve cached status for 60 s so the static site does not re-probe api/health on every call.
  if (statusCacheAt && Date.now() - statusCacheAt < STATUS_CACHE_MS) return statusCacheValue;

  if (!statusInflight) {
    const budget = Math.min(STATUS_MAX_WAIT_MS, Math.max(1000, Number(timeoutMs) || STATUS_MAX_WAIT_MS));
    statusInflight = (async () => {
      try {
        const data = await getJson("api/health", {}, budget);
        return { engine: data && data.engine === "qoder" ? "qoder" : "offline" };
      } catch {
        return { engine: "offline" };
      }
    })()
      .then((value) => {
        statusCacheValue = value;
        statusCacheAt = Date.now();
        return value;
      })
      .finally(() => {
        statusInflight = null;
      });
  }
  return statusInflight;
}

export async function runAgent(text, options = {}) {
  const step = typeof options.onStep === "function" ? options.onStep : noop;
  const today = options.today || todayLocal();
  const input = String(text || "");
  const deadline = Date.now() + TOTAL_BUDGET_MS;

  const statusBudget = Math.min(10000, Math.max(1000, remainingMs(deadline) - OFFLINE_RESERVE_MS));
  const status = await agentStatus(statusBudget);
  if (status.engine === "qoder" && remainingMs(deadline) > OFFLINE_RESERVE_MS) {
    const live = await runLive(input, today, step, deadline);
    if (live.result) return live.result;
    return runOffline(input, today, step, live.fallbackReason);
  }
  return runOffline(input, today, step, "Live agent unavailable, used offline extractor");
}

async function runLive(text, today, step, deadline) {
  // Leave room for the offline extractor so a slow Qoder call still falls back under the 95 s budget.
  const timeoutMs = Math.max(1000, Math.min(90000, remainingMs(deadline) - OFFLINE_RESERVE_MS));
  const request = getJson(
    "api/agent",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, today }),
    },
    timeoutMs,
  );
  request.catch(() => {});

  for (let i = 0; i < STEP_NAMES.length; i++) {
    step({ index: i, name: STEP_NAMES[i], status: "running" });
    await wait(600);
  }

  let data;
  try {
    data = await request;
  } catch (err) {
    const timedOut = err && (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      result: null,
      fallbackReason: timedOut ? "Live agent timed out, used offline extractor" : "Live agent unreachable, used offline extractor",
    };
  }
  if (!data || !Array.isArray(data.items)) {
    return { result: null, fallbackReason: "Live agent returned no items, used offline extractor" };
  }

  const trace = Array.isArray(data.trace) ? data.trace : [];
  for (let i = 0; i < STEP_NAMES.length; i++) {
    const { detail, fullDetail } = splitDetail(trace[i] || OFFLINE_TRACE[i]);
    const update = { index: i, name: STEP_NAMES[i], status: "done", detail };
    if (fullDetail !== undefined) update.fullDetail = fullDetail;
    step(update);
    await wait(120);
  }
  return { result: { engine: "qoder", items: data.items }, fallbackReason: "" };
}

async function runOffline(text, today, step, fallbackReason = "") {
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
  const lastStep = STEP_NAMES.length - 1;

  for (let i = 0; i < STEP_NAMES.length; i++) {
    step({ index: i, name: STEP_NAMES[i], status: "running" });
    await wait(350);
    let detail = String(trace[i] || OFFLINE_TRACE[i]);
    if (i === lastStep && fallbackReason) detail = `${detail} (${fallbackReason})`;
    step({
      index: i,
      name: STEP_NAMES[i],
      status: "done",
      detail,
    });
  }

  const final = {
    engine: "offline",
    items: result && Array.isArray(result.items) ? result.items : [],
  };
  if (fallbackReason) final.fallbackReason = fallbackReason;
  return final;
}

export async function fetchWatch() {
  try {
    const data = await getJson("api/watch", {}, 15000);
    if (Array.isArray(data)) return data;
  } catch {}

  // Static hosting (e.g. GitHub Pages) has no API; serve the committed snapshot instead.
  try {
    const snapshot = await getJson(SNAPSHOT_URL, {}, 8000);
    const items = Array.isArray(snapshot) ? snapshot : Array.isArray(snapshot?.items) ? snapshot.items : null;
    if (!items) return [];
    return items.map((item) =>
      item && typeof item === "object" && item.tag
        ? item
        : { ...(item && typeof item === "object" ? item : {}), tag: "Snapshot" },
    );
  } catch {
    return [];
  }
}
