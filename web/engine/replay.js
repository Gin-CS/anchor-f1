// Recorded live runs for the public static site. Each entry is a real MiniMax-M4 reply (through the Qoder CLI) to one
// exact request body from a built-in demo path. A request replays only when its path and body match an entry exactly;
// anything else (typed text, edited dates, other documents) stays on the offline engine.

const RECORDED_URL = "../data/recorded-runs.js";

/** The body as it goes over the wire: JSON drops undefined values. `fresh` only skips the server cache, so it is not input. */
export function canonicalBody(body) {
  const plain = JSON.parse(JSON.stringify(body ?? {}));
  if (plain && typeof plain === "object" && !Array.isArray(plain)) delete plain.fresh;
  return plain;
}

/** JSON with object keys sorted at every level, so key order never changes the lookup key. */
export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : stableStringify(v))).join(",")}]`;
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
}

/** Short deterministic hash (two 32-bit FNV-1a style lanes) used as the map key. Lookups still compare the full body. */
export function shortHash(str) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
    h2 ^= h2 >>> 15;
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

/** `${path}|${stableStringify(body)}` and its short hash. */
export function recordKey(path, body) {
  const full = `${path}|${stableStringify(canonicalBody(body))}`;
  return { id: shortHash(full), full };
}

let runsPromise = null;

/** Loads the recorded runs once, on first use, so the first page load stays small. */
export function loadRecordedRuns() {
  if (!runsPromise) {
    runsPromise = import(RECORDED_URL)
      .then((mod) => (mod && mod.RECORDED_RUNS && typeof mod.RECORDED_RUNS === "object" ? mod.RECORDED_RUNS : {}))
      .catch(() => ({}));
  }
  return runsPromise;
}

/**
 * The recorded run for exactly this request, or null. The map is keyed by a short hash, but a hit also has to match
 * the stored path and full body, so a hash collision can never replay an answer for a different input.
 */
export async function findRecorded(path, body, runs) {
  const map = runs || (await loadRecordedRuns());
  const { id, full } = recordKey(path, body);
  const hit = Object.hasOwn(map, id) ? map[id] : null;
  if (!hit || `${hit.path}|${stableStringify(hit.body)}` !== full) return null;
  if (!hit.response || hit.response.engine !== "qoder") return null;
  return hit;
}

/** The `recorded` field results carry: when the live run happened and how long it took. */
export const recordedMeta = (hit) => ({ at: hit.recordedAt, ms: hit.ms });

/** "Dec 8": the day the run was recorded, in Pacific time (where it ran). */
export function recordedDay(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Los_Angeles" });
}

/** "3:14 AM": the clock time the run was recorded, in Pacific time. */
export function recordedTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" }).replace(/\s+/g, " ");
}

/** "Recorded live run · Qoder MiniMax-M4 · 31 s · Dec 8", with { time: true } "… · Dec 8, 3:14 AM". */
export function recordedLabel(recorded, model = "MiniMax-M4", { time = false } = {}) {
  const secs = Math.max(1, Math.round((Number(recorded?.ms) || 0) / 1000));
  const day = recordedDay(recorded?.at);
  const clock = time && day ? recordedTime(recorded?.at) : "";
  return `Recorded live run · Qoder ${model || "MiniMax-M4"} · ${secs} s${day ? ` · ${day}${clock ? `, ${clock}` : ""}` : ""}`;
}

export const RECORDED_TITLE =
  "A real MiniMax-M4 answer, recorded through the Qoder CLI for this exact input and replayed here. Anything you type or edit runs in your browser.";

/** Page-level badge text on the public copy, where there is no live server. */
export const STATIC_BADGE = "Samples on the demo data replay recorded live runs · Anything you type, add or edit runs in your browser";
export const STATIC_BADGE_TITLE =
  "The built-in samples replay real MiniMax-M4 runs recorded through the Qoder CLI for the demo data as it loads. Once you type, add or edit anything, answers run in your browser.";

/** Counts for the "How it's built" page: how many recorded runs, of which features, average time, when. */
export async function recordedSummary(runs) {
  const map = runs || (await loadRecordedRuns());
  const list = Object.values(map).filter((r) => r && r.response && r.response.engine === "qoder");
  if (!list.length) return null;
  const byPath = {};
  for (const r of list) byPath[r.path] = (byPath[r.path] || 0) + 1;
  const times = list.map((r) => r.recordedAt).sort();
  // What the rule engine did with every deadline the model returned in the recorded Agent Inbox runs.
  const inbox = list.filter((r) => r.path === "api/agent");
  const dates = { runs: inbox.length, total: 0, confirmed: 0, corrected: 0, stated: 0, dropped: 0 };
  for (const r of inbox) {
    for (const it of r.response.items || []) {
      dates.total += 1;
      if (/Rule engine set the date/.test(it.why || "")) dates.corrected += 1;
      else if (it.dateChecked) dates.confirmed += 1;
      else dates.stated += 1;
    }
    const m = (r.response.trace || []).map((t) => String(t?.text ?? t)).join(" ").match(/Rule engine rejected (\d+) item/);
    if (m) {
      dates.dropped += Number(m[1]);
      dates.total += Number(m[1]);
    }
  }
  return {
    count: list.length,
    byPath,
    dates,
    model: list[0].model || "MiniMax-M4",
    avgMs: Math.round(list.reduce((s, r) => s + r.ms, 0) / list.length),
    first: times[0],
    last: times[times.length - 1],
  };
}
