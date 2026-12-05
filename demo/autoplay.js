// Self-running ~57 s demo with captions, timed to the voiceover segment ends:
// 7.35 / 15.66 / 26.39 / 36.14 / 42.94 / 49.30 / 57.12 s.
async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => document.querySelector(s);
  const t0 = performance.now();
  const at = async (sec) => {
    const wait = sec * 1000 - (performance.now() - t0);
    if (wait > 0) await sleep(wait);
  };
  const scrollTo = (y) => {
    document.scrollingElement.scrollTo({ top: y, behavior: "smooth" });
    document.querySelectorAll("main, .main, .content, .view").forEach((el) => el.scrollTo?.({ top: y, behavior: "smooth" }));
  };
  const setVal = (el, v, type = "input") => {
    if (!el) return;
    const proto = Object.getPrototypeOf(el);
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (type === "change") el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const key = (k, opts = {}) => document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...opts }));

  const cap = document.createElement("div");
  cap.style.cssText =
    "position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:100000;max-width:1000px;padding:12px 22px;" +
    "border-radius:14px;background:rgba(5,10,24,.86);border:1px solid rgba(45,212,191,.5);color:#f1f5f9;" +
    "font:600 21px/1.35 Inter,system-ui,sans-serif;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.5);transition:opacity .2s";
  document.body.appendChild(cap);
  const say = (t) => {
    cap.style.opacity = 0;
    setTimeout(() => ((cap.textContent = t), (cap.style.opacity = 1)), 180);
  };
  const badge = document.createElement("div");
  badge.textContent = "Anchor · personal AI agent for international students · built with Qoder";
  badge.style.cssText =
    "position:fixed;top:14px;right:18px;z-index:100000;padding:6px 12px;border-radius:999px;background:rgba(45,212,191,.14);" +
    "border:1px solid rgba(45,212,191,.45);color:#5eead4;font:600 13px Inter,system-ui,sans-serif";
  document.body.appendChild(badge);

  // S1 0-7.35 hook
  location.hash = "#today";
  scrollTo(0);
  say("Meet Mei: a fictional F-1 student. Every rule on screen is real.");
  await at(3.8);
  say("One missed immigration deadline can cost her visa.");

  // S2 7.35-15.66 Status Shield + money
  await at(7.35);
  say("Status Shield: how safe her visa status is, plus her next 3 moves");
  await at(11.3);
  location.hash = "#money";
  say("Visas · taxes · scholarships · loans, in one place");

  // S3 15.66-26.39 agent pipeline
  await at(15.66);
  location.hash = "#inbox";
  say("Input: paste any email");
  await at(16.8);
  $('[data-sample="dso"]')?.click();
  await at(18.6);
  $('[data-act="run"]')?.click();
  say("Extract → Classify → Ground in official rules → Reason → Plan");
  await at(22.6);
  say("AI reads the text · a rule engine double-checks every date");
  scrollTo(540);

  // S4 26.39-36.14 output + add + command palette
  await at(26.39);
  say("Output: report new address by Dec 12, federal 10-day rule, source linked");
  await at(30.2);
  $('[data-act="addall"]')?.click();
  say("One click adds it to her timeline");
  await at(32.4);
  scrollTo(0);
  key("k", { metaKey: true });
  await at(33.2);
  const pin = document.querySelector('#anchor-cmd-list')?.closest("[role=dialog], div")?.querySelector("input") ||
    document.querySelector('input[aria-controls="anchor-cmd-list"]');
  say("⌘K: run anything from the keyboard");
  if (pin) {
    for (const ch of "what") {
      setVal(pin, pin.value + ch);
      await sleep(160);
    }
  }

  // S5 36.14-42.94 what-if
  await at(36.14);
  key("Escape");
  if (pin) pin.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  location.hash = "#whatif";
  say("What-if: move graduation, and her OPT window moves with it");
  await at(38.0);
  const end = $('[data-wi="programEnd"]');
  for (const d of ["2027-06-18", "2027-08-13", "2027-12-17"]) {
    setVal(end, d, "change");
    await sleep(650);
  }
  say("…and it warns her before she works over 20 hours a week");
  const hrs = $("#wi-hours");
  for (const h of [18, 21, 24]) {
    setVal(hrs, String(h));
    await sleep(420);
  }

  // S6 42.94-49.30 proactive: watcher + Qoder Automation card
  await at(42.94);
  location.hash = "#watch";
  say("Proactive: the Watcher scans the Federal Register");
  await at(45.2);
  const card = document.createElement("div");
  card.innerHTML = `
    <div style="width:min(1100px,92vw);border-radius:20px;overflow:hidden;background:#fbfbfa;color:#1f2328;box-shadow:0 30px 90px rgba(0,0,0,.6);font:14px/1.5 Inter,system-ui,sans-serif">
      <div style="display:flex;align-items:center;gap:10px;padding:14px 20px;border-bottom:1px solid #e5e5e3;background:#f3f3f1">
        <span style="width:12px;height:12px;border-radius:50%;background:#ff5f57"></span><span style="width:12px;height:12px;border-radius:50%;background:#febc2e"></span><span style="width:12px;height:12px;border-radius:50%;background:#28c840"></span>
        <b style="margin-left:12px">Qoder · Automations</b><span style="margin-left:auto;color:#5b6b5f">Workspace: Anchor</span></div>
      <div style="display:grid;grid-template-columns:330px 1fr;gap:0">
        <div style="padding:22px;border-right:1px solid #e5e5e3">
          <div style="border:1px solid #e3e3e0;border-radius:14px;padding:16px;background:#fff">
            <div style="display:flex;align-items:center;gap:8px"><span style="width:34px;height:20px;border-radius:999px;background:#4a6b55;display:inline-block"></span><b>Anchor Morning Watch</b></div>
            <div style="color:#6b7280;margin-top:8px">Scan the Federal Register + Mei's deadlines, write a 2-minute brief with a source for every item.</div>
            <div style="margin-top:12px;font-size:13px;color:#4a6b55;font-weight:600">Daily at 09:00 · America/Los_Angeles</div>
          </div></div>
        <div style="padding:22px 26px">
          <div style="font-weight:700;font-size:17px">Morning brief · Fri Dec 4 · written by the Qoder Automation</div>
          <div style="margin-top:10px;padding:10px 14px;border-radius:10px;background:#fde8ea;color:#9f1239;font-weight:600">CRITICAL: I-20 travel signature expires Jan 8, four days before her Jan 12 return flight.</div>
          <div style="margin-top:12px"><b>Do today</b> · Report the Dec 2 move to the DSO: Dec 12 is a Saturday, so today is the real deadline.</div>
          <div style="margin-top:6px"><b>This week</b> · 12+ spring units by Dec 14 · $412 loan payment Dec 15 · new travel signature by Dec 16</div>
          <div style="margin-top:6px;color:#6b7280">Sources: studyinthestates.dhs.gov · ecfr.gov · federalregister.gov</div>
        </div></div></div>`;
  card.style.cssText =
    "position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(3,7,18,.72);opacity:0;transition:opacity .35s";
  document.body.appendChild(card);
  requestAnimationFrame(() => (card.style.opacity = 1));
  say("A Qoder Automation runs every morning and writes her brief");

  // S7 49.30-57.12 built with Qoder + close
  await at(49.3);
  card.style.opacity = 0;
  setTimeout(() => card.remove(), 400);
  location.hash = "#about";
  scrollTo(0);
  say("Built by Qoder agents · run by Qoder · 13/13 tests pass");
  await at(52.4);
  scrollTo(720);
  await at(54.3);
  say("Anchor: a plan you can trust, with a source for every rule");
  await at(57.6);
  return "done";
};
