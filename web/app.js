// Anchor front end: hash-routed single page, no build step.
import { scoreUpdate } from "./engine/watch-score.js";
import { RULE_BY_ID, WATCH_SEED } from "./data/rules.js";
import { PERSONA, SEED_ITEMS, SAMPLES, DOCUMENTS, DEMO_TODAY } from "./data/persona.js";
import { FEATURES } from "./features/index.js";
import { deriveDeadlines, statusShield, riskOf, daysBetween, addDays, todayISO, parseDate, tripAfterProgramEnd } from "./engine/rules-engine.js";
import { initI18n, langButton } from "./i18n/index.js";
import { annotate } from "./glossary.js";
import { AI_SETTINGS } from "./engine/ai-tasks.js";
import { recordedLabel, recordedDay, RECORDED_TITLE, STATIC_BADGE, STATIC_BADGE_TITLE } from "./engine/replay.js";
import { sameDeadline, timelineMatch, shownItem, retraceForShown, uniqueShown, resultStatus, addAllPlan, readableRuleIds, engineNotes } from "./engine/extract.js";
import { sourceSentence } from "./engine/provenance.js";
import { moneySplit } from "./engine/money-review.js";

/* ---------- helpers ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const isISO = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const money = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");
// Demo clock: the fictional story is pinned to one day so judges always see the same situation. ?clock=live uses the real date.
const TODAY = new URLSearchParams(location.search).get("clock") === "live" ? todayISO() : DEMO_TODAY;

const store = {
  get(k, fallback) {
    try {
      const v = localStorage.getItem("anchor." + k);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("anchor." + k, JSON.stringify(v));
    } catch {}
  },
};

function shortDate(iso) {
  if (!isISO(iso)) return "No date";
  const d = parseDate(iso);
  const y = d.getUTCFullYear();
  const base = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  return y !== parseDate(TODAY).getUTCFullYear() && Math.abs(daysBetween(TODAY, iso)) > 300 ? `${base}, ${y}` : base;
}
function relDays(iso) {
  if (!isISO(iso)) return "";
  const d = daysBetween(TODAY, iso);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d === -1) return "yesterday";
  return d > 0 ? `in ${d} days` : `${-d} days ago`;
}
const when = (iso) => (isISO(iso) ? `${shortDate(iso)} · ${relDays(iso)}` : "No date");
// Engine and agent text embeds ISO dates ("You moved on 2026-12-02"); show them the way the rest of the UI does.
// Dates inside sentences carry the year when it differs from today's, so "signed Jan 8" and "expires Jan 8, 2027"
// never read like a contradiction.
const humanDates = (s) =>
  // Only free-standing dates: not inside file names like morning-brief-2026-12-04.md.
  String(s ?? "").replace(/(?<![\w/-])\d{4}-\d{2}-\d{2}(?![\w-]|\.\w)/g, (m) => {
    const d = parseDate(m);
    if (Number.isNaN(d.getTime())) return m;
    const y = d.getUTCFullYear();
    return y !== parseDate(TODAY).getUTCFullYear() ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${y}` : shortDate(m);
  });
const txt = (s) => esc(humanDates(s));
const LIVE_CLOCK = new URLSearchParams(location.search).get("clock") === "live";
const utcDate = (iso, opts) => parseDate(iso).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
const clockLabel = () =>
  `${LIVE_CLOCK ? "Live clock" : "Demo clock"} · ${utcDate(TODAY, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}`;
// One slim demo notice at the top of every page (Stripe test-mode style). Reset clears Anchor's saved data only:
// the language and theme choices stay, and other sites on this origin are never touched.
const KEEP_ON_RESET = new Set(["anchor.theme", "anchor.lang"]);
function demoBanner() {
  const clock = LIVE_CLOCK
    ? "and the clock is live."
    : `and the date is set to ${utcDate(DEMO_TODAY, { month: "short", day: "numeric", year: "numeric" })}.`;
  return `<div class="demo-bar term-skip" role="note"><p><strong>Demo:</strong><span>Mei Lin is a fictional F-1 student, ${esc(clock)} Your changes stay in this browser.</span></p><button class="btn btn-sm" type="button" data-act="demo-reset">${icon("refresh", 14)}Reset demo</button></div>`;
}
// Today's first screen tells a cold visitor what Anchor is and takes them straight to the live agent.
function introHidden() {
  try {
    return localStorage.getItem("anchor.introHidden") === "1";
  } catch {
    return false;
  }
}
function introStrip() {
  const clock = LIVE_CLOCK ? "the clock is live" : `the date is set to ${utcDate(DEMO_TODAY, { month: "short", day: "numeric", year: "numeric" })}`;
  return `<section class="intro term-skip" aria-label="About Anchor">
    <div class="intro-copy">
      <p class="intro-lead">Anchor is an AI agent that keeps F-1 international students in status.</p>
      <p class="intro-sub">It reads school, tax and job emails, checks every date against official rules, and turns them into a plan with a source for each step. Built with Qoder, and the agent runs on Qoder's MiniMax-M4 model.</p>
      <p class="intro-demo">Demo: Mei Lin is a fictional student and ${esc(clock)}. Your changes stay in this browser. <button class="link-btn" type="button" data-act="demo-reset">Reset demo</button></p>
    </div>
    <div class="intro-actions">
      <button class="btn btn-primary" type="button" data-act="intro-run">${icon("spark")}Watch the agent read a job offer</button>
      <a class="btn" href="#about">How Qoder built it</a>
    </div>
    <button class="icon-btn intro-close" type="button" data-act="intro-hide" aria-label="Hide this introduction" title="Hide this introduction">${icon("x", 16)}</button>
  </section>`;
}
// Clicks the sample once the agent module has loaded, so the intro button always ends in a run.
function autoRunSample(id, tries = 0) {
  const b = $(`[data-sample="${id}"]`);
  if (b && state.agent && !state.running) {
    b.click();
    return;
  }
  if (tries < 40) setTimeout(() => autoRunSample(id, tries + 1), 150);
}
function resetDemo() {
  for (const box of [localStorage, sessionStorage]) {
    try {
      const keys = Array.from({ length: box.length }, (_, i) => box.key(i)).filter((k) => k?.startsWith("anchor.") && !KEEP_ON_RESET.has(k));
      for (const k of keys) box.removeItem(k);
    } catch {}
  }
  location.reload();
}
const motion = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
const isNarrow = () => window.innerWidth <= 760;
const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

/* ---------- icons ---------- */
const P = {
  today: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  inbox:
    '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  whatif: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  money: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.5"/>',
  watch: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="m12 12 6-6"/>',
  about: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 12 10 5 10-5"/><path d="m2 17 10 5 10-5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  spark: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 17v4M17 19h4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  external: '<path d="M14 4h6v6M20 4 10 14M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  scale: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  docs: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17c.6-1.8 2-2.8 3.5-2.8s2.9 1 3.5 2.8M15 9h3M15 13h3"/>',
  travel: '<path d="M10.5 13.5 3 11l1.5-1.5 8 1 4-4a2.1 2.1 0 0 1 3 3l-4 4 1 8L15 23l-2.5-7.5"/><path d="M3 21h7"/>',
  ask: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.6-2.4 2-2.4 3.3M12 16.5h.01"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  offline: '<path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2.3-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5M12 20h.01"/>',
};
const icon = (name, size = 16) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;

/* ---------- state ---------- */
// `primary` routes sit in the phone bottom bar; the rest live in the "More" sheet.
// Tasks whose fix is a request to the school's international office (DSO); they get an "Email your DSO" action.
const DSO_RULES = new Set(["i20-travel"]);

const ROUTES = [
  { id: "today", label: "Today", icon: "today", group: "Your status", primary: true },
  { id: "calendar", label: "Calendar", icon: "calendar", group: "Your status", desc: "Every deadline on one month view" },
  { id: "docs", label: "My Documents", short: "Docs", icon: "docs", group: "Your status", primary: true },
  { id: "travel", label: "Travel check", icon: "travel", group: "Your status", desc: "Can you leave and come back safely?" },
  { id: "inbox", label: "Agent Inbox", short: "Inbox", icon: "inbox", kbd: "/", group: "Agent", primary: true },
  { id: "ask", label: "Ask Anchor", short: "Ask", icon: "ask", group: "Agent", primary: true },
  { id: "watch", label: "Watcher", icon: "watch", group: "Agent", desc: "Official updates, filtered for you" },
  { id: "whatif", label: "What-if", icon: "whatif", group: "Plan", desc: "Change a date and see every rule move" },
  { id: "money", label: "Money", icon: "money", group: "Plan", desc: "Scholarships, loan and tuition" },
  { id: "about", label: "How it's built", icon: "about", group: "About", desc: "The agent pipeline and build log" },
];
const ROUTE_ALIAS = { timeline: "today" };
const CATS = ["immigration", "tax", "money", "scholarship", "academic", "employment"];
const RISK_RANK = { overdue: 0, critical: 1, high: 2, medium: 3 };
const STEP_NAMES = ["Extract", "Classify", "Ground", "Reason", "Plan"];
const STEP_HINTS = [
  "Find every dated obligation",
  "Sort into immigration, tax, money, school, work",
  "Match each deadline to an official rule",
  "Work out the dates and the risk",
  "Write the next concrete steps",
];

const state = {
  done: new Set(store.get("done", [])),
  added: (() => {
    const a = store.get("added", []);
    return Array.isArray(a) ? a : [];
  })(),
  filter: "all",
  agent: null,
  agentLoaded: false,
  engine: "checking",
  draft: "",
  running: false,
  trace: STEP_NAMES.map(() => ({ status: "idle", detail: "" })),
  results: [],
  resultAdded: new Set(),
  watch: [...WATCH_SEED],
  lastScan: new Date(),
  scanning: false,
  moneyReview: null,
  aiBrief: null,
  aiBriefing: false,
  watchExplain: {},
  watchExplaining: {},
  wiExplain: null,
  wiExplaining: false,
  aiStats: null,
  moneyReviewing: false,
  log: null,
  wi: {
    programEnd: PERSONA.programEnd,
    moveDate: "2026-12-02",
    internshipStart: PERSONA.internshipStart,
    plannedTrip: PERSONA.plannedTrip,
    cptAuthorized: PERSONA.cptAuthorized,
    onCampusHours: PERSONA.onCampusHours,
  },
  fresh: new Set(),
};
let lastRoute = null;

// The rule engine reads the saved documents, so editing My Documents moves the timeline too.
// Every watch update is scored against the student's own profile (engine/watch-score.js), highest match first.
const scoredWatch = () =>
  state.watch.map((w) => ({ ...w, ...scoreUpdate(w, baseProfile(), TODAY) })).sort((a, b) => b.relevance - a.relevance);

const baseProfile = () => {
  const d = loadDocuments() || {};
  const iso = (v, fallback) => (isISO(v) ? v : fallback);
  return {
    ...PERSONA,
    moveDate: "2026-12-02",
    programEnd: iso(d.i20?.programEnd, PERSONA.programEnd),
    i20TravelSigned: iso(d.i20?.travelSigned, PERSONA.i20TravelSigned),
    plannedTrip: d.trip ? iso(d.trip.depart, undefined) : undefined,
    plannedReturn: d.trip ? iso(d.trip.return, undefined) : undefined,
    onOPT: Boolean(d.ead),
  };
};

/* ---------- feature modules (web/features/*.js) ---------- */
function loadDocuments() {
  const saved = store.get("documents", null);
  return saved && typeof saved === "object" ? saved : structuredClone(DOCUMENTS);
}
function featureCtx() {
  return {
    today: TODAY,
    persona: PERSONA,
    documents: loadDocuments(),
    saveDocuments(d) {
      store.set("documents", d);
    },
    resetDocuments() {
      try {
        localStorage.removeItem("anchor.documents");
      } catch {}
    },
    baseItems: () => baseItems(),
    allItems: () => allItems(),
    engine: state.engine || "offline",
    agent: state.agent,
    rules: RULE_BY_ID,
    h: { esc, icon, shortDate, relDays, when, money, sourceChip, riskPill, catPill, stepsBlock, countdown, empty, isISO, risk },
    date: { daysBetween, addDays, parseDate },
    toast,
    rerender: () => render(),
    go: (id) => (location.hash = "#" + id),
    addItems(list) {
      for (const it of list) if (it?.id && isISO(it.date) && !state.added.some((a) => a.id === it.id)) state.added.push(it);
      store.set("added", state.added);
    },
  };
}
function featureItems() {
  const out = [];
  for (const f of Object.values(FEATURES)) {
    try {
      out.push(...(f.items?.(featureCtx()) || []));
    } catch (err) {
      console.warn("feature items failed", f.meta?.id, err);
    }
  }
  return out;
}
function baseItems() {
  return [...SEED_ITEMS, ...deriveDeadlines(baseProfile(), TODAY), ...state.added].filter((i) => isISO(i.date));
}

function allItems() {
  const seen = new Set();
  const list = [...baseItems(), ...featureItems()].filter((i) => (seen.has(i.id) ? false : seen.add(i.id)));
  return list
    .filter((i) => isISO(i.date))
    .map((i) => ({ ...i, done: state.done.has(i.id) }))
    .sort((a, b) => a.date.localeCompare(b.date) || (RISK_RANK[a.severity] ?? 9) - (RISK_RANK[b.severity] ?? 9));
}
const openItems = () => allItems().filter((i) => !i.done);
const risk = (i) => riskOf(i, TODAY);

function saveDone() {
  store.set("done", [...state.done]);
}
function toggleDone(id, on) {
  if (on) state.done.add(id);
  else state.done.delete(id);
  saveDone();
  if (on) toast("Marked done. Shield updated.");
  render();
}

/* ---------- toasts ---------- */
function toast(msg, kind = "ok", action = null) {
  const host = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast" + (kind === "error" ? " error" : "");
  el.innerHTML = `${icon(kind === "error" ? "alert" : "check")}<span>${esc(msg)}</span>${
    action ? `<a class="toast-link" href="${esc(action.href)}" data-act="${esc(action.act)}">${esc(action.label)}</a>` : ""
  }`;
  host.appendChild(el);
  setTimeout(
    () => {
      el.classList.add("out");
      setTimeout(() => el.remove(), 220);
    },
    action ? 6500 : 2800,
  );
}
const VIEW_FRESH = { href: "#today", act: "view-fresh", label: "View on Today" };

/* ---------- shared bits ---------- */
function sourceChip(src, item) {
  const s = src || (item?.ruleId && RULE_BY_ID[item.ruleId]?.source) || null;
  if (!s) return `<span class="src">${icon("info", 13)}Check with DSO</span>`;
  if (s.status === "verified" && s.url && s.url !== "#")
    return `<a class="src src-verified" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.label)}">${icon("shield", 13)}Verified source${icon("external", 12)}</a>`;
  if (s.status === "check") {
    // Who confirms it: the DSO for status and work rules, the IRS for taxes, else the linked source itself.
    const cat = item?.category || (item?.ruleId && RULE_BY_ID[item.ruleId]?.category) || "immigration";
    const who = cat === "tax" ? "Check with the IRS" : cat === "immigration" || cat === "employment" ? "Check with DSO" : "Check the source";
    return s.url && s.url !== "#"
      ? `<a class="src src-check" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.label)}">${icon("info", 13)}${who}${icon("external", 12)}</a>`
      : `<span class="src src-check">${icon("info", 13)}${who}</span>`;
  }
  if (s.status === "agent") return `<span class="src src-agent" title="${esc(s.label || "")}">${icon("spark", 13)}${esc(s.label || "Agent found")}</span>`;
  return `<span class="src src-demo" title="${esc(s.label || "")}">Demo data</span>`;
}
const riskPill = (r) => `<span class="pill risk-${r}">${r === "overdue" ? "Overdue" : r[0].toUpperCase() + r.slice(1)}</span>`;
const catPill = (c) => `<span class="pill cat cat-${esc(c)}">${esc(c ? c[0].toUpperCase() + c.slice(1) : "Other")}</span>`;
function stepsBlock(steps) {
  if (!steps?.length) return "";
  return `<details class="steps"><summary>${icon("chevron", 12)}${steps.length} step${steps.length > 1 ? "s" : ""}</summary><ol class="steplist">${steps
    .map((s) => `<li>${txt(s)}</li>`)
    .join("")}</ol></details>`;
}
function countdown(iso) {
  const d = daysBetween(TODAY, iso);
  const cls = d <= 3 ? "urgent" : d <= 10 ? "soon" : "";
  if (d < 0) return `<div class="countdown urgent due-now"><strong>${-d}</strong><span>days late</span></div>`;
  if (d === 0) return `<div class="countdown urgent due-now"><strong>Today</strong><span>due</span></div>`;
  return `<div class="countdown ${cls}"><strong>${d}</strong><span>${d === 1 ? "day" : "days"}</span></div>`;
}
function empty(ic, title, body) {
  return `<div class="empty"><div class="e-icon">${icon(ic, 20)}</div><strong>${esc(title)}</strong><span>${body}</span></div>`;
}

/* ---------- views ---------- */
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function viewToday() {
  const items = allItems();
  const open = items.filter((i) => !i.done);
  const shield = statusShield(items, TODAY);
  const score = shield.score;
  const ringC = score >= 80 ? "var(--accent)" : score >= 60 ? "var(--amber)" : "var(--red)";
  const stateTxt = score >= 80 ? "Steady" : score >= 60 ? "Needs attention" : "At risk";
  const C = 2 * Math.PI * 60;
  const moves = open
    .filter((i) => (i.severity === "critical" || i.severity === "high") && daysBetween(TODAY, i.date) >= -30)
    .slice(0, 3);
  const in14 = open.filter((i) => daysBetween(TODAY, i.date) <= 14);
  const crit = open.filter((i) => ["overdue", "critical"].includes(risk(i)) && daysBetween(TODAY, i.date) <= 14);
  const cash = moneySplit(items, TODAY);
  const counts = Object.fromEntries(CATS.map((c) => [c, items.filter((i) => i.category === c).length]));
  const shown = state.filter === "all" ? items : items.filter((i) => i.category === state.filter);

  const groups = [];
  for (const it of shown) {
    const key = it.date.slice(0, 7);
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, items: [] }));
    g.items.push(it);
  }

  return `
  <header class="page-head">
    <div>
      <p class="eyebrow">${esc(utcDate(TODAY, { weekday: "long", month: "long", day: "numeric" }))}</p>
      <h1>${greeting()}, Mei</h1>
      <p class="sub">${crit.length ? `${crit.length} deadline${crit.length > 1 ? "s" : ""} could affect your visa status soon. Everything else is on track.` : "Nothing status-critical in the next two weeks."}</p>
    </div>
    <div class="chips">
      <button class="btn" type="button" data-act="ics" title="Downloads a calendar file you can import into Google Calendar">${icon("calendar")}Add to Google Calendar</button>
      <a class="btn btn-primary" href="#inbox">${icon("inbox")}Read an email with the agent</a>
    </div>
  </header>

  <section class="grid g-hero">
    <div class="card">
      <div class="card-head"><h2>Status Shield</h2><span class="hint">How safe your F-1 status is</span></div>
      <div class="shield">
        <div class="ring" style="--ring-c:${ringC}" role="img" aria-label="Status Shield score ${score} out of 100">
          <svg width="148" height="148" viewBox="0 0 148 148">
            <circle class="track" cx="74" cy="74" r="60" fill="none" stroke-width="12"/>
            <circle class="bar" cx="74" cy="74" r="60" fill="none" stroke="${ringC}" stroke-width="12" stroke-linecap="round"
              stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" data-target="${(C * (1 - score / 100)).toFixed(1)}"/>
          </svg>
          <div class="ring-label"><strong>${score}</strong><span>of 100</span></div>
        </div>
        <div class="shield-body">
          <div class="shield-state" style="color:${ringC}">${stateTxt}</div>
          <div class="shield-note">${shield.reasons.length ? "What is pulling your score down:" : "No open critical items in the next 60 days."}</div>
          <ul class="reasons">${shield.reasons
            .map((r, i, all) => {
              // Small risks are not listed one by one, so their total gets its own row. A gap of one point is only
              // rounding, which goes into the last row so the list always adds up to the score.
              const gap = 100 - score - all.reduce((n, x) => n + x.penalty, 0);
              const pen = i === all.length - 1 && Math.abs(gap) <= 1 ? r.penalty + gap : r.penalty;
              return `<li><span>${txt(r.title)}</span><span class="pen">−${pen}</span></li>`;
            })
            .join("")}${(() => {
            const rest = 100 - score - shield.reasons.reduce((n, r) => n + r.penalty, 0);
            return rest > 1 ? `<li class="reasons-rest"><span>Other open deadlines</span><span class="pen">−${rest}</span></li>` : "";
          })()}</ul>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Next 3 moves</h2><span class="hint">Soonest critical and high items</span></div>
      <div class="moves">
        ${
          moves.length
            ? moves
                .map(
                  (m) => `
          <div class="move ${m.done ? "done" : ""}">
            <label class="check-hit"><input type="checkbox" class="check" name="done-move-${esc(m.id)}" data-done="${esc(m.id)}" aria-label="Mark ${txt(m.title)} done" ${m.done ? "checked" : ""}/></label>
            <div style="min-width:0">
              <div class="move-title">${txt(m.title)}</div>
              <div class="move-meta"><span class="tnum">${when(m.date)}</span>${riskPill(risk(m))}</div>
              ${DSO_RULES.has(m.ruleId) && !m.done ? `<button class="btn btn-sm move-action" type="button" data-act="dso-email">${icon("arrow", 14)}Email your DSO</button>` : ""}
            </div>
            ${countdown(m.date)}
          </div>`,
                )
                .join("")
            : empty("check", "All clear", "No critical or high items are open. Nice work.")
        }
      </div>
    </div>
  </section>

  <section class="stats stats-5">
    <div class="card stat"><div class="label">Deadlines</div><div class="value">${open.length}<small> open</small></div></div>
    <div class="card stat"><div class="label">Due in 14 days</div><div class="value">${in14.length}</div></div>
    <div class="card stat"><div class="label">Critical in 14 days</div><div class="value" style="color:${crit.length ? "var(--red-text)" : "inherit"}">${crit.length}</div></div>
    <a class="card stat stat-link" href="#money"><div class="label">You owe in 30 days</div><div class="value">${money(cash.owe.total)}</div></a>
    <a class="card stat stat-link" href="#money"><div class="label">You could win</div><div class="value">${money(cash.win.total)}</div></a>
  </section>

  <div class="section-head" id="timeline-head">
    <h2>Timeline</h2>
    <div class="chips" role="group" aria-label="Filter by category">
      <button class="chip" type="button" data-filter="all" aria-pressed="${state.filter === "all"}">All <span class="n">${items.length}</span></button>
      ${CATS.filter((c) => counts[c])
        .map(
          (c) =>
            `<button class="chip" type="button" data-filter="${c}" aria-pressed="${state.filter === c}">${c[0].toUpperCase() + c.slice(1)} <span class="n">${counts[c]}</span></button>`,
        )
        .join("")}
    </div>
  </div>
  ${
    groups.length
      ? groups
          .map((g) => {
            const [y, m] = g.key.split("-").map(Number);
            return `<div class="month"><div class="month-label">${MONTHS_LONG[m - 1]} ${y}</div><div class="tl">${g.items.map(itemCard).join("")}</div></div>`;
          })
          .join("")
      : empty("calendar", "Nothing in this category", "Try another filter, or paste a document in the Agent Inbox.")
  }`;
}

function itemCard(it) {
  const r = risk(it);
  const d = parseDate(it.date);
  return `
  <article class="item r-${r} ${it.done ? "done" : ""} ${state.fresh.has(it.id) ? "fresh" : ""}">
    <div class="datebox"><div class="m">${MONTHS[d.getUTCMonth()]}</div><div class="d">${d.getUTCDate()}</div></div>
    <div style="min-width:0">
      <div class="item-title">${txt(it.title)}</div>
      <div class="item-meta">
        <span class="when">${when(it.date)}</span>
        ${riskPill(r)}
        ${it.origin === "agent" ? `<span class="pill plain src-agent" style="border:1px solid">${icon("spark", 11)}Agent</span>` : ""}
      </div>
      ${it.why ? `<p class="item-why">${txt(it.why)}</p>` : ""}
      <div class="item-foot">${sourceChip(it.source, it)}${stepsBlock(it.steps)}${DSO_RULES.has(it.ruleId) && !it.done ? `<button class="btn btn-sm" type="button" data-act="dso-email">${icon("arrow", 14)}Email your DSO</button>` : ""}</div>
    </div>
    <div class="item-side">
      ${it.amount ? `<span class="amount">${money(it.amount)}</span>` : "<span></span>"}
      <label class="done-toggle">
        <input type="checkbox" class="check" name="done-${esc(it.id)}" data-done="${esc(it.id)}" ${it.done ? "checked" : ""} aria-label="Mark ${txt(it.title)} done"/>Done
      </label>
    </div>
  </article>`;
}

// Which engine answered: shown in the page header and again next to "Results · N" (with the recorded clock time).
function engineBadge({ time = false, extra = "" } = {}) {
  const cls = `engine${extra ? ` ${extra}` : ""}`;
  return state.engine === "checking"
    ? `<span class="${cls}"><span class="spinner" style="width:10px;height:10px"></span>Checking engine</span>`
    : state.lastRecorded
      ? `<span class="${cls} live" title="${esc(RECORDED_TITLE)}"><span class="dot"></span>${esc(recordedLabel(state.lastRecorded.recorded, state.lastRecorded.model, { time }))}</span>`
      : state.engine === "qoder"
        ? `<span class="${cls} live"><span class="dot"></span>Qoder agent: live</span>`
        : state.agent?.NO_SERVER
          ? time
            ? `<span class="${cls}" title="${esc(STATIC_BADGE_TITLE)}"><span class="dot"></span>Ran in your browser: rules engine, no model on the public site</span>`
            : `<span class="${cls}" title="${esc(STATIC_BADGE_TITLE)}"><span class="dot"></span>${esc(STATIC_BADGE)}</span>`
          : `<span class="${cls}" title="The agent runs in your browser; with the local server it runs live on Qoder"><span class="dot"></span>Runs in your browser</span>`;
}

// New deadlines first, then the ones this run added, then the ones the timeline already had.
const STATUS_RANK = { added: 1, "on-timeline": 2 };
function resultSummary(timeline) {
  const counts = { fresh: 0, added: 0, present: 0 };
  state.results.forEach((it, idx) => {
    const st = resultStatus(it, idx, timeline, state.resultAdded);
    counts[st === "added" ? "added" : st === "on-timeline" ? "present" : "fresh"] += 1;
  });
  const parts = [];
  if (counts.fresh) parts.push(`${counts.fresh} new`);
  if (counts.added) parts.push(`${counts.added} added`);
  if (counts.present) parts.push(`${counts.present} already on your timeline`);
  return parts.length ? `<span class="res-summary">${parts.map((x) => `<span>${x}</span>`).join(" · ")}</span>` : "";
}

function viewInbox() {
  const missing = !state.agent;
  const live = state.engine === "qoder";
  const timeline = allItems();
  const pending = addAllPlan(state.results, timeline, state.resultAdded).add.length > 0;
  const badge = engineBadge();
  const empty0 = !String(state.draft || "").trim();
  return `
  <header class="page-head">
    <div>
      <p class="eyebrow">Agent Inbox</p>
      <h1>Agent Inbox</h1>
      <p class="sub">The agent extracts every dated obligation, grounds it in official F-1 rules, and turns it into steps on your timeline.</p>
    </div>
    ${state.results.length && !state.running ? "" : badge}
  </header>
  ${
    missing && state.agentLoaded
      ? `<div class="banner">${icon("offline", 18)}<div><strong>Agent offline.</strong> The agent module is not available in this build yet, so runs are paused. Your timeline, What-if and Money screens still work.</div></div>`
      : ""
  }
  <div class="inbox-grid">
    <div class="card composer">
      <div class="samples" role="group" aria-label="Sample inputs">
        ${SAMPLES.map(
          (s) =>
            `<button class="chip" type="button" data-sample="${esc(s.id)}" aria-pressed="${state.sample === s.id}"${state.running ? ' aria-disabled="true"' : ""}>${icon("file", 13)}${esc(s.label)}</button>`,
        ).join("")}
      </div>
      <label for="agentInput" class="sr-only">Text for the agent</label>
      <textarea id="agentInput" placeholder="Paste an email, scholarship page, offer letter...">${esc(state.draft)}</textarea>
      <div class="composer-foot">
        <span class="kbd-hint"><span class="kbd">/</span> to focus · <span class="kbd">${MOD_KEY}</span> <span class="kbd">Enter</span> to run</span>
        <div class="chips">
          <button class="btn" type="button" data-act="clear" ${empty0 || state.running ? "disabled" : ""}>Clear</button>
          <button class="btn btn-primary" type="button" data-act="run" ${missing || state.running || empty0 ? "disabled" : ""}>
            ${state.running ? `<span class="spinner" style="border-color:rgba(4,47,43,.25);border-top-color:var(--accent-ink)"></span>Running` : `${icon("spark")}Run agent`}
          </button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h2>What the agent does</h2><span class="hint">${state.running ? `Working <span class="tnum" id="elapsed">${elapsedText()}</span>` : state.results.length ? "Finished" : "Waiting for input"}</span></div>
      ${state.running ? `<div class="run-progress" aria-hidden="true"><span></span></div>` : ""}
      <ol class="trace" id="trace">${state.trace.map((t, i) => traceRow(t, i)).join("")}</ol>
    </div>
  </div>
  <div class="section-head" id="results-head">
    <div class="results-title">
      <h2 tabindex="-1">Results ${state.results.length ? `<span class="faint tnum" style="font-weight:500">· ${state.results.length}</span>` : ""}</h2>
      ${state.results.length && !state.running ? `${resultSummary(timeline)}${engineBadge({ time: true, extra: "engine-sm" })}` : ""}
    </div>
    ${
      state.results.length
        ? pending
          ? `<button class="btn btn-sm btn-primary" type="button" data-act="addall">${icon("plus", 14)}Add all to timeline</button>`
          : `<button class="btn btn-sm" type="button" disabled>${icon("check", 14)}All on your timeline</button>`
        : ""
    }
  </div>
  <div class="tl" id="results">
    ${
      state.results.length
        ? state.results
            .map((it, idx) => ({ it, idx, rank: STATUS_RANK[resultStatus(it, idx, timeline, state.resultAdded)] ?? 0, shown: timelineMatch(it, timeline)?.date || it.date || "9999" }))
            .sort((a, b) => a.rank - b.rank || a.shown.localeCompare(b.shown))
            .map(({ it, idx }) => resultCard(it, idx, timeline))
            .join("")
        : state.running
          ? `<div class="skel-wrap" aria-live="polite"><p class="muted skel-note"><span class="spinner"></span>${live ? "The Qoder agent is reading your text. Live runs usually take 15 to 60 seconds." : "Reading your text."}</p>${[0, 1].map(() => `<div class="item skel"><div class="datebox"></div><div><div class="sk sk-t"></div><div class="sk sk-m"></div><div class="sk sk-l"></div></div></div>`).join("")}</div>`
          : empty(missing ? "offline" : "inbox", missing ? "Agent offline" : "No results yet", missing ? "Results appear here once the agent is connected." : "Pick a sample above or paste your own text, then run the agent.")
    }
  </div>`;
}

// Run and Clear do nothing on an empty box, so they are disabled until there is text.
function syncComposer() {
  const blank = !String($("#agentInput")?.value ?? state.draft ?? "").trim();
  const run = $('[data-act="run"]');
  const clear = $('[data-act="clear"]');
  if (run) run.disabled = blank || state.running || !state.agent;
  if (clear) clear.disabled = blank || state.running;
}

function elapsedText() {
  return state.runStart ? `· ${Math.max(0, Math.round((Date.now() - state.runStart) / 1000))} s` : "";
}

function traceRow(t, i) {
  const node = t.status === "done" ? icon("check", 14) : t.status === "running" ? `<span class="spinner"></span>` : i + 1;
  const prefix = STEP_NAMES[i].toLowerCase() + ":";
  let text = readableRuleIds(humanDates(t.detail || STEP_HINTS[i])).trim();
  if (text.toLowerCase().startsWith(prefix)) text = text.slice(prefix.length).trim();
  text = text.charAt(0).toUpperCase() + text.slice(1);
  const long = text.length > 70;
  const open = state.traceOpen?.has(i);
  return `<li class="${t.status}"><span class="node">${node}</span><div style="min-width:0"><div class="t-name">${STEP_NAMES[i]}</div><div class="t-detail${long && !open ? " clamp" : ""}" title="${long ? esc(text) : ""}">${esc(text)}</div>${
    long ? `<button class="t-more" type="button" data-act="trace-more" data-idx="${i}" aria-expanded="${open ? "true" : "false"}">${open ? "Show less" : "Show more"}</button>` : ""
  }</div></li>`;
}

// sameDeadline, timelineMatch and shownItem live in engine/extract.js, so the trace counts the same cards.
// What the rule engine changed in the model's answer, read from the agent's own "why" (it survives a timeline match,
// which replaces the card's text with the timeline's). Shown as one visible line so the check is never hidden.
const SET_DATE_NOTE = /\s*Rule engine set the date to (\d{4}-\d\d-\d\d) \(model said (\d{4}-\d\d-\d\d)\)\./;
const REPLACED_NOTE = /\s*Rule engine replaced the model's "([^"]+)"\.?/;
function engineAction(found) {
  const why = String(found?.why || "");
  const d = why.match(SET_DATE_NOTE);
  if (d) return `<p class="engine-act">${icon("check", 13)}<span>Checked by code: model said ${esc(shortDate(d[2]))} → rule engine set ${esc(shortDate(d[1]))}</span></p>`;
  const r = why.match(REPLACED_NOTE);
  if (r)
    return `<p class="engine-act">${icon("check", 13)}<span>Checked by code: same conclusion as the model, titled with the official rule. The model wrote</span> <q class="engine-was term-skip" data-i18n-skip>${esc(r[1])}</q></p>`;
  return "";
}

function resultCard(found, idx, timeline) {
  const match = timelineMatch(found, timeline);
  // Once matched, show the timeline's own title and date so Inbox and Today never disagree.
  // The agent's "why" may describe its own date ("Rule engine set the date to Dec 16"), so a matched card uses the
  // timeline's explanation and steps too: one card, one date.
  const it = shownItem(found, timeline);
  const valid = isISO(it.date);
  const onTimeline = match;
  const status = resultStatus(found, idx, timeline, state.resultAdded);
  // Once a deadline is on the timeline, show the timeline's risk so the two screens never disagree.
  const r = onTimeline ? risk(onTimeline) : valid ? risk(it) : it.severity || "medium";
  // "Date matches the rule engine's …" becomes a small badge; "Rule engine set the date to …" stays in the text.
  const notes = engineNotes(it.why, found);
  const checked = notes.checked && it.date === found.date;
  const prov = provenance(found, it);
  const act = engineAction(found);
  if (act) notes.why = notes.why.replace(SET_DATE_NOTE, "").replace(REPLACED_NOTE, "").trim();
  return `
  <article class="item r-${r}">
    <div class="datebox">${valid ? `<div class="m">${MONTHS[parseDate(it.date).getUTCMonth()]}</div><div class="d">${parseDate(it.date).getUTCDate()}</div>` : `<div class="m">TBD</div><div class="d">·</div>`}</div>
    <div style="min-width:0">
      <div class="item-title">${txt(it.title)}</div>
      <div class="item-meta"><span class="when">${when(it.date)}</span>${riskPill(r)}${catPill(it.category)}</div>
      ${act}
      ${notes.why ? `<p class="item-why">${txt(notes.why)}</p>` : ""}
      ${it.steps?.length ? `<ol class="steplist">${it.steps.map((s) => `<li>${txt(s)}</li>`).join("")}</ol>` : ""}
      ${prov}
      <div class="item-foot">${inboxSource(it, Boolean(prov))}${checked ? `<span class="src src-checked" title="The rule engine read the same date from this email or your profile">${icon("check", 13)}Date checked</span>` : ""}${it.ruleId && RULE_BY_ID[it.ruleId] ? `<span class="faint" style="font-size:12px">Rule: ${esc(RULE_BY_ID[it.ruleId].title)}</span>` : ""}</div>
    </div>
    <div class="item-side">
      ${it.amount ? `<span class="amount">${money(it.amount)}</span>` : valid ? countdown(it.date) : "<span></span>"}
      <button class="btn btn-sm" type="button" data-add="${idx}" ${status !== "add" ? "disabled" : ""}>${
        status === "added" ? `${icon("check", 14)}Added` : status === "on-timeline" ? `${icon("check", 14)}On timeline` : `${icon("plus", 14)}Add to timeline`
      }</button>
    </div>
  </article>`;
}

// Inbox cards say "Check with DSO" only where a DSO decides: immigration items, and employment items tied to a rule
// (CPT, OPT). Tax, scholarship, loan and fee items link their official source if they have one, else say where the
// item came from (nothing when the "From the email:" quote is already on the card).
function inboxSource(it, quoted) {
  const s = it.source || (it.ruleId && RULE_BY_ID[it.ruleId]?.source) || null;
  if (s?.status === "verified") return sourceChip(s, it);
  if (it.category === "immigration" || (it.category === "employment" && it.ruleId)) return sourceChip(s, it);
  if (s?.url && s.url !== "#")
    return `<a class="src" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.label)}">${icon("info", 13)}${esc(s.label)}${icon("external", 12)}</a>`;
  return quoted ? "" : `<span class="src">${icon("file", 13)}From the email</span>`;
}

// "From the email:" plus the pasted sentence this result came from, its date phrase highlighted (engine/provenance.js).
// Nothing when no sentence of the pasted text clears the bar.
function provenance(found, shown) {
  const p = sourceSentence(state.resultsText, found, shown);
  if (!p) return "";
  const s = p.sentence;
  const quote = p.start >= 0 ? `${esc(s.slice(0, p.start))}<mark>${esc(s.slice(p.start, p.end))}</mark>${esc(s.slice(p.end))}` : esc(s);
  // A quote that states the card's date proves it; one that doesn't is only the basis the date was worked out from.
  const label = p.start >= 0 ? "From the email:" : found.dateChecked ? "Date worked out by the rule engine from:" : "Related line in the email:";
  return `<p class="prov"><span class="prov-label">${label}</span> <q class="prov-quote term-skip" data-i18n-skip>${quote}</q></p>`;
}

function viewWhatIf() {
  const w = state.wi;
  return `
  <header class="page-head">
    <div>
      <p class="eyebrow">What-if simulator</p>
      <h1>What-if</h1>
      <p class="sub">The rule engine recomputes your OPT window, grace period, CPT deadline and address report as you edit.</p>
    </div>
    <button class="btn" type="button" data-act="wireset">${icon("refresh")}Reset to the demo plan</button>
  </header>
  <button class="wi-sum" id="wi-sum" type="button" data-act="wi-jump" aria-label="Jump to what changed">${icon("whatif", 15)}<span id="wi-sum-t" aria-live="polite"></span>${icon("down", 14)}</button>
  <div class="grid g-2" style="align-items:start">
    <div class="card">
      <div class="card-head"><h2>Your plan</h2></div>
      <div class="form-grid">
        ${dateField("programEnd", "Program end date", w.programEnd)}
        ${dateField("moveDate", "Move date", w.moveDate)}
        ${dateField("internshipStart", "Internship start", w.internshipStart)}
        ${dateField("plannedTrip", "Trip date", w.plannedTrip)}
        <div class="field">
          <span class="flabel" id="wi-cpt-t">CPT authorized</span>
          <label class="switch"><input type="checkbox" role="switch" id="wi-cpt" aria-labelledby="wi-cpt-t" aria-describedby="wi-cpt-l" ${w.cptAuthorized ? "checked" : ""}/><span id="wi-cpt-l">${w.cptAuthorized ? "Yes, in SEVIS" : "Not yet"}</span></label>
        </div>
        <div class="field">
          <label for="wi-hours">On-campus hours per week</label>
          <div class="range-row"><input type="range" id="wi-hours" min="0" max="30" step="1" value="${w.onCampusHours}"/><span class="range-val" id="wi-hours-v">${w.onCampusHours} h</span></div>
        </div>
      </div>
      <div id="wi-warn"></div>
    </div>
    <div class="card" id="wi-diff"></div>
  </div>
  <div class="card" style="margin-top:var(--s4)" id="wi-opt"></div>`;
}
const wiDefaults = () => ({ programEnd: PERSONA.programEnd, moveDate: "2026-12-02", internshipStart: PERSONA.internshipStart, plannedTrip: PERSONA.plannedTrip, cptAuthorized: PERSONA.cptAuthorized, onCampusHours: PERSONA.onCampusHours });
const WI_LABELS = { programEnd: "Program end", moveDate: "Move date", internshipStart: "Internship start", plannedTrip: "Trip departure", cptAuthorized: "CPT authorized", onCampusHours: "On-campus hours per week" };

const dateField = (k, label, v) =>
  `<div class="field"><label for="wi-${k}">${label}</label><input type="date" id="wi-${k}" data-wi="${k}" value="${esc(v || "")}"/></div>`;

function updateWhatIf(pulse = false) {
  const w = state.wi;
  const prof = { ...baseProfile(), ...w };
  const next = deriveDeadlines(prof, TODAY);
  const base = deriveDeadlines(baseProfile(), TODAY);
  const baseById = Object.fromEntries(base.map((b) => [b.id, b]));
  const nextIds = new Set(next.map((n) => n.id));
  const rows = [];
  for (const n of next) {
    const b = baseById[n.id];
    if (!b) rows.push({ kind: "new", it: n });
    else if (b.date !== n.date || b.title !== n.title || b.severity !== n.severity) rows.push({ kind: "moved", it: n, from: b });
  }
  for (const b of base) if (!nextIds.has(b.id)) rows.push({ kind: "gone", it: b });
  const def = wiDefaults();
  const fmt = (v) => (typeof v === "boolean" ? (v ? "yes" : "no") : String(v ?? ""));
  state.wiCtx = {
    changes: Object.keys(WI_LABELS).filter((k) => fmt(w[k]) !== fmt(def[k])).map((k) => ({ label: WI_LABELS[k], from: fmt(def[k]), to: fmt(w[k]) })),
    rows: rows.map((r) => ({ kind: r.kind, title: r.it.title, date: r.it.date, ...(r.kind === "moved" && r.from.date !== r.it.date ? { from: r.from.date } : {}) })),
    hours: Number(w.onCampusHours),
  };
  const sig = JSON.stringify(state.wiCtx);
  if (state.wiExplain && state.wiExplain.sig !== sig) state.wiExplain = null;
  state.wiSig = sig;

  const hours = Number(w.onCampusHours);
  const over = hours > 20;
  $("#wi-hours")?.classList.toggle("over", over);
  const hv = $("#wi-hours-v");
  if (hv) {
    hv.textContent = `${hours} h`;
    hv.classList.toggle("over", over);
  }
  // The trip keeps its length from My Documents; moving the departure here moves the return with it.
  const baseTrip = baseProfile();
  const tripReturn =
    isISO(baseTrip.plannedReturn) && isISO(baseTrip.plannedTrip) && isISO(w.plannedTrip)
      ? addDays(baseTrip.plannedReturn, daysBetween(baseTrip.plannedTrip, w.plannedTrip))
      : null;
  const lateTrip = tripAfterProgramEnd({ programEnd: w.programEnd, tripReturn });
  $("#wi-warn").innerHTML = [
    over
      ? `<div class="banner warn" style="margin:var(--s4) 0 0">${icon("alert", 18)}<div><strong>${hours} hours breaks the 20-hour limit.</strong> On-campus work may not exceed 20 hours a week while school is in session. Ask your supervisor to cap shifts today.</div></div>`
      : "",
    lateTrip
      ? `<div class="banner warn wi-trip-warn" style="margin:var(--s4) 0 0">${icon("alert", 18)}<div><strong>Your trip returns after your program ends.</strong> <span>Leaving the U.S. after your program ends usually ends F-1 status unless you're re-entering on approved OPT with your EAD and a job. Check with your DSO before you book.</span><div class="wi-trip-dates tnum">Program ends ${shortDate(w.programEnd)} · Trip returns ${shortDate(tripReturn)}</div></div></div>`
      : "",
  ].join("");

  const sum = $("#wi-sum");
  if (sum) {
    const n = rows.length;
    const verb = rows.every((r) => r.kind === "moved") ? "moved" : "changed";
    const parts = [
      n ? `${n} deadline${n > 1 ? "s" : ""} ${verb}` : "Same as the demo plan",
      over ? `${hours} h is over the 20 h limit` : "",
      lateTrip ? "Trip returns after program end" : "",
      isISO(w.programEnd) ? `OPT window ${shortDate(addDays(w.programEnd, -90))} – ${shortDate(addDays(w.programEnd, 60))}` : "No program end date",
    ];
    $("#wi-sum-t").textContent = parts.filter(Boolean).join(" · ");
    sum.classList.toggle("warn", over || lateTrip);
    if (pulse) {
      sum.classList.remove("pulse");
      void sum.offsetWidth;
      sum.classList.add("pulse");
    }
  }

  $("#wi-diff").innerHTML = `
    <div class="card-head"><h2>What changed <span class="hint tnum">${rows.length ? `${rows.length} ${rows.length === 1 ? "change" : "changes"}` : "No changes"}</span></h2>${
      rows.length || Number(w.onCampusHours) > 20
        ? aiButton("wi-explain", { busy: state.wiExplaining, since: state.wiSince, done: state.wiExplain, idle: "Explain with Qoder", again: "Explain again", busyText: "Explaining with Qoder" })
        : ""
    }</div>
    ${state.wiExplain ? aiAnswer(state.wiExplain, `<p class="ai-text">${esc(state.wiExplain.explanation)}</p>`, "wi-explain") : ""}
    ${
      rows.length
        ? `<ul class="diff">${rows
            .map(
              (r) => `<li><div style="min-width:0"><span class="tag ${r.kind}">${r.kind === "new" ? "New" : r.kind === "gone" ? "Removed" : "Moved"}</span>${txt(r.it.title)}
              ${r.kind === "moved" && r.from.title !== r.it.title ? `<div class="from">${txt(r.from.title)}</div>` : ""}</div>
              <div class="to">${r.kind === "moved" && r.from.date !== r.it.date ? `<div class="from">${shortDate(r.from.date)}</div>` : ""}<span ${r.kind === "gone" ? 'class="faint"' : ""}>${when(r.it.date)}</span></div></li>`,
            )
            .join("")}</ul>`
        : empty("check", "Same as the demo plan", "Edit a date or the toggles to see deadlines move.")
    }
    <div style="margin-top:var(--s4)">
      <div class="faint" style="font-size:12px;margin-bottom:var(--s2)">Deadlines from your plan</div>
      ${next
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((n) => `<div class="kv"><span>${txt(n.title)}</span><b>${shortDate(n.date)}</b></div>`)
        .join("")}
    </div>`;

  const end = w.programEnd;
  if (!isISO(end)) {
    $("#wi-opt").innerHTML = empty("calendar", "Add a program end date", "The OPT window is computed from it.");
    return;
  }
  const open = addDays(end, -90);
  const close = addDays(end, 60);
  const start = addDays([TODAY, open].sort()[0], -20);
  const finish = addDays([TODAY, close].sort()[1], 20);
  const span = daysBetween(start, finish);
  const pos = (x) => Math.min(97, Math.max(3, (daysBetween(start, x) / span) * 100));
  const toOpen = daysBetween(TODAY, open);
  $("#wi-opt").innerHTML = `
    <div class="card-head"><h2>OPT filing window</h2><span class="hint">90 days before to 60 days after program end</span></div>
    <div class="optbar" role="img" aria-label="OPT window from ${shortDate(open)} to ${shortDate(close)}">
      <div class="axis"></div>
      <div class="window" style="left:${pos(open)}%;width:${pos(close) - pos(open)}%"></div>
      <div class="mark" style="left:${pos(open)}%"><span class="lbl">Window opens</span><span class="dt">${shortDate(open)}</span><span class="tick"></span></div>
      <div class="mark" style="left:${pos(close)}%"><span class="lbl">Window closes</span><span class="dt">${shortDate(close)}</span><span class="tick"></span></div>
      <div class="mark bottom end" style="left:${pos(end)}%"><span class="lbl">Program end</span><span class="dt">${shortDate(end)}</span><span class="tick"></span></div>
      <div class="mark bottom today" style="left:${pos(TODAY)}%"><span class="lbl">Today</span><span class="dt">${shortDate(TODAY)}</span><span class="tick"></span></div>
    </div>
    <div class="grid g-3" style="margin-top:var(--s3)">
      <div><div class="faint" style="font-size:12px">Window opens</div><div class="tnum" style="font-weight:600">${when(open)}</div></div>
      <div><div class="faint" style="font-size:12px">Last day to file</div><div class="tnum" style="font-weight:600">${when(close)}</div></div>
      <div><div class="faint" style="font-size:12px">${toOpen > 0 ? "Days until you can file" : daysBetween(TODAY, close) >= 0 ? "Status" : "Status"}</div><div class="tnum" style="font-weight:600">${
        toOpen > 0 ? `${toOpen} days` : daysBetween(TODAY, close) >= 0 ? `<span style="color:var(--accent-text)">Window is open</span>` : `<span style="color:var(--red-text)">Window closed</span>`
      }</div></div>
    </div>`;
}

function progressOf(status) {
  if (!status) return 0;
  const m = /(\d+)\s*of\s*(\d+)/i.exec(status);
  if (m) return Math.round((Number(m[1]) / Number(m[2])) * 100);
  if (/not started/i.test(status)) return 0;
  if (/submit|done|paid|scheduled/i.test(status)) return 100;
  return 35;
}

/** Badge for a live, recorded or offline AI result: "Qoder · MiniMax-M4 · 12s", "Recorded live run · …" or "Runs in your browser". */
function aiBadge(r) {
  if (!r) return "";
  if (r.engine === "qoder" && r.recorded)
    return `<span class="ask-engine ask-engine-live" title="${esc(RECORDED_TITLE)}">${icon("spark", 12)}${esc(recordedLabel(r.recorded, r.model))}</span>`;
  if (r.engine === "qoder") {
    const secs = `${Math.max(1, Math.round((r.ms || 0) / 1000))}s`;
    const title = `MiniMax-M4 through the Qoder CLI${r.effort ? ` at ${r.effort} reasoning effort` : ""}${r.cached ? ", reused from a run a few minutes ago" : ""}. Checked against your data.`;
    return `<span class="ask-engine ask-engine-live" title="${esc(title)}">${icon("spark", 12)}Qoder · ${esc(r.model || "MiniMax-M4")} · ${secs}</span>`;
  }
  return `<span class="ask-engine" title="The offline engine wrote this in your browser">${icon("cpu", 12)}Runs in your browser</span>`;
}

/** An AI answer, marked as one everywhere: tinted panel, badge inside, polite live region on the answer only. */
function aiAnswer(r, inner, cls = "") {
  if (!r) return "";
  return `<div class="ai-answer ${cls}" role="status" aria-live="polite">
    <div class="ai-answer-head">${aiBadge(r)}</div>
    ${inner}
    ${r.reason ? `<p class="ai-reason">${esc(r.reason)}.</p>` : ""}
  </div>`;
}

/** AI button. While busy it stays focusable (aria-disabled) and counts seconds so a 15-60 s wait feels alive. */
function aiButton(act, { busy, since, done, idle, again, busyText, extra = "" }) {
  const live = state.engine === "qoder";
  const label = busy
    ? `<span class="spinner" aria-hidden="true"></span>${busyText}<span class="ai-elapsed tnum" data-since="${since || Date.now()}"></span>`
    : `${icon("spark")}${done ? again : live ? idle : idle.replace(/,? with Qoder/, "")}`;
  return `<button class="btn btn-sm ai-btn" type="button" data-act="${act}" ${extra} ${busy ? 'aria-disabled="true" aria-busy="true"' : ""}>${label}</button>`;
}

setInterval(() => {
  for (const el of document.querySelectorAll("[data-since]")) el.textContent = ` · ${Math.max(0, Math.round((Date.now() - Number(el.dataset.since)) / 1000))}s`;
}, 1000);

/** A short fingerprint of the open deadlines, so a plan or brief made for other data is not shown as current. */
const itemsSig = () =>
  openItems()
    .map((i) => `${i.id}:${i.date}:${i.status || ""}`)
    .join("|");

async function runAi(task, body) {
  if (state.agent?.runAiTask) return state.agent.runAiTask(task, body);
  const { TASKS } = await import("./engine/ai-tasks.js");
  const input = TASKS[task].parse(body);
  return input ? { ...TASKS[task].offline(input), engine: "offline", ms: 0 } : null;
}

function moneyPlanCard(items) {
  if (state.moneyReview && state.moneyReview.sig !== itemsSig()) state.moneyReview = null;
  const r = state.moneyReview;
  const live = state.engine === "qoder";
  const byId = Object.fromEntries(items.map((i) => [String(i.id), i]));
  const body = r
    ? aiAnswer(
        r,
        `<p class="ai-text">${esc(r.summary)}</p>${
          r.engine === "qoder" && r.summarySource === "rules"
            ? `<p class="ai-reason">This summary is from Anchor's rule engine, because Qoder's summary failed the checks. The ranked steps are from Qoder.</p>`
            : ""
        }
      <ol class="money-actions">${r.actions
        .map((a) => {
          const it = byId[a.itemId];
          return `<li><div class="ma-main"><b>${esc(a.action)}</b><span class="item-why">${esc(a.why)}</span></div>
            ${it ? `<div class="ma-meta"><span class="when tnum">${shortDate(it.date)}</span>${it.amount ? `<span class="amount">${money(it.amount)}</span>` : ""}</div>` : ""}</li>`;
        })
        .join("")}</ol>`,
      )
    : `<p class="muted" style="margin:0">${live ? "Qoder reads your bills, loan and scholarships and ranks what to do first. Takes 15 to 60 seconds." : "Ranks your bills, loan and scholarships by what to do first."}</p>`;
  return `<section class="card money-plan">
    <div class="card-head"><h2>Money plan</h2>${aiButton("money-review", { busy: state.moneyReviewing, since: state.moneySince, done: r, idle: "Review with Qoder", again: "Review again", busyText: "Reviewing with Qoder" })}</div>
    ${body}
  </section>`;
}

async function reviewMoneyNow() {
  if (state.moneyReviewing) return;
  state.moneyReviewing = true;
  state.moneySince = Date.now();
  if (route() === "money") render();
  const sig = itemsSig();
  try {
    // "Review again" asks the model for a new answer instead of replaying the cached one.
    const fresh = Boolean(state.moneyReview);
    if (state.agent?.reviewMoney) state.moneyReview = { ...(await state.agent.reviewMoney(allItems(), TODAY, { fresh })), sig };
    else {
      const m = await import("./engine/money-review.js");
      state.moneyReview = { ...m.reviewOffline(allItems(), TODAY), engine: "offline", ms: 0, sig };
    }
  } catch (err) {
    console.warn("Money review failed", err);
    toast("Review failed. Try again.", "error");
  } finally {
    state.moneyReviewing = false;
    if (route() === "money") render();
  }
}

function viewMoney() {
  const items = allItems();
  const sch = items.filter((i) => i.category === "scholarship");
  const moneyItems = items.filter((i) => i.category === "money");
  const loan = moneyItems.find((i) => /loan/i.test(i.title));
  const tuition = moneyItems.find((i) => /tuition/i.test(i.title));
  // Bills are certain and awards are not, so the two are never added into one total.
  const { owe, win } = moneySplit(items, TODAY);
  return `
  <header class="page-head">
    <div>
      <p class="eyebrow">Money</p>
      <h1>Money</h1>
      <p class="sub">F-1 students can't use FAFSA, so scholarships, loans and tuition timing carry more weight.</p>
    </div>
  </header>
  ${moneyPlanCard(items)}
  <section class="grid g-2">
    <div class="card"><div class="faint" style="font-size:12.5px">You owe in the next 30 days</div><div class="big" style="margin-top:4px">${money(owe.total)}</div>
      <div class="muted" style="font-size:13px;margin-top:6px">${owe.items.length ? owe.items.map((s) => `${esc(s.title.split(":")[0])}: ${money(s.amount)}`).join(" · ") : "Nothing due in 30 days."}</div></div>
    <div class="card"><div class="faint" style="font-size:12.5px">You could win</div><div class="big" style="margin-top:4px;color:var(--text)">${money(win.total)}</div>
      <div class="muted" style="font-size:13px;margin-top:6px">${win.items.length} open application${win.items.length === 1 ? "" : "s"}${win.soon ? ` · ${money(win.soon)} closes in the next 30 days` : ""}</div></div>
  </section>
  <div class="section-head"><h2>Scholarships</h2></div>
  <div class="card">
    ${
      sch.length
        ? `<div class="rows">${sch
            .map((s) => {
              const p = progressOf(s.status);
              return `<div class="row"><div style="min-width:0"><div class="item-title">${txt(s.title)}</div>
                <div class="item-meta"><span class="when">Due ${when(s.date)}</span>${riskPill(risk(s))}</div>
                <div class="prog-line"><div class="progress" aria-hidden="true"><span style="width:${p}%"></span></div><span class="prog-txt tnum">${p > 0 && p < 100 ? `<b>${p}%</b> · ` : ""}${s.status ? txt(s.status) : ""}</span></div></div>
                <div style="text-align:right"><div class="amount" style="font-size:18px">${s.amount ? money(s.amount) : "—"}</div></div></div>`;
            })
            .join("")}</div>`
        : empty("money", "No scholarships yet", "Paste a scholarship page in the Agent Inbox to add one.")
    }
  </div>
  <section class="grid g-2" style="margin-top:var(--s4)">
    <div class="card">
      <div class="card-head"><h2>Private loan</h2>${loan ? riskPill(risk(loan)) : ""}</div>
      ${
        loan
          ? `<div class="big">${money(loan.amount)}</div><div class="muted tnum" style="margin:4px 0 var(--s3)">Next payment ${when(loan.date)}</div>
        <div class="kv"><span>Autopay</span><b style="color:${/off/i.test(loan.status || "") ? "var(--amber-text)" : "inherit"}">${esc(loan.status || "")}</b></div>
        <div class="kv"><span>Cosigned</span><b>Yes</b></div>
        <p class="item-why">${txt(loan.why)}</p>`
          : empty("money", "No loan on file", "")
      }
    </div>
    <div class="card">
      <div class="card-head"><h2>Tuition</h2>${tuition ? riskPill(risk(tuition)) : ""}</div>
      ${
        tuition
          ? `<div class="big">${money(tuition.amount)}</div><div class="muted tnum" style="margin:4px 0 var(--s3)">Spring installment ${when(tuition.date)}</div>
        <div class="kv"><span>Status</span><b>${esc(tuition.status || "")}</b></div>
        <div class="kv"><span>Wire by</span><b>${shortDate(addDays(tuition.date, -7))}</b></div>
        <p class="item-why">${txt(tuition.why)}</p>`
          : empty("money", "No tuition on file", "")
      }
    </div>
  </section>`;
}

const watchKey = (w) => String(w.id || w.url || w.title).slice(0, 120);
const aiItems = () =>
  openItems()
    .filter((i) => daysBetween(TODAY, i.date) >= -7 && daysBetween(TODAY, i.date) <= 14)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 8)
    .map((i) => ({ id: String(i.id), title: i.title, date: i.date, severity: risk(i), ...(i.amount ? { amount: i.amount } : {}) }));

async function wiExplainNow() {
  if (state.wiExplaining || !state.wiCtx) return;
  state.wiExplaining = true;
  state.wiSince = Date.now();
  updateWhatIf();
  const sig = state.wiSig;
  try {
    const r = await runAi("whatif", { ...state.wiCtx, ...(state.wiExplain ? { fresh: true } : {}) });
    // Ignore a reply for inputs the student has already changed again.
    if (r && sig === state.wiSig) state.wiExplain = { ...r, sig };
  } catch (err) {
    console.warn("What-if explain failed", err);
    toast("Explanation failed. Try again.", "error");
  } finally {
    state.wiExplaining = false;
    if (route() === "whatif") updateWhatIf();
  }
}

async function aiBriefNow() {
  if (state.aiBriefing) return;
  state.aiBriefing = true;
  state.briefSince = Date.now();
  render();
  const sig = itemsSig();
  try {
    const updates = scoredWatch().slice(0, 2).map((w) => ({ title: w.title, tag: w.tag || "" }));
    const r = await runAi("brief", { today: TODAY, items: aiItems(), updates, ...(state.aiBrief ? { fresh: true } : {}) });
    state.aiBrief = r ? { ...r, sig } : null;
    if (!r) toast("Nothing urgent to brief on.");
  } catch (err) {
    console.warn("Brief failed", err);
    toast("Brief failed. Try again.", "error");
  } finally {
    state.aiBriefing = false;
    if (route() === "watch") render();
  }
}

async function watchExplainNow(key) {
  const w = scoredWatch().find((x) => watchKey(x) === key);
  if (!w || state.watchExplaining[key]) return;
  state.watchExplaining[key] = Date.now();
  render();
  try {
    const p = baseProfile();
    const fresh = Boolean(state.watchExplain[key]);
    state.watchExplain[key] = await runAi("watch-explain", {
      ...(fresh ? { fresh: true } : {}),
      today: TODAY,
      update: { id: w.id || "", title: w.title, body: w.body || "", tag: w.tag || "", date: w.date || "", why: w.why || "" },
      profile: { program: PERSONA.program, programEnd: p.programEnd, country: p.country, onOPT: Boolean(p.onOPT), tripDepart: p.plannedTrip, tripReturn: p.plannedReturn, visaExpires: loadDocuments()?.visa?.expires, i20TravelSigned: p.i20TravelSigned },
      items: aiItems(),
    });
  } catch (err) {
    console.warn("Explain failed", err);
    toast("Explanation failed. Try again.", "error");
  } finally {
    delete state.watchExplaining[key];
    if (route() === "watch") render();
  }
}

function morningBrief() {
  const open = openItems().filter((i) => daysBetween(TODAY, i.date) >= -14);
  const week = open.filter((i) => daysBetween(TODAY, i.date) <= 7);
  const pool = (week.length >= 3 ? week : open).slice();
  pool.sort((a, b) => (RISK_RANK[risk(a)] ?? 9) - (RISK_RANK[risk(b)] ?? 9) || a.date.localeCompare(b.date));
  return pool.slice(0, 3);
}

function viewWatch() {
  if (state.aiBrief && state.aiBrief.sig !== itemsSig()) state.aiBrief = null;
  const list = scoredWatch();
  const brief = morningBrief();
  return `
  <header class="page-head">
    <div>
      <p class="eyebrow">Watcher</p>
      <h1>Watcher</h1>
      <p class="sub">Anchor scans the Federal Register for F-1 and OPT changes and scores each one against your profile.</p>
    </div>
    <div class="scanline">
      <span class="tnum">${
        state.agent?.NO_SERVER
          ? state.watchSnapshotAt
            ? `Snapshot from ${new Date(state.watchSnapshotAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" })}`
            : "Saved snapshot"
          : `Last scan: ${state.lastScan.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`
      }</span>
      <button class="btn" type="button" data-act="scan" ${state.scanning ? "disabled" : ""}>${state.scanning ? `<span class="spinner"></span>Scanning` : `${icon("refresh")}Scan now`}</button>
    </div>
  </header>
  <div class="card brief" style="margin-bottom:var(--s4)">
    <div class="card-head"><h2>${icon("sun")}Morning brief</h2>${aiButton("ai-brief", { busy: state.aiBriefing, since: state.briefSince, done: state.aiBrief, idle: "Write with Qoder", again: "Write again", busyText: "Writing with Qoder" })}</div>
    ${state.aiBrief ? aiAnswer(state.aiBrief, `<p class="ai-text">${esc(state.aiBrief.brief)}</p>`) : ""}
    ${state.aiBrief ? `<details class="brief-list"><summary>${icon("chevron", 12)}Show the 3 items as a list</summary>` : ""}
    ${
      brief.length
        ? `<ol>${brief
            .map(
              (b) =>
                `<li><div><div style="font-weight:600">${txt(b.steps?.[0] || b.title)}</div><div class="muted" style="font-size:13px">${txt(b.title)} · <span class="tnum">${when(b.date)}</span></div></div></li>`,
            )
            .join("")}</ol>`
        : `<div class="muted">Nothing urgent this week. Enjoy it.</div>`
    }
    ${state.aiBrief ? "</details>" : ""}
  </div>
  <div class="watch">
    ${
      list.length
        ? list
            .map(
              (w) => `
      <article class="card watch-item">
        <div style="min-width:0">
          <div class="item-meta" style="margin:0 0 var(--s2)"><span class="pill plain cat">${icon("tag", 11)}${esc(w.tag || "Update")}</span><span class="when">${w.date ? when(w.date) : ""}</span></div>
          <h3>${esc(w.title)}</h3>
          ${w.body ? `<p class="item-why">${txt(w.body)}</p>` : ""}
          ${w.why ? `<div class="why-line">${icon("info", 14)}<span><strong>Why this matters to you:</strong> ${txt(w.why)}</span></div>` : ""}
          ${(() => {
            const r = state.watchExplain[watchKey(w)];
            if (!r) return "";
            const impact = { "affects-you": ["risk-high", "Affects you now"], watch: ["risk-medium", "Watch it"], "no-action": ["risk-low", "No action needed"] }[r.impact] || ["risk-medium", "Watch it"];
            return aiAnswer(r, `<p class="ai-text"><span class="pill ${impact[0]} ai-impact">${impact[1]}</span>${esc(r.explanation)}</p>`, "ai-explain");
          })()}
          <div class="item-foot">${w.url ? `<a class="src" href="${esc(w.url)}" target="_blank" rel="noopener">${icon("external", 12)}${esc(w.sourceLabel || "Source")}</a>` : `<span class="src">${esc(w.sourceLabel || "")}</span>`}${aiButton("watch-explain", { busy: state.watchExplaining[watchKey(w)], since: state.watchExplaining[watchKey(w)], done: state.watchExplain[watchKey(w)], idle: "What it means for me, with Qoder", again: "Explain again", busyText: "Reading with Qoder", extra: `data-key="${esc(watchKey(w))}"` })}</div>
        </div>
        <div class="rel" title="How closely this change matches your situation, out of 100"><strong>${Math.round(w.relevance || 0)}</strong><span>match for you</span>
          <div class="progress ${w.relevance >= 85 ? "" : w.relevance >= 60 ? "amber" : "blue"}"><span style="width:${Math.min(100, w.relevance || 0)}%"></span></div></div>
      </article>`,
            )
            .join("")
        : empty("watch", "No updates", "Scan again later.")
    }
  </div>`;
}

function renderAiStats() {
  const st = state.aiStats;
  const byTask = Object.fromEntries((st?.tasks || []).map((t) => [t.task, t]));
  const cell = (v) => (st ? `<span class="tnum">${v ?? "—"}</span>` : `<span class="faint">—</span>`);
  return `<div class="card-head"><h2>${st ? `${esc(st.model)} · ${st.engine === "qoder" ? "live" : "offline right now"}` : "MiniMax-M4 through the Qoder CLI"}</h2>
      <button class="btn btn-sm" type="button" data-act="ai-stats">${icon("refresh")}Refresh</button></div>
    <p class="item-why" style="margin-top:0">Each feature gets its own reasoning effort and output cap, so short writing tasks stay fast and extraction gets more thought. Identical requests are cached for 15 minutes. Every reply is checked against your data; a reply that fails the checks is replaced by the offline answer and counted below.</p>
    <div class="ai-table-wrap"><table class="ai-table">
      <thead><tr><th scope="col">Feature</th><th scope="col">Effort</th><th scope="col">Output cap</th>${st ? `<th scope="col">Live calls</th><th scope="col">Avg time</th><th scope="col">Cached</th><th scope="col">Corrected</th><th scope="col">Offline</th>` : ""}</tr></thead>
      <tbody>${AI_SETTINGS.map((s) => {
        const t = byTask[s.task] || {};
        // With no server there are no call stats, so the empty metric columns are left out instead of showing dashes.
        const metrics = st
          ? `<td>${cell(t.live)}</td><td>${cell(t.avgMs != null ? `${(t.avgMs / 1000).toFixed(1)} s` : null)}</td><td>${cell(t.cached)}</td><td>${cell(t.corrected)}</td><td>${cell(t.offline)}</td>`
          : "";
        return `<tr><th scope="row">${esc(s.label)}</th><td>${esc(s.effort)}</td><td class="tnum">${s.maxTokens.toLocaleString("en-US")} tokens</td>${metrics}</tr>`;
      }).join("")}</tbody>
    </table></div>
    ${st ? "" : `<p class="faint" style="font-size:12.5px;margin:var(--s3) 0 0">${recordedStatsLine(state.recordedStats)}</p>`}
    ${dateChecksBlock(state.recordedDates)}`;
}

// The rule engine's record on real model output: every deadline from the recorded live Agent Inbox runs, counted.
function dateChecksBlock(d) {
  if (!d || !d.total) return "";
  const cell = (n, label) => `<div class="dc-cell"><span class="dc-num tnum">${n}</span><span class="dc-label">${label}</span></div>`;
  return `<div class="date-checks">
      <h3>AI reads, code checks: the record</h3>
      <p class="item-why">In ${d.runs} recorded live Agent Inbox runs, MiniMax-M4 returned ${d.total} deadlines. The rule engine checked every date before it reached the timeline.</p>
      <div class="dc-row">${cell(d.confirmed, "matched an official rule")}${cell(d.corrected, "corrected by the rule engine")}${cell(d.stated, "stated in the email itself")}${cell(d.dropped, "dropped: no rule or email backs it")}</div>
    </div>`;
}

// On the public copy: say that the built-in samples replay recorded live runs, with their real count, time and date.
function recordedStatsLine(rs) {
  if (!rs) return "Live call stats appear when Anchor runs with its Qoder server. This public copy runs offline in your browser.";
  return `Live call stats appear when Anchor runs with its Qoder server. On this public copy, the built-in samples replay ${rs.count} recorded live runs (${esc(rs.model)} through the Qoder CLI, ${(rs.avgMs / 1000).toFixed(1)} s on average, recorded ${recordedDay(rs.last)}). Anything you type runs in your browser.`;
}

async function loadAiStats() {
  if (!state.agent?.fetchAiStats) return;
  state.aiStats = await state.agent.fetchAiStats();
  try {
    const { recordedSummary } = await import("./engine/replay.js");
    state.recordedDates = (await recordedSummary())?.dates || null;
  } catch {
    state.recordedDates = null;
  }
  if (!state.aiStats && state.agent.fetchRecordedSummary) state.recordedStats = await state.agent.fetchRecordedSummary();
  const el = $("#aistats");
  if (el) {
    el.innerHTML = renderAiStats();
    annotate(el);
  }
}

function viewAbout() {
  const nodes = [
    ["file", "Input", "Email, scholarship page, offer letter"],
    ["search", "Extract", "Dated obligations, amounts, who"],
    ["tag", "Classify", "Immigration, tax, money, school, work"],
    ["scale", "Ground", "Match official rules + primary source"],
    ["cpu", "Reason", "Rule engine derives deadlines, risk"],
    ["list", "Plan", "2-4 concrete next steps"],
    ["calendar", "Timeline", "Shield, countdowns, .ics"],
  ];
  return `
  <header class="page-head">
    <div>
      <p class="eyebrow">How it's built</p>
      <h1>How it's built</h1>
      <p class="sub">Every deadline is grounded in a cited rule. The model reads; a deterministic rule engine does the date math, so the dates are never hallucinated.</p>
    </div>
  </header>
  <div class="card">
    <div class="card-head"><h2>Agent pipeline</h2><span class="hint">The same steps run live on Qoder or offline</span></div>
    <div class="pipeline">
      ${nodes
        .map(
          (n, i) =>
            `${i ? `<div class="parrow">${icon("arrow", 16)}</div>` : ""}<div class="pnode ${i > 0 && i < 6 ? "hl" : ""}"><div class="pi">${icon(n[0], 16)}</div><strong>${n[1]}</strong><span>${n[2]}</span></div>`,
        )
        .join("")}
    </div>
  </div>
  <section class="grid g-3" style="margin-top:var(--s4)">
    <div class="card"><h3>Qoder agent (live)</h3><p class="item-why">With the local server running, ${AI_SETTINGS.length} features call MiniMax-M4 through the Qoder CLI in headless mode. Each returns strict JSON that Anchor checks against your own data before showing it.</p></div>
    <div class="card"><h3>In-browser agent</h3><p class="item-why">On the public static link, a deterministic in-browser extractor produces the same schema, so the demo never breaks.</p></div>
    <div class="card"><h3>Rule library</h3><p class="item-why">${Object.keys(RULE_BY_ID).length} F-1 rules with source links, each marked verified or check with your DSO.</p></div>
  </section>
  <div class="section-head"><h2>Live AI on Qoder</h2><span class="faint" style="font-size:12.5px">One gateway for every model call</span></div>
  <div class="card" id="aistats">${renderAiStats()}</div>
  <div class="section-head"><h2>Built with Qoder</h2><span class="faint" style="font-size:12.5px">Prompt log from the build</span></div>
  <div class="card" id="qlog">${renderLog()}</div>`;
}

function renderLog() {
  if (state.log === null) return `<div class="muted" style="display:flex;gap:8px;align-items:center"><span class="spinner"></span>Loading build log</div>`;
  const entries = state.log;
  if (!entries.length) return empty("about", "Build log not exported yet", "When <code>qoder-log.json</code> is published next to this page, the prompt timeline appears here.");
  return `<ol class="log">${entries
    .map((e, i) => {
      const title = e.step || e.title || e.name || e.task || `Step ${i + 1}`;
      const t = e.time || e.timestamp || e.date || e.at || "";
      const tool = e.tool || "";
      const prompt = String(e.prompt || e.input || e.text || "");
      const out = String(e.result || e.summary || e.output || e.outcome || "");
      const files = Array.isArray(e.files) ? e.files.filter(Boolean) : [];
      return `<li>
        <div class="log-head"><h3>${esc(title)}</h3><div class="log-meta">${tool ? `<span class="tool-badge">${icon("cpu", 12)}${esc(tool)}</span>` : ""}${t ? `<span class="lt tnum">${esc(fmtTime(t))}</span>` : ""}</div></div>
        ${out ? `<p class="item-why log-result">${txt(out)}</p>` : ""}
        ${prompt ? `<details class="log-prompt steps"><summary>${icon("chevron", 12)}Prompt</summary><pre>${esc(prompt)}</pre></details>` : ""}
        ${files.length ? `<div class="log-files">${files.map((f) => `<span class="src" title="${esc(f)}">${icon("file", 12)}<span>${esc(f)}</span></span>`).join("")}</div>` : ""}
      </li>`;
    })
    .join("")}</ol>`;
}
function fmtTime(t) {
  if (!t) return "";
  const d = new Date(t);
  if (isNaN(d)) return String(t);
  // One format for every entry: "Dec 4, 7:05 PM" (some browsers put a narrow space before PM).
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).replace(/\s+/g, " ");
}

async function loadLog() {
  for (const url of ["qoder-log.json"]) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const data = await res.json();
      const arr = Array.isArray(data) ? data : data.entries || data.log || data.prompts || data.steps || [];
      if (Array.isArray(arr) && arr.length) {
        state.log = arr;
        return;
      }
    } catch {}
  }
  state.log = [];
}

/* ---------- actions ---------- */
function exportICS() {
  const open = openItems();
  if (!open.length) return toast("Nothing open to export.", "error");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const escI = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Anchor//Status Timeline//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Anchor deadlines"];
  for (const it of open) {
    const desc = [
      humanDates(it.why),
      ...(it.steps || []).map((s, i) => `${i + 1}. ${humanDates(s)}`),
      it.source?.url && it.source.url !== "#" ? `Source: ${it.source.url}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${it.id}@anchor`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${it.date.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${addDays(it.date, 1).replace(/-/g, "")}`,
      `SUMMARY:${escI(it.title)}`,
      `DESCRIPTION:${escI(desc)}`,
      `CATEGORIES:${escI(it.category)}`,
      "BEGIN:VALARM",
      "TRIGGER:-P2D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escI(it.title)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "anchor-deadlines.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`Downloaded ${open.length} open deadlines. In Google Calendar, choose Settings, then Import.`);
}

function addResult(idx, quiet = false) {
  const it = state.results[idx];
  if (!it || state.resultAdded.has(idx) || !isISO(it.date)) return false;
  const existing = allItems();
  // Not marked as added: the card keeps saying it was already on the timeline.
  if (existing.some((e) => sameDeadline(it, e))) {
    if (!quiet) toast("Already on your timeline.");
    return false;
  }
  let id = it.id || `agent-${idx}`;
  if (existing.some((e) => e.id === id)) id = `agent-${Date.now().toString(36)}-${idx}`;
  const saved = { ...it, id, origin: "agent", steps: it.steps || [] };
  state.added.push(saved);
  state.fresh.add(id);
  state.resultAdded.add(idx);
  store.set("added", state.added);
  if (!quiet) toast(`Added “${humanDates(it.title)}” to your timeline.`, "ok", VIEW_FRESH);
  return true;
}

function revealResults() {
  requestAnimationFrame(() => {
    const head = $("#results-head");
    if (!head) return;
    head.scrollIntoView({ behavior: motion(), block: "start" });
    if (!document.activeElement || document.activeElement === document.body) head.querySelector("h2")?.focus({ preventScroll: true });
  });
}

function fitTrace() {
  requestAnimationFrame(() => {
    for (const d of $$("#trace .t-detail.clamp")) {
      const btn = d.nextElementSibling;
      if (btn && btn.classList.contains("t-more")) btn.hidden = d.scrollHeight <= d.clientHeight + 1;
    }
  });
}

function setTrace(i, patch) {
  state.trace[i] = { ...state.trace[i], ...patch };
  const li = $$("#trace li")[i];
  if (li) li.outerHTML = traceRow(state.trace[i], i);
  fitTrace();
}

async function runAgent() {
  const box = $("#agentInput");
  const text = (box?.value || state.draft).trim();
  if (!state.agent) return toast("The agent is offline right now.", "error");
  if (!text) {
    toast("Paste some text or pick a sample first.", "error");
    box?.focus();
    return;
  }
  if (state.running) return;
  state.draft = text;
  state.running = true;
  state.results = [];
  state.resultsText = text;
  state.resultAdded = new Set();
  state.lastRecorded = null;
  state.trace = STEP_NAMES.map(() => ({ status: "idle", detail: "" }));
  state.traceOpen = new Set();
  state.runStart = Date.now();
  clearInterval(state.runTimer);
  state.runTimer = setInterval(() => {
    const el = $("#elapsed");
    if (el) el.textContent = elapsedText();
  }, 1000);
  render();
  try {
    const res = await state.agent.runAgent(text, {
      today: TODAY,
      onStep: (s) => {
        if (typeof s?.index !== "number") return;
        setTrace(s.index, { status: s.status === "done" ? "done" : "running", detail: s.detail || "" });
      },
    });
    // A replayed recording is not a live server: keep the page's engine and show the recording's own label instead.
    if (res?.recorded) state.lastRecorded = { recorded: res.recorded, model: res.model };
    else state.engine = res?.engine || state.engine;
    // One card per deadline: two results that land on the same rule and date, or the same timeline entry, merge.
    state.results = Array.isArray(res?.items) ? uniqueShown(res.items, allItems()) : [];
    state.trace = state.trace.map((t) => ({ ...t, status: "done" }));
    // Count the offline trace from the cards as rendered (after the timeline merge), so its numbers match the screen.
    if (res?.engine !== "qoder") {
      const timeline = allItems();
      const details = retraceForShown(
        state.trace.map((t) => t.detail),
        state.results.map((it) => shownItem(it, timeline)),
        TODAY,
      );
      state.trace = state.trace.map((t, i) => ({ ...t, detail: details[i] }));
    }
    toast(state.results.length ? `Found ${state.results.length} deadline${state.results.length > 1 ? "s" : ""}.` : "No dated obligations found in that text.");
  } catch (err) {
    console.warn("Agent run failed", err);
    state.trace = state.trace.map((t) => (t.status === "running" ? { ...t, status: "idle", detail: "Stopped" } : t));
    toast("The agent hit an error. Try again.", "error");
  } finally {
    state.running = false;
    clearInterval(state.runTimer);
    state.runStart = 0;
    if (route() === "inbox") {
      render();
      if (state.results.length) revealResults();
    }
  }
}

async function scan() {
  if (state.scanning) return;
  state.scanning = true;
  render();
  let added = 0;
  try {
    const fresh = state.agent?.fetchWatch ? await state.agent.fetchWatch() : [];
    for (const f of Array.isArray(fresh) ? fresh : []) {
      if (f?.snapshotAt) state.watchSnapshotAt = f.snapshotAt;
      if (!f || !f.title) continue;
      const dup = state.watch.find((w) => (f.id && w.id === f.id) || (f.url && w.url === f.url));
      if (dup) Object.assign(dup, f);
      else {
        state.watch.push(f);
        added++;
      }
    }
    state.lastScan = new Date();
    toast(added ? `${added} new update${added > 1 ? "s" : ""} found.` : "Scan complete. No new updates.");
  } catch (err) {
    console.warn("Watch scan failed", err);
    toast("Scan failed. Showing saved updates.", "error");
  } finally {
    state.scanning = false;
    if (route() === "watch") render();
  }
}

/* ---------- render ---------- */
const route = () => {
  const h = (location.hash || "#today").slice(1);
  const r = ROUTE_ALIAS[h] || h;
  return ROUTES.some((x) => x.id === r) ? r : "today";
};

function navLink(x, r, urgent, narrow) {
  const badge =
    x.id === "today" && urgent
      ? `<span class="count" aria-label="${urgent} urgent">${urgent}</span>`
      : x.kbd && !narrow
        ? `<kbd aria-hidden="true">${x.kbd}</kbd>`
        : "";
  return `<a href="#${x.id}"${x.id === r ? ' aria-current="page"' : ""}${x.kbd ? ` aria-keyshortcuts="${x.kbd}"` : ""}>${icon(x.icon, 18)}<span>${narrow ? x.short || x.label : x.label}</span>${badge}</a>`;
}

function renderNav() {
  const r = route();
  const nav = $("#nav");
  const narrow = isNarrow();
  const urgent = openItems().filter((i) => ["overdue", "critical"].includes(risk(i)) && daysBetween(TODAY, i.date) <= 14).length;
  const active = document.activeElement;
  const focused = nav.contains(active) ? active.getAttribute("href") || "more" : null;

  if (narrow) {
    const rest = ROUTES.filter((x) => !x.primary);
    nav.innerHTML =
      ROUTES.filter((x) => x.primary)
        .map((x) => navLink(x, r, urgent, true))
        .join("") +
      `<button class="nav-more${rest.some((x) => x.id === r) ? " active" : ""}" type="button" data-act="more" aria-haspopup="dialog" aria-expanded="${sheetOpen()}" aria-controls="moreSheet">${icon("more", 18)}<span>More</span></button>`;
    if (!sheetOpen())
      $("#moreSheet").innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="moreTitle">
        <div class="sheet-head"><h2 id="moreTitle">More</h2><button class="icon-btn" type="button" data-act="more-close" aria-label="Close menu">${icon("x", 16)}</button></div>
        <nav class="sheet-nav" aria-label="More pages">${rest
          .map(
            (x) =>
              `<a href="#${x.id}"${x.id === r ? ' aria-current="page"' : ""}><span class="s-ic">${icon(x.icon, 18)}</span><span><strong>${esc(x.label)}</strong><small>${esc(x.desc || "")}</small></span>${icon("chevron", 16)}</a>`,
          )
          .join("")}</nav>
      </div>`;
  } else {
    closeSheet(false);
    const groups = [...new Set(ROUTES.map((x) => x.group))];
    nav.innerHTML = groups
      .map(
        (g, gi) =>
          `<div class="nav-group" role="group" aria-labelledby="navg-${gi}"><div class="nav-label" id="navg-${gi}">${esc(g)}</div>${ROUTES.filter((x) => x.group === g)
            .map((x) => navLink(x, r, urgent, false))
            .join("")}</div>`,
      )
      .join("");
  }

  if (focused) (focused === "more" ? $(".nav-more") : nav.querySelector(`a[href="${focused}"]`))?.focus({ preventScroll: true });
}

/* ---------- phone "More" sheet ---------- */
const sheetOpen = () => !$("#moreSheet").hidden;
function openSheet() {
  const wrap = $("#moreSheet");
  if (!wrap.hidden) return;
  wrap.hidden = false;
  document.documentElement.classList.add("sheet-open");
  $(".app").inert = true;
  $(".nav-more")?.setAttribute("aria-expanded", "true");
  (wrap.querySelector('[aria-current="page"]') || wrap.querySelector("a"))?.focus();
}
function closeSheet(refocus = true) {
  const wrap = $("#moreSheet");
  if (wrap.hidden) return;
  wrap.hidden = true;
  document.documentElement.classList.remove("sheet-open");
  $(".app").inert = false;
  const more = $(".nav-more");
  more?.setAttribute("aria-expanded", "false");
  if (refocus) more?.focus({ preventScroll: true });
}

function renderTheme() {
  const t = document.documentElement.dataset.theme;
  const btns = $$("[data-act='theme'], #themeToggle");
  for (const b of btns) b.innerHTML = icon(t === "dark" ? "sun" : "moon", 16);
  document.querySelector('meta[name="theme-color"]').content = t === "dark" ? "#0d131f" : "#f2f4f7";
}

// A re-render replaces #main, so remember which control had focus and hand it back afterwards.
function focusMemo(main) {
  const el = document.activeElement;
  if (!el || !main.contains(el)) return null;
  let sel = el.id ? `#${CSS.escape(el.id)}` : null;
  for (const k of ["filter", "sample", "done", "add", "act", "wi"])
    if (!sel && el.dataset[k] !== undefined) sel = `[data-${k}="${CSS.escape(el.dataset[k])}"]`;
  if (!sel) return null;
  const text = el.matches("textarea, input[type='text'], input:not([type])");
  return { sel, idx: $$(sel, main).indexOf(el), range: text ? [el.selectionStart, el.selectionEnd] : null };
}
function restoreFocus(main, memo) {
  const el = memo && $$(memo.sel, main)[memo.idx];
  if (!el || el.disabled) return;
  el.focus({ preventScroll: true });
  if (memo.range) el.setSelectionRange(...memo.range);
}

let lastHash = null;
function render() {
  const r = route();
  const main = $("#main");
  const views = { today: viewToday, inbox: viewInbox, whatif: viewWhatIf, money: viewMoney, watch: viewWatch, about: viewAbout };
  for (const [id, f] of Object.entries(FEATURES)) views[id] = () => f.view(featureCtx());
  const changed = r !== lastRoute;
  const hashChanged = location.hash !== lastHash;
  lastHash = location.hash;
  const scrollY = window.scrollY;
  const draft = $("#agentInput")?.value;
  if (draft !== undefined) state.draft = draft;
  const memo = changed ? null : focusMemo(main);
  const mobileTop = `<div class="mobile-top"><div class="brand"><span class="brand-mark" aria-hidden="true">${icon("today", 18).replace(P.today, '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M5 15c0 3.3 3.1 6 7 6s7-2.7 7-6"/>')}</span><div class="brand-text"><strong>Anchor</strong><span>Demo data · ${LIVE_CLOCK ? "live clock" : "clock set to"} ${esc(utcDate(TODAY, { weekday: "short", month: "short", day: "numeric", year: "numeric" }))}</span></div></div><div class="top-actions">${langButton()}<button class="icon-btn" type="button" data-act="theme" aria-label="Toggle light and dark theme"></button></div></div>`;
  main.innerHTML = `${mobileTop}${r === "today" && !introHidden() ? introStrip() : demoBanner()}<div class="${changed ? "view" : ""}">${views[r]()}</div>`;
  renderNav();
  renderTheme();
  if (r === "whatif") updateWhatIf();
  if (r === "inbox") fitTrace();
  if (r === "inbox" && state.autoSample) {
    const id = state.autoSample;
    state.autoSample = null;
    autoRunSample(id);
  }
  if (r === "about" && changed) loadAiStats();
  restoreFocus(main, memo);
  if (FEATURES[r]?.mount) {
    try {
      FEATURES[r].mount($("#main"), featureCtx());
    } catch (err) {
      console.error("feature mount failed", r, err);
    }
  }
  annotate($("#main"));
  const bar = $(".ring .bar");
  if (bar) {
    if (changed) requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.strokeDashoffset = bar.dataset.target)));
    else {
      bar.style.transition = "none";
      bar.style.strokeDashoffset = bar.dataset.target;
    }
  }
  if (changed) {
    window.scrollTo(0, 0);
    lastRoute = r;
  } else window.scrollTo(0, scrollY);
  if (r === "today") {
    const jump = state.jumpFresh;
    const target = jump ? $(".item.fresh") : hashChanged && location.hash === "#timeline" ? $("#timeline-head") : null;
    if (target) requestAnimationFrame(() => target.scrollIntoView({ behavior: motion(), block: jump ? "center" : "start" }));
    // Fresh markers survive until Today has actually shown them.
    state.fresh.clear();
    state.jumpFresh = false;
  }
}

/* ---------- events ---------- */
function markSample(id) {
  state.sample = id;
  for (const b of $$("[data-sample]")) b.setAttribute("aria-pressed", String(b.dataset.sample === id));
}

document.addEventListener("click", (e) => {
  // The language toggle translates the page in place; re-render after it so glossary-split sentences translate whole.
  if (e.target.closest?.("[data-lang-toggle]")) setTimeout(() => render(), 0);
  if (e.target.closest("a.skip")) {
    // The hash router would treat #main as an unknown route and jump to Today.
    e.preventDefault();
    $("#main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return;
  }
  if (sheetOpen() && (e.target.id === "moreSheet" || e.target.closest("#moreSheet a"))) {
    closeSheet();
    return;
  }
  const t = e.target.closest("[data-act],[data-filter],[data-sample],[data-add]");
  if (!t) return;
  if (t.dataset.act === "intro-hide") {
    try {
      localStorage.setItem("anchor.introHidden", "1");
    } catch {}
    render();
    return;
  }
  if (t.dataset.act === "intro-run") {
    state.autoSample = "offer";
    location.hash = "#inbox";
    return;
  }
  if (t.dataset.act === "trace-more") {
    const i = Number(t.dataset.idx);
    state.traceOpen = state.traceOpen || new Set();
    if (state.traceOpen.has(i)) state.traceOpen.delete(i);
    else state.traceOpen.add(i);
    const li = $$("#trace li")[i];
    if (li) li.outerHTML = traceRow(state.trace[i], i);
    $(`[data-act="trace-more"][data-idx="${i}"]`)?.focus();
    return;
  }
  if (t.dataset.filter) {
    state.filter = t.dataset.filter;
    render();
    return;
  }
  if (t.dataset.sample) {
    const s = SAMPLES.find((x) => x.id === t.dataset.sample);
    if (!s || state.running) return;
    state.draft = s.text;
    const box = $("#agentInput");
    if (box) {
      box.value = s.text;
      box.scrollTop = 0;
    }
    markSample(s.id);
    runAgent();
    return;
  }
  if (t.dataset.add !== undefined) {
    addResult(Number(t.dataset.add));
    render();
    return;
  }
  const act = t.dataset.act;
  if (act === "ics") exportICS();
  else if (act === "money-review") reviewMoneyNow();
  else if (act === "ai-brief") aiBriefNow();
  else if (act === "ai-stats") loadAiStats();
  else if (act === "wi-explain") wiExplainNow();
  else if (act === "watch-explain") watchExplainNow(t.dataset.key);
  else if (act === "dso-email") {
    // Travel check owns the drafted email; ask it to open the draft as soon as it renders.
    sessionStorage.setItem("anchor.openDsoEmail", "1");
    location.hash = "#travel";
  }
  else if (act === "run") runAgent();
  else if (act === "clear") {
    state.draft = "";
    markSample(null);
    const box = $("#agentInput");
    if (box) {
      box.value = "";
      box.focus();
    }
    syncComposer();
  } else if (act === "addall") {
    let n = 0;
    for (const i of addAllPlan(state.results, allItems(), state.resultAdded).add) n += addResult(i, true) ? 1 : 0;
    if (n) toast(`Added ${n} item${n > 1 ? "s" : ""} to your timeline.`, "ok", VIEW_FRESH);
    else toast("Everything is already on your timeline.");
    render();
    if (!document.activeElement || document.activeElement === document.body) $("#results-head h2")?.focus({ preventScroll: true });
  } else if (act === "view-fresh") {
    state.jumpFresh = true;
    state.filter = "all";
    t.closest(".toast")?.remove();
    if (location.hash === "#today") {
      e.preventDefault();
      render();
    }
  } else if (act === "more") openSheet();
  else if (act === "more-close") closeSheet();
  else if (act === "wi-jump") $("#wi-diff")?.scrollIntoView({ behavior: motion(), block: "start" });
  else if (act === "scan") scan();
  else if (act === "theme") toggleTheme();
  else if (act === "demo-reset") resetDemo();
  else if (act === "wireset") {
    state.wi = wiDefaults();
    render();
    toast("Reset to the demo plan.");
  }
});

document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches("[data-done]")) toggleDone(t.dataset.done, t.checked);
  else if (t.matches("[data-wi]")) {
    state.wi[t.dataset.wi] = t.value;
    updateWhatIf(true);
  } else if (t.id === "wi-cpt") {
    state.wi.cptAuthorized = t.checked;
    $("#wi-cpt-l").textContent = t.checked ? "Yes, in SEVIS" : "Not yet";
    updateWhatIf(true);
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "wi-hours") {
    state.wi.onCampusHours = Number(t.value);
    updateWhatIf(true);
  } else if (t.matches("[data-wi]") && isISO(t.value)) {
    state.wi[t.dataset.wi] = t.value;
    updateWhatIf(true);
  } else if (t.id === "agentInput") {
    state.draft = t.value;
    syncComposer();
    if (state.sample && SAMPLES.find((x) => x.id === state.sample)?.text !== t.value) markSample(null);
  }
});

document.addEventListener("keydown", (e) => {
  if (sheetOpen()) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeSheet();
    } else if (e.key === "Tab") {
      const stops = $$("#moreSheet a, #moreSheet button");
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    return;
  }
  const tag = (e.target.tagName || "").toLowerCase();
  const typing = tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable;
  if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    if (route() !== "inbox") location.hash = "#inbox";
    setTimeout(() => $("#agentInput")?.focus(), route() === "inbox" ? 0 : 30);
  }
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.id === "agentInput") {
    e.preventDefault();
    runAgent();
  }
});

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("anchor.theme", next);
  } catch {}
  renderTheme();
}
$("#themeToggle").addEventListener("click", toggleTheme);
window.addEventListener("hashchange", () => {
  closeSheet();
  render();
});
let lastNarrow = isNarrow();
window.addEventListener("resize", () => {
  const n = isNarrow();
  if (n !== lastNarrow) {
    lastNarrow = n;
    renderNav();
  }
});

/* ---------- boot ---------- */
for (const el of $$("[data-clock]")) el.textContent = clockLabel();
render();
initI18n();

(async () => {
  const mod = await import("./engine/agent.js").catch(() => null);
  state.agent = mod && typeof mod.runAgent === "function" ? mod : null;
  state.agentLoaded = true;
  if (state.agent?.agentStatus) {
    try {
      const s = await state.agent.agentStatus();
      state.engine = s?.engine === "qoder" ? "qoder" : "offline";
    } catch {
      state.engine = "offline";
    }
  } else state.engine = "offline";
  if (["inbox", "money", "travel", "watch", "whatif", "about"].includes(route())) render();
  // Opened straight on "How it's built": its stats waited for the agent module, so load them now.
  if (route() === "about") loadAiStats();
  if (state.agent?.fetchWatch) {
    try {
      const fresh = await state.agent.fetchWatch();
      for (const f of Array.isArray(fresh) ? fresh : []) {
        if (f?.snapshotAt) state.watchSnapshotAt = f.snapshotAt;
        if (f?.title && !state.watch.some((w) => (f.id && w.id === f.id) || (f.url && w.url === f.url))) state.watch.push(f);
      }
      state.lastScan = new Date();
      if (route() === "watch") render();
    } catch {}
  }
})();

loadLog().then(() => {
  const el = $("#qlog");
  if (el) el.innerHTML = renderLog();
});
