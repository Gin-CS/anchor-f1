const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
let t0 = performance.now();
const at = async (sec) => {
  const wait = sec * 1000 - (performance.now() - t0);
  if (wait > 0) await sleep(wait);
};
const go = async (hash) => {
  location.hash = hash;
  await sleep(350);
  window.scrollTo({ top: 0 });
};
const center = (el) => el && el.scrollIntoView({ behavior: "smooth", block: "center" });
const pulse = (el, ms = 2600) => {
  if (!el) return;
  el.style.transition = "box-shadow .3s";
  el.style.boxShadow = "0 0 0 3px #2dd4bf, 0 0 28px rgba(45,212,191,.75)";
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
