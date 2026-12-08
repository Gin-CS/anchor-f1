// Browser pipeline for Anchor: live Qoder agent when the local server answers, offline extractor otherwise.
import { answerOffline, sanitizeAskResult } from "./ask-offline.js";
import { findRecorded, recordedMeta } from "./replay.js";

const STEP_NAMES = ["Extract", "Classify", "Ground", "Reason", "Plan"];

const OFFLINE_TRACE = [
  "Extract: scanned the text for dates and obligations.",
  "Classify: grouped each obligation by category.",
  "Ground: matched obligations to the rule library.",
  "Reason: derived deadlines and flagged risk.",
  "Plan: wrote next steps for each item.",
];

// Trace note when there is no live server at all. A live call that actually failed keeps its own reason instead.
export const OFFLINE_NOTE = "Ran offline in your browser.";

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
  // Cut at a word boundary, so no half word (or half rule id like "cpt-timi") reaches the screen.
  if (detail.length > MAX_DETAIL_CHARS) detail = `${detail.slice(0, MAX_DETAIL_CHARS).replace(/\s+\S*$/, "").replace(/[\s,;:]+$/, "")}…`;
  return { detail, fullDetail: full };
}

function todayLocal() {
  const date = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// The public demo is static hosting with no API server: skip the calls instead of logging failed requests.
// `?static` in the URL previews that public build on any host (it never calls the API).
export const STATIC_PREVIEW = typeof location !== "undefined" && /[?&]static(?:[=&]|$)/.test(location.search || "");
export const NO_SERVER = (typeof location !== "undefined" && /\.github\.io$/i.test(location.hostname)) || STATIC_PREVIEW;

// Request bodies, built in one place so a recorded run is looked up with exactly the body the live call would send.
export const agentRequestBody = (text, today) => ({ text, today });
export function askRequestBody(question, today, profile, items) {
  return {
    question: String(question || "").trim().slice(0, 500),
    today,
    profile: profile || {},
    items: (Array.isArray(items) ? items : []).slice(0, ASK_MAX_ITEMS).map(({ id, title, date, ruleId, amount }) => ({ id, title, date, ...(ruleId ? { ruleId } : {}), ...(amount ? { amount } : {}) })),
  };
}

// On the static site, only a built-in demo request has a recorded live run; null means "run offline as before".
async function recordedFor(path, body) {
  if (!NO_SERVER) return null;
  try {
    return await findRecorded(path, body);
  } catch {
    return null;
  }
}

async function getJson(resource, init = {}, timeoutMs = 8000) {
  if (NO_SERVER && String(resource).startsWith("api/")) throw new Error("No API server on static hosting");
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

  const recorded = await recordedFor("api/agent", agentRequestBody(input, today));
  if (recorded) return replayAgent(recorded, step);

  const statusBudget = Math.min(10000, Math.max(1000, remainingMs(deadline) - OFFLINE_RESERVE_MS));
  const status = await agentStatus(statusBudget);
  if (status.engine === "qoder" && remainingMs(deadline) > OFFLINE_RESERVE_MS) {
    const live = await runLive(input, today, step, deadline);
    if (live.result) return live.result;
    return runOffline(input, today, step, live.fallbackReason);
  }
  // No live server here (the public static build, or Qoder is not set up): nothing failed, so say where it ran.
  return runOffline(input, today, step, "", OFFLINE_NOTE);
}

async function runLive(text, today, step, deadline) {
  // Leave room for the offline extractor so a slow Qoder call still falls back under the 95 s budget.
  const timeoutMs = Math.max(1000, Math.min(90000, remainingMs(deadline) - OFFLINE_RESERVE_MS));
  const request = getJson(
    "api/agent",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(agentRequestBody(text, today)),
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
  return { result: await finishLive(data, step), fallbackReason: "" };
}

// Shows the agent's own trace, one step at a time, and returns the result the way the live path does.
async function finishLive(data, step) {
  const trace = Array.isArray(data.trace) ? data.trace : [];
  for (let i = 0; i < STEP_NAMES.length; i++) {
    const { detail, fullDetail } = splitDetail(trace[i] || OFFLINE_TRACE[i]);
    const update = { index: i, name: STEP_NAMES[i], status: "done", detail };
    if (fullDetail !== undefined) update.fullDetail = fullDetail;
    step(update);
    await wait(120);
  }
  return { engine: "qoder", items: data.items };
}

// A recorded live run of a built-in sample: same step animation (about 2.5 s), the recorded trace and items.
async function replayAgent(hit, step) {
  for (let i = 0; i < STEP_NAMES.length; i++) {
    step({ index: i, name: STEP_NAMES[i], status: "running" });
    await wait(350);
  }
  const result = await finishLive(hit.response, step);
  return { ...result, model: hit.model || "MiniMax-M4", recorded: recordedMeta(hit) };
}

async function runOffline(text, today, step, fallbackReason = "", note = "") {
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
    else if (i === lastStep && note) detail = `${detail} ${note}`;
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
    // When the snapshot was saved, so the page can say "Snapshot from Dec 4" instead of a scan time it never ran.
    const snapshotAt = typeof snapshot?.savedAt === "string" ? snapshot.savedAt : undefined;
    return items.map((item) => {
      const base = item && typeof item === "object" ? item : {};
      return { ...base, ...(base.tag ? {} : { tag: "Snapshot" }), ...(snapshotAt ? { snapshotAt } : {}) };
    });
  } catch {
    return [];
  }
}

const ASK_TIMEOUT_MS = 100_000;
const ASK_MAX_ITEMS = 30;
// Static hosting has no /api/ask; after the first miss, answer offline without touching the network again.
let askEndpointMissing = false;

/**
 * Ask Anchor: live answer from the Qoder CLI via the local server, offline retrieval engine otherwise.
 * context: { today, profile, items, documents, rules }. Resolves to
 * { answer, citations, related, confidence, engine, ms?, reason? } and never rejects.
 */
export async function askAnchor(question, context = {}) {
  const text = String(question || "").trim();
  const today = context.today || todayLocal();
  const items = (Array.isArray(context.items) ? context.items : []).slice(0, ASK_MAX_ITEMS);
  const rules = context.rules || (await import("../data/rules.js")).RULE_BY_ID;
  const rulesById = Array.isArray(rules) ? Object.fromEntries(rules.map((rule) => [rule.id, rule])) : rules;
  const started = Date.now();

  const offline = (reason) => {
    const result = answerOffline(text, { rules, items, documents: context.documents, profile: context.profile, today });
    return { ...result, ms: Date.now() - started, ...(reason ? { reason } : {}) };
  };
  const body = askRequestBody(text, today, context.profile, items);
  const finish = (data, ms) => {
    const clean = sanitizeAskResult(data, rulesById, items.map((item) => item.id));
    return clean.answer ? { ...clean, ms } : null;
  };
  if (text && NO_SERVER) {
    const hit = await recordedFor("api/ask", body);
    const replay = hit && finish(hit.response, hit.ms);
    if (replay) return { ...replay, model: hit.model || "MiniMax-M4", recorded: recordedMeta(hit) };
  }
  if (!text || askEndpointMissing || NO_SERVER) return offline("");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
  try {
    const response = await fetch("api/ask", {
      method: "POST",
      cache: "no-store",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      if ([404, 405, 501].includes(response.status)) {
        askEndpointMissing = true;
        return offline("");
      }
      return offline(`Live answer failed (HTTP ${response.status})`);
    }
    const data = await response.json();
    const clean = sanitizeAskResult(data, rulesById, items.map((item) => item.id));
    if (!clean.answer) return offline("Live answer was empty");
    return {
      ...clean,
      ms: Number.isFinite(data.ms) ? data.ms : Date.now() - started,
      ...(clean.engine === "offline" && typeof data.reason === "string" ? { reason: data.reason.slice(0, 160) } : {}),
    };
  } catch (err) {
    return offline(err && err.name === "AbortError" ? "Live answer timed out" : "Live server unreachable");
  } finally {
    clearTimeout(timer);
  }
}

// Longer than the server worst case (a 30 s health probe plus the 60 s call), so the browser never gives up first.
const MONEY_TIMEOUT_MS = 100_000;
let moneyEndpointMissing = false;

/**
 * Money review: live plan from MiniMax-M4 through the Qoder CLI via the local server, offline planner otherwise.
 * Resolves to { summary, actions, engine, model?, ms, reason? } and never rejects.
 */
export async function reviewMoney(items, today = todayLocal(), { fresh = false } = {}) {
  const { moneyItems, reviewOffline, sanitizeMoneyResult } = await import("./money-review.js");
  const list = moneyItems(items, today);
  const started = Date.now();
  const offline = (reason) => ({ ...reviewOffline(list, today), engine: "offline", ms: Date.now() - started, ...(reason ? { reason } : {}) });
  // Same checks as the server reply gets; null when nothing usable is left.
  const finish = (data, ms) => {
    const clean = sanitizeMoneyResult(data, list, today);
    delete clean.corrections;
    let summarySource = data.summarySource === "rules" ? "rules" : "qoder";
    if (!clean.summary && clean.actions.length) {
      clean.summary = reviewOffline(list, today).summary;
      summarySource = "rules";
    }
    if (!clean.summary || !clean.actions.length) return null;
    return { ...clean, summarySource, engine: "qoder", model: typeof data.model === "string" ? data.model.slice(0, 40) : "MiniMax-M4", effort: data.effort, cached: Boolean(data.cached), ms };
  };
  if (list.length && NO_SERVER) {
    const hit = await recordedFor("api/money", { today, items: list });
    const replay = hit && finish(hit.response, hit.ms);
    if (replay) return { ...replay, cached: false, recorded: recordedMeta(hit) };
  }
  if (!list.length || moneyEndpointMissing || NO_SERVER) return offline("");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MONEY_TIMEOUT_MS);
  try {
    const response = await fetch("api/money", {
      method: "POST",
      cache: "no-store",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ today, items: list, ...(fresh ? { fresh: true } : {}) }),
      signal: controller.signal,
    });
    if (!response.ok) {
      if ([404, 405, 501].includes(response.status)) moneyEndpointMissing = true;
      return offline(moneyEndpointMissing ? "" : `Live review failed (HTTP ${response.status})`);
    }
    const data = await response.json();
    if (data.engine !== "qoder") return { ...offline(typeof data.reason === "string" ? data.reason.slice(0, 160) : "") };
    return finish(data, Number.isFinite(data.ms) ? data.ms : Date.now() - started) || offline("Live review was empty");
  } catch (err) {
    return offline(err && err.name === "AbortError" ? "Live review timed out" : "Live server unreachable");
  } finally {
    clearTimeout(timer);
  }
}

const aiEndpointMissing = new Set();

/**
 * Runs one registry task (brief, watch-explain, dso-email, whatif) on MiniMax-M4 through the local server, with the
 * same validator and offline answer the server uses. Resolves to { ...value, engine, model?, effort?, cached?, ms, reason? }.
 */
export async function runAiTask(task, body) {
  const { TASKS } = await import("./ai-tasks.js");
  const spec = TASKS[task];
  if (!spec) throw new Error(`Unknown AI task ${task}`);
  const input = spec.parse(body);
  const started = Date.now();
  if (!input) return null;
  const offline = (reason) => ({ ...spec.offline(input), engine: "offline", ms: Date.now() - started, ...(reason ? { reason } : {}) });
  if (NO_SERVER) {
    const hit = await recordedFor(`api/ai/${task}`, body);
    const value = hit ? spec.sanitize(hit.response, input).value : null;
    if (value) {
      const model = typeof hit.response.model === "string" ? hit.response.model.slice(0, 40) : "MiniMax-M4";
      return { ...value, engine: "qoder", model, effort: spec.effort, cached: false, ms: hit.ms, recorded: recordedMeta(hit) };
    }
  }
  if (NO_SERVER || aiEndpointMissing.has(task)) return offline("");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), spec.timeoutMs + 45_000);
  try {
    const response = await fetch(`api/ai/${task}`, {
      method: "POST",
      cache: "no-store",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      if ([404, 405, 501].includes(response.status)) aiEndpointMissing.add(task);
      return offline(aiEndpointMissing.has(task) ? "" : `Live call failed (HTTP ${response.status})`);
    }
    const data = await response.json();
    if (data.engine !== "qoder") return offline(typeof data.reason === "string" ? data.reason.slice(0, 160) : "");
    const { value } = spec.sanitize(data, input);
    if (!value) return offline("The live answer failed Anchor's checks, so the offline answer is shown");
    return {
      ...value,
      engine: "qoder",
      model: typeof data.model === "string" ? data.model.slice(0, 40) : "MiniMax-M4",
      effort: spec.effort,
      cached: Boolean(data.cached),
      ms: Number.isFinite(data.ms) ? data.ms : Date.now() - started,
    };
  } catch (err) {
    return offline(err && err.name === "AbortError" ? "Live call timed out" : "Live server unreachable");
  } finally {
    clearTimeout(timer);
  }
}

/** True on the static site when this exact request has a recorded live run (Travel check shows its polish button then). */
export async function hasRecorded(path, body) {
  return Boolean(await recordedFor(path, body));
}

/** Summary of the recorded live runs for the "How it's built" page on the static site; null with a live server. */
export async function fetchRecordedSummary() {
  if (!NO_SERVER) return null;
  try {
    const { recordedSummary } = await import("./replay.js");
    return await recordedSummary();
  } catch {
    return null;
  }
}

/** Live gateway numbers for the "How it's built" page; null on the static site. */
export async function fetchAiStats() {
  if (NO_SERVER) return null;
  try {
    const response = await fetch("api/ai/stats", { cache: "no-store", headers: { accept: "application/json" } });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
