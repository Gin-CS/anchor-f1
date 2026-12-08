// Ask Anchor: a chat grounded only in the official rule library and the student's own deadlines.
import { answerOffline, buildProfile } from "../engine/ask-offline.js";
import { travelCheck } from "../engine/travel.js";
import { recordedLabel, RECORDED_TITLE, STATIC_BADGE, STATIC_BADGE_TITLE } from "../engine/replay.js";

const TRAVEL_RULES = new Set(["visa-stamp", "i20-travel", "passport-validity", "avr", "five-month-absence"]);
const TRAVEL_WORDS = /\b(travel|trip|fly|flight|home|abroad|leave|re-?enter|come back|winter break)\b|回国|回家|旅行|出国|机票/i;

// For a travel question with a trip on file, lead with the same verdict Travel check shows.
// Only when the main citation is a travel rule, so "work hours during winter break" never opens with a trip verdict.
export function tripLead(question, result, ctx) {
  const trip = ctx.documents?.trip;
  if (!trip || !TRAVEL_WORDS.test(question) || !TRAVEL_RULES.has((result.citations || [])[0])) return "";
  try {
    const r = travelCheck({ documents: ctx.documents, trip, today: ctx.today, programEnd: ctx.documents?.i20?.programEnd || ctx.persona?.programEnd });
    const fails = r.checks.filter((c) => c.status === "fail").map((c) => c.label);
    const where = trip.destination ? ` to ${trip.destination}` : "";
    if (r.verdict === "go") return `Yes: your trip${where} passes every re-entry check.`;
    if (!fails.length) return `Probably, with care: your trip${where} has items to double-check in Travel check.`;
    return `Not yet: your trip${where} fails ${fails.length} re-entry ${fails.length === 1 ? "check" : "checks"} (${fails.join(", ")}). Travel check has the fix plan.`;
  } catch {
    return "";
  }
}

export const meta = { id: "ask", label: "Ask Anchor" };

export const SUGGESTIONS = [
  "Can I fly home to Taiwan for winter break?",
  "How many hours can I work on campus?",
  "When can I apply for OPT?",
  "My visa stamp expired. Am I out of status?",
  "Do I have to file taxes with no income?",
];
const FOOTER = "Answers come only from the cited official rules. Not legal advice.";
const MAX_QUESTION = 500;
const MAX_ITEMS = 30;

// Module-level so the conversation survives re-renders and route changes for the session.
let convo = [];
let pending = null;
let draft = "";
let latestCtx = null;
let listeners = null;
let ticker = null;
let agentMod = null;
let engineSeen = null;
let probing = null;

/* ---------- engine ---------- */

// ctx is a snapshot taken at render time; opened directly on #ask it can still say "checking" with no agent.
const engineOf = (ctx) => {
  if (engineSeen) return engineSeen;
  return ctx.engine === "checking" || !ctx.engine ? engineSeen || "checking" : ctx.engine;
};
const askFn = (ctx) => ctx.agent?.askAnchor || agentMod?.askAnchor || null;

function setEngine(engine) {
  engineSeen = engine;
  const slot = document.querySelector("[data-ask-engine]");
  if (slot && latestCtx) slot.innerHTML = engineBadge(latestCtx);
}

// The shared status check gives up after 4 s, but the server's own CLI probe can take longer. Ask once more, patiently.
function recheckEngine() {
  if (agentMod?.NO_SERVER) return;
  fetch("api/health", { cache: "no-store", signal: AbortSignal.timeout(25_000) })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => data?.engine === "qoder" && setEngine("qoder"))
    .catch(() => {});
}

function watchEngine() {
  if (engineSeen || probing) return;
  const started = Date.now();
  probing = import("../engine/agent.js")
    .then((mod) => {
      agentMod = mod;
      return mod.agentStatus();
    })
    .then((status) => (status?.engine === "qoder" ? "qoder" : "offline"))
    .catch(() => "offline")
    .then((engine) => {
      probing = null;
      setEngine(engine);
      // A fast "offline" means there is no server (static hosting); only a slow one is worth a second look.
      if (engine === "offline" && agentMod && Date.now() - started > 3000) recheckEngine();
    });
}

/* ---------- rendering ---------- */

function engineBadge(ctx) {
  const engine = engineOf(ctx);
  if (engine === "qoder") return `<span class="engine live" title="Answers come from MiniMax-M4 through the Qoder CLI"><span class="dot"></span>Qoder · MiniMax-M4 · live</span>`;
  if (engine === "checking") return `<span class="engine"><span class="spinner" style="width:10px;height:10px"></span>Checking engine</span>`;
  if (ctx.agent?.NO_SERVER || agentMod?.NO_SERVER)
    return `<span class="engine" title="${ctx.h.esc(STATIC_BADGE_TITLE)}"><span class="dot"></span>${ctx.h.esc(STATIC_BADGE)}</span>`;
  return `<span class="engine" title="Answers come from the built-in retrieval engine"><span class="dot"></span>Runs in your browser</span>`;
}

const chipsHTML = (ctx) => SUGGESTIONS.map((q) => `<button class="chip ask-chip" type="button" data-ask-q="${ctx.h.esc(q)}">${ctx.h.esc(q)}</button>`).join("");

function emptyHTML(ctx) {
  const { esc, icon } = ctx.h;
  const first = String(ctx.persona?.name || "").split(" ")[0];
  const count = Object.keys(ctx.rules || {}).length;
  return `<div class="ask-empty">
    <span class="ask-avatar" aria-hidden="true">${icon("ask", 18)}</span>
    <h2>${first ? `Hi ${esc(first)}. ` : ""}What do you want to know?</h2>
    <p class="muted">I answer from ${count} official F-1 rules and your own dates. If the rules don't cover it, I'll say so and point you to your DSO.</p>
    <div class="ask-suggest" role="group" aria-label="Suggested questions">
      ${chipsHTML(ctx)}
    </div>
  </div>`;
}

function answerHTML(msg, ctx) {
  const { esc, icon, sourceChip, shortDate, relDays } = ctx.h;
  const { result } = msg;
  const rules = result.citations.map((id) => ctx.rules?.[id]).filter(Boolean);
  const live = result.engine === "qoder";
  const seconds = Number.isFinite(result.ms) ? Math.max(1, Math.round(result.ms / 1000)) : null;

  const cites = rules.length
    ? `<ul class="ask-cites" aria-label="Official sources">${rules
        .map((rule) => `<li><span class="ask-cite-title">${icon("scale", 13)}<span>${esc(rule.title)}</span></span>${sourceChip(rule.source)}</li>`)
        .join("")}</ul>
      <details class="ask-quotes"><summary>${icon("chevron", 12)}Official wording</summary>${rules
        .map((rule) => `<blockquote>“${esc(rule.quote)}”<cite>${esc(rule.source?.label || "")}</cite></blockquote>`)
        .join("")}</details>`
    : "";
  const related = msg.related.length
    ? `<div class="ask-related"><span class="ask-label">Your related deadlines</span>${msg.related
        .map(
          (item) =>
            `<a class="ask-rel" href="#today"><span class="ask-rel-date tnum">${esc(shortDate(item.date))}</span><span class="ask-rel-title">${esc(item.title)}</span><span class="ask-rel-when">${esc(relDays(item.date))}</span>${icon("arrow", 13)}</a>`,
        )
        .join("")}</div>`
    : "";
  const confidence =
    result.confidence === "high" && rules.length
      ? `<span class="pill plain ask-conf ask-conf-high">${icon("shield", 12)}Grounded in ${rules.length} official rule${rules.length > 1 ? "s" : ""}</span>`
      : `<span class="pill plain ask-conf ask-conf-check">${icon("info", 12)}Check with DSO</span>`;
  const engine = live && result.recorded
    ? `<span class="ask-engine ask-engine-live" title="${esc(RECORDED_TITLE)}">${icon("spark", 12)}${esc(recordedLabel(result.recorded, result.model))}</span>`
    : live
      ? `<span class="ask-engine ask-engine-live">${icon("spark", 12)}Qoder · ${ctx.h.esc(result.model || "MiniMax-M4")}${seconds ? ` · ${seconds}s` : ""}</span>`
      : `<span class="ask-engine">${icon("cpu", 12)}Runs in your browser</span>`;
  const fallback =
    !live && msg.expectedLive && result.reason
      ? `<p class="ask-fallback">${icon("offline", 13)}<span>Live AI is unavailable right now, so the offline rule engine answered. Same rules, same sources.</span></p>`
      : "";

  // Lead with the first sentence in bold so the verdict reads at a glance, then the detail.
  const text = String(result.answer || "");
  const cut = text.search(/[.!?](\s|$)/);
  let lead = cut > 0 && cut < text.length - 2 ? text.slice(0, cut + 1) : text;
  let rest = lead === text ? "" : text.slice(cut + 1).trim();
  if (result.lead) {
    lead = result.lead;
    rest = text;
  }
  return `<p class="ask-text"><span class="sr-only">Anchor answered: </span><strong class="ask-lead">${esc(lead)}</strong>${rest ? ` ${esc(rest)}` : ""}</p>${cites}${related}<div class="ask-meta">${confidence}${engine}</div>${fallback}`;
}

function msgHTML(msg, index, ctx) {
  const { esc, icon } = ctx.h;
  if (msg.role === "user")
    return `<div class="ask-msg ask-user" data-ask-i="${index}"><div class="ask-bubble"><span class="sr-only">You asked: </span>${esc(msg.text)}</div></div>`;
  return `<div class="ask-msg ask-anchor" data-ask-i="${index}"><span class="ask-avatar" aria-hidden="true">${icon("ask", 16)}</span><div class="ask-bubble">${answerHTML(msg, ctx)}</div></div>`;
}

// Live answers count from the start; an offline answer is instant, so only show seconds if it is not.
function elapsedText() {
  const seconds = Math.floor((Date.now() - (pending?.startedAt || Date.now())) / 1000);
  return pending?.live || seconds >= 2 ? `${seconds}s` : "";
}

function pendingHTML(ctx) {
  const label = pending.live ? "Thinking with Qoder…" : "Searching the rule library…";
  return `<div class="ask-msg ask-anchor ask-pending"><span class="ask-avatar" aria-hidden="true">${ctx.h.icon("ask", 16)}</span><div class="ask-bubble"><span class="ask-dots" aria-hidden="true"><i></i><i></i><i></i></span><span data-ask-label>${label}</span><span class="ask-elapsed tnum" data-ask-elapsed aria-hidden="true">${elapsedText()}</span></div></div>`;
}

function threadHTML(ctx) {
  if (!convo.length && !pending) return emptyHTML(ctx);
  return convo.map((msg, i) => msgHTML(msg, i, ctx)).join("") + (pending ? pendingHTML(ctx) : "");
}

export function view(ctx) {
  latestCtx = ctx;
  const { esc, icon } = ctx.h;
  const busy = pending ? "disabled" : "";
  return `
  <header class="page-head">
    <div>
      <p class="eyebrow">Ask Anchor</p>
      <h1>Ask Anchor</h1>
      <p class="sub">Short answers based only on Anchor's official rule library and your own deadlines. Every answer shows its source.</p>
    </div>
    <div class="ask-head"><span data-ask-engine>${engineBadge(ctx)}</span><button class="btn btn-ghost btn-sm" type="button" data-ask-clear ${convo.length && !pending ? "" : "hidden"}>Clear</button></div>
  </header>
  <section class="card ask-card" aria-label="Ask Anchor chat">
    <div class="ask-thread" id="askThread" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation with Anchor">${threadHTML(ctx)}</div>
    <div class="ask-suggest ask-more" role="group" aria-label="More sample questions" data-ask-more ${convo.length || pending ? "" : "hidden"}>${chipsHTML(ctx)}</div>
    <form class="ask-composer" data-ask-form>
      <label class="sr-only" for="askInput">Your question for Anchor</label>
      <textarea id="askInput" rows="1" maxlength="${MAX_QUESTION}" placeholder="Ask about work, travel, OPT…" enterkeyhint="send" ${busy}>${esc(draft)}</textarea>
      <button class="btn btn-primary ask-send" type="submit" aria-label="Send question" ${busy}>${icon("arrow", 16)}</button>
    </form>
    <p class="ask-foot"><span>${FOOTER}</span><span class="ask-hint" aria-hidden="true"><span class="kbd">Enter</span> to send · <span class="kbd">Shift</span> <span class="kbd">Enter</span> for a new line</span></p>
  </section>`;
}

export function items() {
  return [];
}

/* ---------- behavior ---------- */

function autosize(box) {
  box.style.height = "auto";
  box.style.height = `${Math.min(box.scrollHeight + 2, 160)}px`;
}

// Appends only what is new, so open details stay open and screen readers hear just the new message.
function paint({ scroll = false, focus = false } = {}) {
  const thread = document.getElementById("askThread");
  const ctx = latestCtx;
  if (!thread || !ctx) return false;

  thread.querySelectorAll(".ask-pending, .ask-empty").forEach((node) => node.remove());
  if (!convo.length && !pending) thread.innerHTML = emptyHTML(ctx);
  else {
    let have = thread.querySelectorAll("[data-ask-i]").length;
    if (have > convo.length) {
      thread.innerHTML = "";
      have = 0;
    }
    const fresh = convo.slice(have).map((msg, k) => msgHTML(msg, have + k, ctx)).join("");
    thread.insertAdjacentHTML("beforeend", fresh + (pending ? pendingHTML(ctx) : ""));
  }

  const box = document.getElementById("askInput");
  const send = document.querySelector(".ask-send");
  const clear = document.querySelector("[data-ask-clear]");
  if (box) {
    box.disabled = Boolean(pending);
    if (box.value !== draft) box.value = draft;
    autosize(box);
    if (focus && !pending && window.matchMedia("(hover: hover)").matches) box.focus({ preventScroll: true });
  }
  if (send) send.disabled = Boolean(pending);
  if (clear) clear.hidden = !convo.length || Boolean(pending);
  // Once the empty state is gone, keep the sample questions under the conversation so a second one is one click away.
  const more = document.querySelector("[data-ask-more]");
  if (more) more.hidden = !convo.length && !pending;
  if (scroll) {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    thread.lastElementChild?.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" });
  }
  return true;
}

function stopTicker() {
  clearInterval(ticker);
  ticker = null;
}

function startTicker() {
  if (ticker || !pending) return;
  ticker = setInterval(() => {
    if (!pending) return stopTicker();
    const el = document.querySelector("[data-ask-elapsed]");
    if (el) el.textContent = elapsedText();
  }, 500);
}

function openItems(ctx) {
  let done = [];
  try {
    done = JSON.parse(localStorage.getItem("anchor.done") || "[]");
  } catch {}
  const closed = new Set(Array.isArray(done) ? done : []);
  return ctx
    .baseItems()
    .filter((item) => item && typeof item.id === "string" && !item.done && !closed.has(item.id))
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))
    .slice(0, MAX_ITEMS);
}

async function ask(raw) {
  const question = String(raw || "").trim().slice(0, MAX_QUESTION);
  const ctx = latestCtx;
  if (!question || pending || !ctx) return;

  convo.push({ role: "user", text: question });
  pending = { startedAt: Date.now(), live: engineOf(ctx) !== "offline" };
  draft = "";
  paint({ scroll: true });
  startTicker();

  if (probing) await probing;
  const askLive = askFn(ctx);
  const live = engineOf(ctx) === "qoder" && typeof askLive === "function";
  pending.live = live;
  const label = document.querySelector("[data-ask-label]");
  if (label) label.textContent = live ? "Thinking with Qoder…" : "Searching the rule library…";
  const list = openItems(ctx);
  const context = {
    today: ctx.today,
    profile: buildProfile(ctx.persona, ctx.documents),
    documents: ctx.documents,
    items: list,
    rules: ctx.rules,
  };

  let result;
  try {
    result = typeof askLive === "function" ? await askLive(question, context) : answerOffline(question, context);
  } catch {
    result = answerOffline(question, context);
  }

  const related = (result.related || [])
    .map((id) => list.find((item) => item.id === id))
    .filter(Boolean)
    .map(({ id, title, date }) => ({ id, title, date }));
  const lead = tripLead(question, result, ctx);
  convo.push({ role: "anchor", result: { ms: Date.now() - pending.startedAt, ...result, lead }, related, expectedLive: live });
  pending = null;
  stopTicker();
  // A replayed recording says so on its own answer; the page badge stays as it is.
  if (result.engine === "qoder" && !result.recorded) setEngine("qoder");
  else if (live && result.engine !== "qoder") {
    // Live mode failed: say so honestly from now on instead of showing a "live" badge.
    if (result.reason) console.info("[anchor] live answer unavailable:", result.reason);
    setEngine("offline");
  }
  if (!paint({ scroll: true, focus: true })) latestCtx?.toast?.("Anchor answered. Open Ask Anchor to read it.");
}

function clearConversation() {
  if (pending) return;
  convo = [];
  paint();
  document.getElementById("askInput")?.focus();
}

export function mount(root, ctx) {
  latestCtx = ctx;
  // #main is reused across renders, so drop the previous render's listeners before binding again.
  listeners?.abort();
  listeners = new AbortController();
  const opts = { signal: listeners.signal };

  root.addEventListener(
    "click",
    (e) => {
      const chip = e.target.closest("[data-ask-q]");
      if (chip) {
        ask(chip.dataset.askQ);
        root.querySelector("#askInput")?.focus({ preventScroll: true });
      }
      else if (e.target.closest("[data-ask-clear]")) clearConversation();
    },
    opts,
  );
  root.addEventListener(
    "submit",
    (e) => {
      if (!e.target.matches("[data-ask-form]")) return;
      e.preventDefault();
      ask(root.querySelector("#askInput")?.value);
    },
    opts,
  );
  root.addEventListener(
    "keydown",
    (e) => {
      if (e.target.id !== "askInput" || e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      ask(e.target.value);
    },
    opts,
  );
  root.addEventListener(
    "input",
    (e) => {
      if (e.target.id !== "askInput") return;
      draft = e.target.value;
      autosize(e.target);
    },
    opts,
  );

  const box = root.querySelector("#askInput");
  if (box) autosize(box);
  if (pending) startTicker();
  if (engineOf(ctx) === "checking" || !askFn(ctx)) watchEngine();
}
