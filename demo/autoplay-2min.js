// Self-running 2-minute walkthrough for the live app (localhost, Qoder runtime).
// Phase 1 times = narration d1-d3; then it waits for the live Qoder run; phase 2 times = d5-d13.
// Returns { p2, runStart, runDone, engine } in script seconds so the edit can time-lapse the wait.
async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => document.querySelector(s);
  document.getElementById("blk")?.remove();
  let t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;
  const at = async (sec) => {
    const wait = sec * 1000 - (performance.now() - t0);
    if (wait > 0) await sleep(wait);
  };
  const scrollTo = (y) => {
    document.scrollingElement.scrollTo({ top: y, behavior: "smooth" });
    document.querySelectorAll("main, .main, .content, .view").forEach((el) => el.scrollTo?.({ top: y, behavior: "smooth" }));
  };
  const setVal = (el, v, change = false) => {
    if (!el) return;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (change) el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const key = (k, opts = {}) => document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...opts }));
  const byText = (sel, re) => Array.from(document.querySelectorAll(sel)).find((b) => re.test(b.textContent));
  const pulse = (el) => {
    if (!el) return;
    el.style.transition = "box-shadow .3s";
    el.style.boxShadow = "0 0 0 3px #2dd4bf, 0 0 28px rgba(45,212,191,.75)";
    setTimeout(() => (el.style.boxShadow = ""), 2600);
  };

  const cap = document.createElement("div");
  cap.style.cssText =
    "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:100002;max-width:1060px;padding:12px 22px;" +
    "border-radius:14px;background:rgba(5,10,24,.9);border:1px solid rgba(45,212,191,.5);color:#f1f5f9;" +
    "font:600 21px/1.35 Inter,system-ui,sans-serif;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.5);transition:opacity .2s";
  document.body.appendChild(cap);
  const say = (t) => {
    cap.style.opacity = 0;
    setTimeout(() => ((cap.textContent = t), (cap.style.opacity = 1)), 160);
  };
  const badge = document.createElement("div");
  badge.textContent = "Anchor · personal AI agent for international students · built with Qoder";
  badge.style.cssText =
    "position:fixed;top:14px;right:18px;z-index:100002;padding:6px 12px;border-radius:999px;background:rgba(45,212,191,.14);" +
    "border:1px solid rgba(45,212,191,.45);color:#5eead4;font:600 13px Inter,system-ui,sans-serif";
  document.body.appendChild(badge);
  // Dark stage for the real Qoder screenshots, which ffmpeg lays on top.
  const stage = document.createElement("div");
  stage.style.cssText =
    "position:fixed;inset:0;z-index:100001;background:radial-gradient(900px 600px at 30% 20%,rgba(45,212,191,.12),transparent 60%),#050914;opacity:0;transition:opacity .3s;pointer-events:none";
  document.body.appendChild(stage);

  // ---- Phase 1 ----
  // d1 0-8.98: Today + Status Shield
  location.hash = "#today";
  scrollTo(0);
  say("Status Shield: how safe her F-1 status is, what's pulling it down, her next 3 moves");
  // d2 8.98-17.30: timeline + money
  await at(8.98);
  scrollTo(420);
  say("Immigration · taxes · scholarships · loans · tuition: one timeline, official sources");
  await at(13.2);
  location.hash = "#money";
  scrollTo(0);
  // d3 17.30-33.02: live agent run
  await at(17.3);
  location.hash = "#inbox";
  scrollTo(0);
  say("Input: paste any email. Qoder runs live as the agent's brain");
  await at(18.8);
  $('[data-sample="dso"]')?.click();
  await at(21.0);
  const runStart = now();
  $('[data-act="run"]')?.click();
  await at(23.5);
  say("Extract → Classify → Ground in 14 official rules → Reason → Plan");
  await at(33.02);
  say("AI for understanding · code for the law: the rule engine re-checks every Qoder date");
  let runDone = null;
  const deadline = performance.now() + 80000;
  while (performance.now() < deadline) {
    if ($('[data-act="addall"]')) {
      runDone = now();
      break;
    }
    await sleep(200);
  }
  const engineText = (document.body.innerText.match(/(Live agent[^\n]*|Offline agent[^\n]*|Qoder[^\n]{0,40}live[^\n]*)/i) || [""])[0];
  await sleep(700);
  const p2 = Math.max(now(), 33.02 + 12.17);
  await at(p2);

  // ---- Phase 2 (times relative to p2) ----
  t0 = performance.now();
  // d5 0-12.10: results
  scrollTo(560);
  say("Output: report new address by Dec 12 · federal 10-day rule · source linked");
  await at(6.6);
  scrollTo(900);
  say("Also caught: her I-20 travel signature expires before her return flight");
  // d6 12.10-17.98: add all, shield, export
  await at(12.1);
  $('[data-act="addall"]')?.click();
  await sleep(250);
  location.hash = "#today";
  scrollTo(0);
  say("One click: added to her timeline · Status Shield updates · export to calendar");
  await at(14.6);
  pulse(byText("button, a", /Export/));
  // d7 17.98-20.57: command palette
  await at(17.98);
  key("k", { metaKey: true });
  await sleep(250);
  say("⌘K: do anything from the keyboard");
  const pin = document.querySelector('input[aria-controls="anchor-cmd-list"]');
  if (pin) for (const ch of "what") { setVal(pin, pin.value + ch); await sleep(140); }
  // d8 20.57-30.66: what-if
  await at(20.57);
  if (pin) pin.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  key("Escape");
  location.hash = "#whatif";
  scrollTo(0);
  say("What-if: move graduation, and her OPT window moves with it");
  await at(22.4);
  const end = $('[data-wi="programEnd"]');
  for (const d of ["2027-06-18", "2027-08-13", "2027-12-17"]) { setVal(end, d, true); await sleep(700); }
  await at(26.4);
  say("Over 20 hours a week on campus? Anchor warns her first");
  const hrs = $("#wi-hours");
  for (const h of [18, 20, 22, 24]) { setVal(hrs, String(h)); await sleep(380); }
  // d9 30.66-42.20: watcher
  await at(30.66);
  location.hash = "#watch";
  scrollTo(0);
  say("Proactive Watcher: scans the Federal Register for F-1 and OPT changes");
  await at(36.0);
  scrollTo(260);
  say("Court vacated the 2026 duration-of-status rule → 60-day rules stay, on appeal watch");
  // d10 42.20-50.06: real Qoder Automation (screenshot overlaid in the edit)
  await at(42.2);
  stage.style.opacity = 1;
  say("Real Qoder Automation: runs daily at 9 AM and writes Mei's morning brief");
  // d11 50.06-61.33: real Qoder build tasks
  await at(50.06);
  say("Built with Qoder: 6 agent tasks in the Anchor workspace, several in parallel");
  // d12 61.33-65.34: build log page
  await at(61.33);
  stage.style.opacity = 0;
  location.hash = "#about";
  scrollTo(0);
  say("Every Qoder run logged on “How it's built” · 13/13 tests pass");
  await at(63.0);
  scrollTo(600);
  // d13 65.34-73.48: closing card
  await at(65.34);
  const close = document.createElement("div");
  close.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;gap:22px;text-align:center">
      <div style="width:104px;height:104px;border-radius:26px;display:grid;place-items:center;font-size:56px;color:#2dd4bf;background:rgba(45,212,191,.12);border:1px solid rgba(45,212,191,.5);box-shadow:0 0 60px rgba(45,212,191,.25)">⚓</div>
      <div style="font:750 66px/1.05 Inter,system-ui,sans-serif;letter-spacing:-.03em;color:#e8eef8">Anchor</div>
      <div style="font:600 28px/1.3 Inter,system-ui,sans-serif;color:#94a3b8;max-width:900px">A plan international students can trust, with a source for every rule.</div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:8px">
        ${["Qoder runtime agent", "6 Qoder build tasks", "Daily Qoder Automation", "14 official rules", "13/13 tests"]
          .map((t) => `<span style="padding:8px 16px;border-radius:999px;border:1px solid rgba(45,212,191,.45);background:rgba(45,212,191,.1);color:#5eead4;font:600 17px Inter,system-ui,sans-serif">${t}</span>`)
          .join("")}
      </div>
      <div style="font:600 20px Inter,system-ui,sans-serif;color:#e8eef8;margin-top:6px">gin-cs.github.io/anchor-f1</div>
    </div>`;
  close.style.cssText =
    "position:fixed;inset:0;z-index:100003;display:flex;align-items:center;justify-content:center;background:radial-gradient(900px 600px at 50% 30%,rgba(45,212,191,.14),transparent 60%),#050914;opacity:0;transition:opacity .5s";
  document.body.appendChild(close);
  requestAnimationFrame(() => (close.style.opacity = 1));
  cap.style.opacity = 0;
  await at(73.6);
  return JSON.stringify({ p2, runStart, runDone, engineText });
};
