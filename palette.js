// Anchor command palette — Cmd/Ctrl+K. Styles are injected; the opener button mounts into [data-palette-slot].
import { SAMPLES } from "./data/persona.js";

const STYLE = `
.ak-hint {
  display: flex; align-items: center; gap: 8px; width: 100%; height: 34px;
  padding: 0 7px 0 10px; border-radius: var(--r-sm);
  border: 1px solid var(--border); background: var(--panel);
  color: var(--muted); font: 500 13px/1 var(--font);
  cursor: pointer;
  transition: border-color var(--t), color var(--t), transform var(--t);
}
.ak-hint:hover { color: var(--text); border-color: var(--border-2); }
.ak-hint:active { transform: translateY(1px); }
.ak-hint svg { flex: none; color: var(--faint); }
.ak-hint span { flex: 1; min-width: 0; text-align: left; }
.ak-hint kbd {
  font: 600 11px/1 var(--font); padding: 3px 5px; border-radius: 5px;
  background: var(--panel-2); border: 1px solid var(--border); color: var(--accent-text);
}
@media (hover: none), (max-width: 760px) { .ak-hint { display: none; } }

.ak-overlay {
  position: fixed; inset: 0; z-index: 1000;
  display: flex; align-items: flex-start; justify-content: center;
  padding: min(14vh, 120px) 16px 16px;
  background: color-mix(in srgb, var(--bg) 62%, transparent);
  -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px);
  animation: ak-fade 140ms var(--ease);
}
.ak-overlay[hidden] { display: none; }

.ak-modal {
  position: relative; width: min(640px, 100%); max-height: min(540px, 74vh);
  display: flex; flex-direction: column; overflow: hidden;
  border-radius: var(--r-lg); border: 1px solid var(--border-2);
  background: color-mix(in srgb, var(--panel-solid) 88%, transparent);
  -webkit-backdrop-filter: blur(26px) saturate(1.3); backdrop-filter: blur(26px) saturate(1.3);
  box-shadow: 0 30px 80px -24px rgba(0, 0, 0, 0.65), var(--shadow);
  animation: ak-pop 160ms var(--ease);
}
.ak-modal::before {
  content: ""; position: absolute; inset: 0 0 auto; height: 1px; pointer-events: none;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 55%, transparent), transparent);
}
.ak-search {
  display: flex; align-items: center; gap: 10px; padding: 14px 16px;
  border-bottom: 1px solid var(--border);
}
.ak-search svg { color: var(--faint); flex: none; }
.ak-input {
  flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
  color: var(--text); font: 500 15px/1.4 var(--font);
}
.ak-input::placeholder { color: var(--faint); }
.ak-esc {
  flex: none; padding: 3px 6px; border-radius: 5px; border: 1px solid var(--border);
  background: var(--panel-2); color: var(--faint); font: 600 10.5px/1 var(--font);
}

.ak-list { margin: 0; padding: 6px; list-style: none; overflow-y: auto; overscroll-behavior: contain; }
.ak-group {
  padding: 8px 10px 4px; color: var(--faint);
  font: 600 10.5px/1 var(--font); letter-spacing: 0.08em; text-transform: uppercase;
}
.ak-row {
  display: flex; align-items: center; gap: 10px; width: 100%;
  padding: 9px 10px; border: 0; border-radius: 8px; background: transparent;
  color: var(--muted); font: 500 13.5px/1.35 var(--font); text-align: left; cursor: pointer;
  transition: background var(--t), color var(--t);
}
.ak-row:hover { color: var(--text); }
.ak-row[aria-selected="true"] {
  background: color-mix(in srgb, var(--accent) 13%, transparent);
  color: var(--text); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 22%, transparent);
}
.ak-row .ak-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ak-row .ak-kbd {
  flex: none; padding: 2px 6px; border-radius: 5px; border: 1px solid var(--border);
  background: var(--panel-2); color: var(--faint); font: 600 10.5px/1.5 var(--font);
}
.ak-row[aria-selected="true"] .ak-kbd { color: var(--accent-text); border-color: color-mix(in srgb, var(--accent) 30%, var(--border)); }
.ak-empty { padding: 28px 16px; text-align: center; color: var(--faint); font: 500 13px var(--font); }
.ak-foot {
  display: flex; align-items: center; gap: 12px; padding: 9px 14px;
  border-top: 1px solid var(--border); color: var(--faint); font: 500 11.5px/1 var(--font);
}
.ak-foot span { display: inline-flex; align-items: center; gap: 4px; }
.ak-foot kbd { padding: 2px 5px; border-radius: 4px; border: 1px solid var(--border); background: var(--panel-2); font: 600 10px/1.4 var(--font); }

@keyframes ak-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes ak-pop { from { opacity: 0; transform: translateY(-8px) scale(0.985); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .ak-overlay, .ak-modal { animation: none; }
}
`;

function injectStyle() {
  if (document.getElementById("anchor-palette-style")) return;
  const style = document.createElement("style");
  style.id = "anchor-palette-style";
  style.textContent = STYLE;
  document.head.appendChild(style);
}

const SEARCH_ICON =
  '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';

/* ---------- fuzzy subsequence match ---------- */
function score(query, text) {
  if (!query) return 1;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  let qi = 0;
  let total = 0;
  let last = -2;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] !== q[qi]) continue;
    total += 1 + (i === last + 1 ? 3 : 0) + (i === 0 ? 2 : 0);
    last = i;
    qi++;
  }
  return qi === q.length ? total : 0;
}

/* ---------- command actions ---------- */
function waitFor(selector, cb, timeout = 1500) {
  const end = performance.now() + timeout;
  const tick = () => {
    const el = document.querySelector(selector);
    if (el) return cb(el);
    if (performance.now() < end) setTimeout(tick, 40);
  };
  tick();
}

function goTo(hash) {
  location.hash = hash;
}

// Clicking a sample chip fills the textarea and starts the run.
function runSample(id) {
  location.hash = "#inbox";
  waitFor(`[data-sample="${CSS.escape(id)}"]`, (sampleBtn) => sampleBtn.click());
}

function askAnchor() {
  const focusField = () =>
    waitFor('#main :is(textarea, input[type="text"], input[type="search"], input:not([type]))', (el) => el.focus(), 1200);
  if (location.hash === "#ask") return focusField();
  // Registered after the app's own hashchange listener, so the Ask view is rendered before we look for its field.
  window.addEventListener("hashchange", focusField, { once: true });
  location.hash = "#ask";
}

function exportICS() {
  location.hash = "#today";
  waitFor('[data-act="ics"]', (btn) => btn.click(), 1200);
}

function toggleTheme() {
  const buttons = [...document.querySelectorAll('button[aria-label*="theme" i], [data-act="theme"]')];
  const visible = buttons.find((b) => b.offsetParent !== null) || buttons[0];
  if (visible) visible.click();
}

const COMMANDS = [
  { label: "Go to Today", hint: "↵", group: "Navigate", run: () => goTo("#today") },
  { label: "Go to My Documents", hint: "↵", group: "Navigate", run: () => goTo("#docs") },
  { label: "Go to Travel check", hint: "↵", group: "Navigate", run: () => goTo("#travel") },
  { label: "Go to Agent Inbox", hint: "↵", group: "Navigate", run: () => goTo("#inbox") },
  { label: "Go to Ask Anchor", hint: "↵", group: "Navigate", run: () => goTo("#ask") },
  { label: "Go to Watcher", hint: "↵", group: "Navigate", run: () => goTo("#watch") },
  { label: "Go to What-if", hint: "↵", group: "Navigate", run: () => goTo("#whatif") },
  { label: "Go to Money", hint: "↵", group: "Navigate", run: () => goTo("#money") },
  { label: "Go to How it's built", hint: "↵", group: "Navigate", run: () => goTo("#about") },
  { label: "Ask Anchor a question", hint: "↵", group: "Agent", run: askAnchor },
  ...SAMPLES.map((s) => ({
    label: `Run agent on: ${s.label}`,
    hint: "↵",
    group: "Agent",
    run: () => runSample(s.id),
  })),
  { label: "Export deadlines (.ics)", hint: "↵", group: "Actions", run: exportICS },
  { label: "Toggle theme", hint: "↵", group: "Actions", run: toggleTheme },
  { label: "Print my plan", hint: "↵", group: "Actions", run: () => window.print() },
];

/* ---------- palette ---------- */
let overlay;
let input;
let list;
let activeIndex = 0;
let filtered = [];
let lastFocus = null;

function build() {
  injectStyle();

  overlay = document.createElement("div");
  overlay.className = "ak-overlay";
  overlay.hidden = true;

  const modal = document.createElement("div");
  modal.className = "ak-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Command palette");

  const search = document.createElement("div");
  search.className = "ak-search";
  search.innerHTML = SEARCH_ICON;

  input = document.createElement("input");
  input.className = "ak-input";
  input.name = "command-search";
  input.type = "text";
  input.placeholder = "Search commands…";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-controls", "anchor-cmd-list");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("autocomplete", "off");
  input.setAttribute("spellcheck", "false");

  const esc = document.createElement("span");
  esc.className = "ak-esc";
  esc.textContent = "esc";

  search.append(input, esc);

  list = document.createElement("ul");
  list.className = "ak-list";
  list.id = "anchor-cmd-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Commands");

  const foot = document.createElement("div");
  foot.className = "ak-foot";
  foot.innerHTML =
    "<span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>↵</kbd> run</span><span><kbd>esc</kbd> close</span>";

  modal.append(search, list, foot);
  overlay.appendChild(modal);

  // click outside the modal closes
  overlay.addEventListener("mousedown", (e) => {
    if (e.target === overlay) close();
  });

  input.addEventListener("input", () => renderList(input.value));

  overlay.addEventListener("keydown", onKeydown);

  document.body.appendChild(overlay);

  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const hint = document.createElement("button");
  hint.type = "button";
  hint.className = "ak-hint";
  hint.setAttribute("aria-label", `Search commands (${mac ? "Command" : "Control"} K)`);
  hint.setAttribute("aria-keyshortcuts", mac ? "Meta+K" : "Control+K");
  hint.innerHTML = `${SEARCH_ICON.replace(/"17"/g, '"15"')}<span>Search commands</span><kbd>${mac ? "⌘K" : "Ctrl K"}</kbd>`;
  hint.addEventListener("click", open);
  document.querySelector("[data-palette-slot]")?.appendChild(hint);
}

function renderList(query) {
  filtered = COMMANDS.map((cmd) => ({ cmd, s: score(query, cmd.label) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.cmd);

  if (activeIndex >= filtered.length) activeIndex = Math.max(0, filtered.length - 1);

  list.textContent = "";

  if (!filtered.length) {
    const empty = document.createElement("li");
    empty.className = "ak-empty";
    empty.textContent = "No commands found";
    list.appendChild(empty);
    input.removeAttribute("aria-activedescendant");
    return;
  }

  let currentGroup = "";
  filtered.forEach((cmd, i) => {
    if (cmd.group !== currentGroup) {
      currentGroup = cmd.group;
      const group = document.createElement("li");
      group.className = "ak-group";
      group.setAttribute("role", "presentation");
      group.textContent = currentGroup;
      list.appendChild(group);
    }

    const row = document.createElement("button");
    row.type = "button";
    row.className = "ak-row";
    row.id = `anchor-cmd-${i}`;
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(i === activeIndex));

    const label = document.createElement("span");
    label.className = "ak-label";
    label.textContent = cmd.label;

    const kbd = document.createElement("span");
    kbd.className = "ak-kbd";
    kbd.setAttribute("aria-hidden", "true");
    kbd.textContent = cmd.hint;

    row.append(label, kbd);

    row.addEventListener("mousemove", () => setActive(i, false));
    row.addEventListener("click", () => execute(i));
    // keep focus in the input while clicking
    row.addEventListener("mousedown", (e) => e.preventDefault());

    list.appendChild(row);
  });

  setActive(activeIndex, true);
}

function setActive(index, scroll) {
  if (!filtered.length) return;
  activeIndex = (index + filtered.length) % filtered.length;
  [...list.querySelectorAll(".ak-row")].forEach((row, i) => {
    row.setAttribute("aria-selected", String(i === activeIndex));
  });
  input.setAttribute("aria-activedescendant", `anchor-cmd-${activeIndex}`);
  if (scroll) list.querySelector(`#anchor-cmd-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
}

function onKeydown(e) {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    close();
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    e.stopPropagation();
    setActive(activeIndex + (e.key === "ArrowDown" ? 1 : -1), true);
  } else if (e.key === "Enter") {
    e.preventDefault();
    e.stopPropagation();
    if (filtered.length) execute(activeIndex);
  } else if (e.key === "Tab") {
    // trap focus on the search input
    e.preventDefault();
    input.focus();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    e.stopPropagation();
    close();
  }
}

function execute(index) {
  const cmd = filtered[index];
  if (!cmd) return;
  close();
  // let the overlay hide before actions that render or print
  setTimeout(() => cmd.run(), 0);
}

function open() {
  if (!overlay) build();
  if (!overlay.hidden) return;
  lastFocus = document.activeElement;
  activeIndex = 0;
  input.value = "";
  overlay.hidden = false;
  renderList("");
  input.focus();
}

function close() {
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  list.textContent = "";
  if (lastFocus && typeof lastFocus.focus === "function" && lastFocus.isConnected) {
    lastFocus.focus();
  }
  lastFocus = null;
}

function onGlobalKey(e) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (overlay && !overlay.hidden) close();
    else open();
  }
}

if (document.body) {
  build();
  document.addEventListener("keydown", onGlobalKey, true);
} else {
  document.addEventListener("DOMContentLoaded", () => {
    build();
    document.addEventListener("keydown", onGlobalKey, true);
  });
}
