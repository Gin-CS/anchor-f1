const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const Z = innerWidth / 1440;
document.documentElement.style.zoom = String(Z);
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
let t0 = performance.now();
const at = async (sec) => {
  const wait = sec * 1000 - (performance.now() - t0);
  if (wait > 0) await sleep(wait);
};
const go = async (hash) => {
  camOut(true);
  location.hash = hash;
  await sleep(350);
  window.scrollTo({ top: 0 });
};
const center = (el) => {
  if (!el) return;
  camOut(true);
  el.scrollIntoView({ behavior: "smooth", block: "center" });
};
let pulse = (el, ms = 2600) => {
  if (!el) return;
  el.style.transition = "box-shadow .3s";
  el.style.boxShadow = "0 0 0 3px #1f4ba5, 0 0 0 8px rgba(31,75,165,.16)";
  setTimeout(() => (el.style.boxShadow = ""), ms);
};
const byText = (sel, re) => $$(sel).find((e) => re.test(e.textContent));
const setVal = (el, v) => {
  if (!el) return;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
};
const typeInto = async (el, text, ms = 45) => {
  el.focus();
  for (let i = 1; i <= text.length; i++) {
    setVal(el, text.slice(0, i));
    await sleep(ms);
  }
};
// Recording aids. The headless screencast only saves a frame when the page repaints, so a 1px element that changes
// every animation frame keeps capture at full frame rate (smooth scrolls instead of one-second jumps).
(() => {
  const k = document.createElement("div");
  k.style.cssText = "position:fixed;left:0;bottom:0;width:3px;height:3px;pointer-events:none;z-index:2147483646;background:#0f1d36";
  document.body.appendChild(k);
  let f = 0;
  const tick = () => { k.style.backgroundColor = f++ % 2 ? "#0f1d36" : "#0f1d37"; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})();
// A visible pointer that glides to whatever is highlighted or clicked, so viewers can follow the demo.
const cursor = (() => {
  const c = document.createElement("div");
  c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 10.5-6.6 1.3 3.9 7.3-2.6 1.4-3.9-7.4L4 20z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  c.style.cssText = "position:fixed;left:60%;top:70%;z-index:2147483647;pointer-events:none;transition:left .65s cubic-bezier(.3,.7,.2,1),top .65s cubic-bezier(.3,.7,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))";
  document.body.appendChild(c);
  return c;
})();
const pointAt = (el) => {
  if (!el || !el.getBoundingClientRect) return;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return;
  cursor.style.left = `${Math.min(innerWidth - 40, Math.max(8, r.left + Math.min(r.width * 0.5, 160))) / Z}px`;
  cursor.style.top = `${Math.min(innerHeight - 40, Math.max(8, r.top + Math.min(r.height * 0.55, 40))) / Z}px`;
};
const camEl = document.querySelector(".app");
let camTimer = 0;
let camOn = false;
const camOut = (instant = false) => {
  clearTimeout(camTimer);
  if (!camEl || !camOn) return;
  camOn = false;
  camEl.style.transition = instant ? "none" : "transform 0.9s cubic-bezier(.45,0,.2,1)";
  camEl.style.transform = "";
};
const camTo = (el, holdMs) => {
  if (!camEl || !el || !el.getBoundingClientRect) return false;
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.tagName === "DIALOG" || getComputedStyle(n).position === "fixed") return false;
  }
  clearTimeout(camTimer);
  const wasOn = camOn;
  // Measure from the un-zoomed layout.
  const prev = camEl.style.transform;
  camEl.style.transition = "none";
  camEl.style.transform = "";
  const r = el.getBoundingClientRect();
  const a = camEl.getBoundingClientRect();
  if (wasOn) camEl.style.transform = prev;
  void camEl.offsetWidth;
  const vw = innerWidth, vh = innerHeight;
  const s = Math.min(1.5, (0.84 * vw) / r.width, (0.74 * vh) / r.height);
  if (!(s >= 1.12) || r.bottom < 0 || r.top > vh) return false;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let X = vw / 2 - a.left - s * (cx - a.left) + a.left;
  let Y = vh * 0.45 - a.top - s * (cy - a.top) + a.top;
  X = Math.min(0, Math.max(vw - s * a.width, X));
  Y = Math.min(0, Math.max(vh - s * Math.max(a.height, vh), Y));
  const tx = (X - a.left) / Z, ty = (Y - a.top) / Z;
  camEl.style.transformOrigin = "0 0";
  camEl.style.transition = "transform 1.0s cubic-bezier(.45,0,.2,1)";
  camEl.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
  camOn = true;
  if (holdMs) camTimer = setTimeout(() => camOut(), holdMs);
  return true;
};
{
  const origScroll = window.scrollTo.bind(window);
  window.scrollTo = (...args) => { camOut(true); return origScroll(...args); };
  const origClick = HTMLElement.prototype.click;
  HTMLElement.prototype.click = function () { pointAt(this); camOut(); return origClick.call(this); };
  const origPulse = pulse;
  pulse = (el, ms = 2600) => {
    const zoomed = camTo(el, ms + 500);
    if (zoomed) setTimeout(() => pointAt(el), 1050);
    else pointAt(el);
    return origPulse(el, ms);
  };
}
