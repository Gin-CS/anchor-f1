// 中文 / English toggle. Screens render English HTML strings; this layer swaps the visible text after each render,
// remembers the English per node, and puts it back when the reader switches to EN. No reload, no build step.
import { DICT, PATTERNS, RULE_TEXT, COUNTRY_ZH, zhDate } from "./zh.js";

const KEY = "anchor.lang";
const ATTRS = ["placeholder", "aria-label", "title"];
// Model output, official quotes, user text and file names stay exactly as written (build-log titles and results translate).
const SKIP = [
  "script", "style", "code", "pre", "kbd", "svg", "blockquote",
  ".ask-text", ".money-summary", ".money-actions", ".ai-text",
  "#results .item-title", "#results .item-why", "#results .steplist", "#results .evidence",
  "#qlog .log-files",
  "[data-i18n-skip]",
].join(",");

/* ---------- pure translation (no DOM; the tests import this) ---------- */

const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*";
const DATE_SRC = `\\b(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*, )?${MONTH}(?: \\d{1,2}(?:, \\d{4})?| \\d{4})\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`;
const DATE_RE = new RegExp(DATE_SRC, "g");
const DATE_ONLY = new RegExp(`^(?:${DATE_SRC})$`);
const NUM_RE = /(?<![\w\-./])(?<!Form )\$?\d+(?:,\d{3})*(?:\.\d+)?(?![\w\-]|\.\d)/g;
const COUNTRY_RE = new RegExp(
  `\\b(?:${Object.keys(COUNTRY_ZH)
    .sort((a, b) => b.length - a.length)
    .map((c) => c.replace(/ /g, "\\s"))
    .join("|")})\\b`,
  "g",
);

const TEMPLATES = new Map(Object.entries(DICT).filter(([k]) => /\{[dnc]\}/.test(k)));

/** Replace every date, country and number with {d}, {c}, {n}; returns the key and the captured values. */
export function templateOf(s) {
  const vals = { d: [], c: [], n: [] };
  let key = s.replace(DATE_RE, (m) => (vals.d.push(m), "\u0001d"));
  key = key.replace(COUNTRY_RE, (m) => (vals.c.push(m), "\u0001c"));
  key = key.replace(NUM_RE, (m) => (vals.n.push(m), "\u0001n"));
  // Captures are collected per type in reading order, so the markers can be named once all three passes ran.
  return { key: key.replace(/\u0001([dcn])/g, "{$1}"), vals };
}

function fill(zh, vals) {
  const out = { d: vals.d.map(zhDate), c: vals.c.map((c) => COUNTRY_ZH[c] || c), n: vals.n };
  const next = { d: 0, c: 0, n: 0 };
  return zh
    .replace(/\{([dcn])(\d)\}/g, (_, t, i) => out[t][Number(i) - 1] ?? "")
    .replace(/\{([dcn])\}/g, (_, t) => out[t][next[t]++] ?? "");
}

const cache = new Map();

function lookup(s, depth = 0) {
  if (depth > 6) return null;
  if (Object.hasOwn(DICT, s)) return DICT[s];
  if (DATE_ONLY.test(s)) return zhDate(s);
  const tpl = templateOf(s);
  if (tpl.key !== s && TEMPLATES.has(tpl.key)) return fill(TEMPLATES.get(tpl.key), tpl.vals);
  // "Dec 12 · in 4 days", "· Draft 2 of 3", "Book a visa appointment ·": translate each piece around the dots.
  if (s.includes("·")) {
    const parts = s.split(/(\s*·\s*)/);
    let hit = false;
    const out = parts.map((p) => {
      if (!/[A-Za-z]/.test(p)) return p;
      const r = lookup(p.trim(), depth + 1);
      if (r != null) hit = true;
      return r == null ? p : r;
    });
    if (hit) return out.join("");
  }
  const t = (x) => {
    const r = lookup(x, depth + 1);
    return r == null ? x : r;
  };
  for (const [re, fn] of PATTERNS) {
    const m = re.exec(s);
    if (m) {
      const r = fn(m, t);
      if (r != null) return r;
    }
  }
  // Engine text joins sentences ("... the trip. Automatic revalidation only covers ..."). Translate them one by one,
  // but only when every sentence has an entry, so a paragraph is never half English. "U.S. To" is not a break.
  const sentences = s.split(/(?<=[a-z0-9)]\.)\s+(?=[A-Z])/);
  if (sentences.length > 1) {
    const out = sentences.map((x) => lookup(x, depth + 1));
    if (out.every((x) => x != null)) return out.join("");
  }
  return null;
}

/** English UI string -> Simplified Chinese, or the input unchanged when there is no entry. Whitespace is kept. */
export function translate(raw) {
  const str = String(raw ?? "");
  if (!/[A-Za-z]/.test(str)) return str;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(str);
  // Display text may use non-breaking hyphens ("I‑20" in calendar cells); the dictionary uses plain ones.
  const core = m[2].replace(/\s+/g, " ").replace(/\u2011/g, "-");
  let zh = cache.get(core);
  if (zh === undefined) {
    zh = lookup(core);
    cache.set(core, zh);
  }
  return zh == null ? str : m[1] + zh + m[3];
}

/** True when the English string is (or ends with) a rule title or summary, so its exact wording stays on hover. */
export const isRuleText = (s) => {
  const core = String(s ?? "").replace(/\s+/g, " ").trim();
  return RULE_TEXT.has(core) || (core.startsWith("Rule: ") && RULE_TEXT.has(core.slice(6)));
};

/* ---------- language state ---------- */

export function getLang() {
  try {
    return localStorage.getItem(KEY) === "zh" ? "zh" : "en";
  } catch {
    return "en";
  }
}

let current = "en";
let observer = null;
let frame = 0;
const pendingRoots = new Set();

export function setLang(lang) {
  current = lang === "zh" ? "zh" : "en";
  try {
    localStorage.setItem(KEY, current);
  } catch {}
  if (typeof document !== "undefined") apply(document.body);
}

/* ---------- DOM ---------- */

const textMemo = new WeakMap(); // Text node -> { en, zh }
const attrMemo = new WeakMap(); // Element -> { [attr]: { en, zh } }
const srcMemo = new WeakMap(); // Element -> title it had before we put the English rule text there (or null)
const titleMemo = { en: null, zh: null };

const skipped = (el) => !el || Boolean(el.closest(SKIP));

function swapText(node) {
  // A textarea's text child is its value (the student's draft), never a label.
  if (node.parentElement?.tagName === "TEXTAREA") return;
  const memo = textMemo.get(node);
  const cur = node.data;
  if (current === "en") {
    if (memo && cur === memo.zh) node.data = memo.en;
    return;
  }
  if (memo && cur === memo.zh) return;
  const zh = translate(cur);
  if (zh === cur) {
    textMemo.delete(node);
    return;
  }
  textMemo.set(node, { en: cur, zh });
  node.data = zh;
  const parent = node.parentElement;
  if (parent && isRuleText(cur) && !srcMemo.has(parent)) {
    srcMemo.set(parent, parent.getAttribute("title"));
    parent.setAttribute("title", cur.replace(/\s+/g, " ").trim().replace(/^Rule: /, ""));
    parent.setAttribute("data-i18n-src", "");
  }
}

function swapAttrs(el) {
  const memo = attrMemo.get(el) || {};
  for (const name of ATTRS) {
    if (name === "title" && el.hasAttribute("data-i18n-src")) continue;
    const cur = el.getAttribute(name);
    if (cur == null) continue;
    const m = memo[name];
    if (current === "en") {
      if (m && cur === m.zh) el.setAttribute(name, m.en);
      continue;
    }
    if (m && cur === m.zh) continue;
    const zh = translate(cur);
    if (zh !== cur) {
      memo[name] = { en: cur, zh };
      el.setAttribute(name, zh);
    }
  }
  attrMemo.set(el, memo);
}

function restoreSource(el) {
  if (!srcMemo.has(el)) return;
  const prev = srcMemo.get(el);
  srcMemo.delete(el);
  el.removeAttribute("data-i18n-src");
  if (prev == null) el.removeAttribute("title");
  else el.setAttribute("title", prev);
}

/** Translate (or restore) every text node and label attribute under root. */
export function translateTree(root) {
  if (!root || typeof document === "undefined") return;
  const base = root.nodeType === 1 ? root : root.parentElement;
  if (!base || skipped(base)) return;
  if (root.nodeType === 3) return swapText(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === 1 && n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const els = [];
  if (root.nodeType === 1) els.push(root);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 3) swapText(n);
    else els.push(n);
  }
  for (const el of els) {
    if (current === "en") restoreSource(el);
    if (ATTRS.some((a) => el.hasAttribute(a))) swapAttrs(el);
  }
}

function syncChrome() {
  const html = document.documentElement;
  html.lang = current === "zh" ? "zh-Hans" : "en";
  if (current === "zh") {
    if (document.title !== titleMemo.zh) {
      titleMemo.en = document.title;
      titleMemo.zh = translate(document.title);
      document.title = titleMemo.zh;
    }
  } else if (titleMemo.zh && document.title === titleMemo.zh) document.title = titleMemo.en;
  for (const b of document.querySelectorAll("[data-lang-toggle]")) paintButton(b);
}

function paintButton(b) {
  const zh = current === "zh";
  const label = zh ? "EN" : "中文";
  if (b.textContent !== label) b.textContent = label;
  b.setAttribute("aria-pressed", String(zh));
  b.setAttribute("lang", zh ? "en" : "zh-Hans");
  b.setAttribute("title", zh ? "Switch to English" : "切换到中文");
}

function apply(root) {
  observer?.disconnect();
  try {
    translateTree(root);
    syncChrome();
  } finally {
    observe();
  }
}

function observe() {
  if (!observer) return;
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

function flush() {
  frame = 0;
  const roots = [...pendingRoots].filter((n) => n.isConnected);
  pendingRoots.clear();
  observer?.disconnect();
  try {
    // Skip nodes already covered by an ancestor in the same batch.
    for (const r of roots) if (!roots.some((o) => o !== r && o.contains(r))) translateTree(r);
    syncChrome();
  } finally {
    observe();
  }
}

/** The toggle button, as HTML for screens that render strings (the phone top bar). */
export function langButton() {
  const zh = current === "zh";
  return `<button class="icon-btn lang-btn" type="button" data-lang-toggle data-i18n-skip aria-pressed="${zh}" lang="${zh ? "en" : "zh-Hans"}" title="${zh ? "Switch to English" : "切换到中文"}">${zh ? "EN" : "中文"}</button>`;
}

export function initI18n() {
  if (typeof document === "undefined" || observer) return;
  current = getLang();
  observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "childList") r.addedNodes.forEach((n) => pendingRoots.add(n));
      else pendingRoots.add(r.target);
    }
    // In EN the app already renders English; only remembered nodes need restoring, and there are none after a render.
    if (current === "en" || !pendingRoots.size) return pendingRoots.clear();
    if (!frame) frame = requestAnimationFrame(flush);
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-lang-toggle]");
    if (b) setLang(current === "zh" ? "en" : "zh");
  });
  apply(document.body);
}
