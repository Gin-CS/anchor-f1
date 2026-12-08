// Travel check: enter a trip, get a go / no-go verdict grounded in the official rule library, a dated fix plan and a drafted DSO email.
import { travelCheck, draftDsoEmail } from "../engine/travel.js";
import { recordedLabel, RECORDED_TITLE } from "../engine/replay.js";
import { DOCUMENTS } from "../data/persona.js";
import { LINKS_CHECKED } from "../data/rules.js";
import { longDate } from "../engine/documents.js";

export const meta = { id: "travel", label: "Travel check" };

const DESTINATIONS = ["Taiwan", "China", "India", "Vietnam", "Korea", "Japan", "Mexico", "Canada", "Bahamas", "United Kingdom", "Other"];
const VERDICTS = {
  "no-go": { kicker: "No-go", icon: "x" },
  caution: { kicker: "Caution", icon: "alert" },
  go: { kicker: "Go", icon: "check" },
};
const STATUS = {
  pass: { word: "Pass", icon: "check" },
  warn: { word: "Check", icon: "alert" },
  fail: { word: "Fix", icon: "x" },
};
const OWN_ICONS = {
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
};
const isISO = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

// The edited email survives closing the dialog until the trip or the checks change.
let draftCache = { key: "", subject: "", body: "" };

function ic(ctx, name, size = 16) {
  if (!OWN_ICONS[name]) return ctx.h.icon(name, size);
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${OWN_ICONS[name]}</svg>`;
}

function tripOf(documents) {
  const t = documents?.trip && typeof documents.trip === "object" ? documents.trip : DOCUMENTS.trip;
  return { destination: String(t.destination || "Other"), depart: t.depart || "", return: t.return || "" };
}

function runCheck(ctx, documents, trip) {
  return travelCheck({ documents, trip, today: ctx.today, programEnd: documents?.i20?.programEnd || ctx.persona?.programEnd });
}

function planAdded(ctx, plan) {
  if (!plan.length) return false;
  const have = new Set((ctx.baseItems?.() || []).map((i) => i.id));
  return plan.every((p) => have.has(p.id));
}

function stripHTML(ctx, trip, result) {
  const { esc, shortDate } = ctx.h;
  const { daysBetween, addDays } = ctx.date;
  const lo0 = trip.depart < ctx.today ? trip.depart : ctx.today;
  const near = result.marks.filter((m) => m.date >= addDays(lo0, -45) && m.date <= addDays(trip.return, 45));
  const all = [lo0, trip.return, ...near.map((m) => m.date)].sort();
  const lo = all[0];
  const span = Math.max(1, daysBetween(lo, all[all.length - 1]));
  const pct = (d) => ((daysBetween(lo, d) / span) * 100).toFixed(2);
  const label = `Trip from ${shortDate(trip.depart)} to ${shortDate(trip.return)}. ${near.map((m) => `${m.label} ${shortDate(m.date)}`).join(". ")}`;
  return `
  <div class="tc-strip">
    <div class="tc-track" role="img" aria-label="${esc(label)}">
      <span class="tc-span" style="left:${pct(trip.depart)}%;width:${(pct(trip.return) - pct(trip.depart)).toFixed(2)}%"></span>
      <span class="tc-now" style="left:${pct(ctx.today)}%"></span>
      ${near.map((m) => `<span class="tc-mark tc-${m.status}" style="left:${pct(m.date)}%"></span>`).join("")}
    </div>
    <ul class="tc-legend">
      <li><span class="tc-key tc-key-now"></span>Today <b class="tnum">${esc(shortDate(ctx.today))}</b></li>
      <li><span class="tc-key tc-key-span"></span>Trip <b class="tnum">${esc(shortDate(trip.depart))} to ${esc(shortDate(trip.return))}</b></li>
      ${near.map((m) => `<li><span class="tc-key tc-key-mark tc-${m.status}"></span>${esc(m.label)} <b class="tnum">${esc(shortDate(m.date))}</b></li>`).join("")}
    </ul>
  </div>`;
}

// "Source: <label>" linked to the official page from data/rules.js (GOV.UK style), plain text when there is no real URL.
function sourceLine(ctx, src) {
  const { esc } = ctx.h;
  if (!src?.label) return "";
  const real = src.url && src.url !== "#" && /^https:\/\//.test(src.url);
  const label = real ? `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.label)}</a>` : esc(src.label);
  return `<span class="tc-src-label">Source: ${label}</span>`;
}

function resultsHTML(ctx, documents, trip, { pop = false } = {}) {
  const { esc, shortDate, relDays, sourceChip, stepsBlock, riskPill, risk } = ctx.h;
  const result = runCheck(ctx, documents, trip);

  if (result.error) {
    return `
    <section class="tc-verdict tc-idle">
      <span class="tc-verdict-icon" aria-hidden="true">${ic(ctx, "calendar", 26)}</span>
      <div class="tc-verdict-text">
        <p class="tc-kicker">Waiting for dates</p>
        <h2 class="tc-headline">${esc(result.error)}</h2>
      </div>
    </section>`;
  }

  const v = VERDICTS[result.verdict];
  const { passed, toFix } = result.summary;
  const dest = trip.destination && trip.destination !== "Other" ? ` to ${trip.destination}` : "";
  const added = planAdded(ctx, result.fixPlan);
  const hasFixes = toFix > 0;

  const checks = result.checks
    .map((c) => {
      const s = STATUS[c.status];
      return `
      <li class="tc-check tc-${c.status}">
        <span class="tc-status" aria-hidden="true">${ic(ctx, s.icon, 15)}</span>
        <div class="tc-check-body">
          <div class="tc-check-top"><h3>${esc(c.label)}</h3><span class="tc-word">${s.word}</span></div>
          <p class="tc-detail">${esc(c.detail)}</p>
          ${
            c.fix
              ? `<p class="tc-fix">${ic(ctx, "arrow", 14)}<span><strong>${esc(c.fix.title)}</strong> <span class="tc-due tnum">by ${esc(shortDate(c.fix.by))} · ${esc(relDays(c.fix.by))}</span></span></p>`
              : ""
          }
          <div class="tc-check-foot">${sourceChip(c.source)}${sourceLine(ctx, c.source)}</div>
        </div>
      </li>`;
    })
    .join("");

  const plan = result.fixPlan
    .map(
      (p) => `
      <li class="tc-step">
        <div class="tc-step-date tnum"><b>${esc(shortDate(p.date))}</b><span>${esc(relDays(p.date))}</span></div>
        <div class="tc-step-body">
          <div class="tc-step-top"><h3>${esc(p.title)}</h3>${riskPill(risk(p))}</div>
          <p class="tc-detail">${esc(p.why)}</p>
          ${stepsBlock(p.steps)}
        </div>
      </li>`,
    )
    .join("");

  return `
  <section class="tc-verdict tc-v-${result.verdict}${pop ? " tc-pop" : ""}">
    <span class="tc-verdict-icon" aria-hidden="true">${ic(ctx, v.icon, 28)}</span>
    <div class="tc-verdict-text">
      <p class="tc-kicker">${v.kicker}</p>
      <h2 class="tc-headline">${esc(result.headline)}</h2>
      <p class="tc-counts"><strong class="tnum">${passed} ${passed === 1 ? "check" : "checks"} passed, ${toFix} to fix</strong><span class="tnum">${trip.depart < ctx.today ? "Departed" : "You fly"} ${esc(relDays(trip.depart))} · ${result.tripDays}-day trip${esc(dest)}</span></p>
    </div>
    <button class="btn tc-email-btn" type="button" data-tc="email">${ic(ctx, "mail")}Draft email to DSO</button>
  </section>
  ${stripHTML(ctx, trip, result)}
  <div class="tc-cols">
    <section class="card tc-card" aria-labelledby="tcChecksTitle">
      <div class="card-head"><h2 id="tcChecksTitle">Re-entry checklist</h2><span class="hint">${result.checks.length} checks, each with its source</span></div>
      <ul class="tc-checks">${checks}</ul>
      <p class="tc-checked">Official links checked ${esc(longDate(LINKS_CHECKED))}</p>
    </section>
    <section class="card tc-card" aria-labelledby="tcPlanTitle">
      <div class="card-head"><h2 id="tcPlanTitle">${hasFixes ? "Fix plan" : "Before you fly"}</h2><span class="hint">${result.fixPlan.length} ${result.fixPlan.length === 1 ? "step" : "steps"}${hasFixes ? " to fix them" : ""}, in date order</span></div>
      <ol class="tc-plan">${plan}</ol>
      <div class="tc-plan-foot">
        ${
          added
            ? `<button class="btn tc-added" type="button" disabled>${ic(ctx, "check")}Added</button><a class="tc-link" href="#today" data-tc-focus>View on your timeline${ic(ctx, "arrow", 14)}</a>`
            : `<button class="btn btn-primary" type="button" data-tc="add-plan">${ic(ctx, "plus")}${hasFixes ? "Add fix plan to timeline" : "Add to timeline"}</button>`
        }
      </div>
    </section>
  </div>`;
}

export function view(ctx) {
  const { esc } = ctx.h;
  const trip = tripOf(ctx.documents);
  const dest = DESTINATIONS.includes(trip.destination) ? trip.destination : "Other";
  return `
  <div class="tc" data-tc-root>
    <header class="page-head">
      <div>
        <p class="eyebrow">Travel check</p>
        <h1>Travel check</h1>
        <p class="sub">Enter a trip. Anchor checks your documents against the official re-entry rules, then tells you what to fix and by when.</p>
      </div>
    </header>

    <form class="card tc-form" data-tc-form novalidate>
      <div class="tc-fields">
        <div class="field">
          <label for="tcDest">Destination</label>
          <select id="tcDest" name="destination">${DESTINATIONS.map((d) => `<option value="${esc(d)}"${d === dest ? " selected" : ""}>${esc(d)}</option>`).join("")}</select>
        </div>
        <div class="field">
          <label for="tcDepart">Depart</label>
          <input type="date" id="tcDepart" name="depart" value="${esc(isISO(trip.depart) ? trip.depart : "")}" />
        </div>
        <div class="field">
          <label for="tcReturn">Return</label>
          <input type="date" id="tcReturn" name="return" value="${esc(isISO(trip.return) ? trip.return : "")}" min="${esc(isISO(trip.depart) ? trip.depart : "")}" />
        </div>
      </div>
      <p class="tc-hint">${ic(ctx, "spark", 14)}<span>Try it: <a href="#docs">change the passport country in My Documents</a>. The six-month rule flips for countries that are not on the exemption list.</span></p>
    </form>

    <p class="sr-only" role="status" data-tc-live></p>
    <div data-tc-results>${resultsHTML(ctx, ctx.documents, trip)}</div>

    <dialog class="tc-dialog" data-tc-dialog aria-labelledby="tcMailTitle">
      <div class="tc-dialog-inner">
        <div class="tc-dialog-head">
          <div>
            <h2 id="tcMailTitle">Email to your DSO</h2>
            <p class="tc-dialog-note">Anchor drafts it and never sends it. Edit anything, then copy it into your own mail app.</p>
          </div>
          <button class="icon-btn" type="button" data-tc="close" aria-label="Close">${ic(ctx, "x")}</button>
        </div>
        <div class="field">
          <label for="tcMailSubject">Subject</label>
          <input type="text" id="tcMailSubject" data-tc-subject autocomplete="off" />
        </div>
        <div class="field">
          <label for="tcMailBody">Message</label>
          <textarea id="tcMailBody" data-tc-body rows="14" spellcheck="true"></textarea>
        </div>
        <div class="tc-dialog-foot">
          <span class="tc-copy-status" role="status" data-tc-copy-status>Check the details and fill in anything in [brackets] before you send it.</span>
          <span class="tc-polish-badge" data-tc-polish-badge></span>
          <button class="btn" type="button" data-tc="polish" data-tc-polish title="Qoder rewrites the wording; Anchor checks that every date, amount, placeholder and status term is still there" ${ctx.engine === "qoder" ? "" : "hidden"}>${ic(ctx, "spark")}<span data-tc-polish-label>Polish with Qoder</span></button>
          <button class="btn" type="button" data-tc="close">Close</button>
          <button class="btn btn-primary" type="button" data-tc="copy">${ic(ctx, "copy")}<span data-tc-copy-label>Copy</span></button>
        </div>
      </div>
    </dialog>
  </div>`;
}

async function copyText(text, host) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  // Fallback for browsers or contexts without the Clipboard API. The helper sits inside the dialog because the rest of the page is inert.
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  host.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {}
  ta.remove();
  return ok;
}

export function mount(root, ctx) {
  // Listeners live on the page's own wrapper, which is rebuilt on every render, so nothing piles up on #main or document.
  const el = root.querySelector("[data-tc-root]");
  if (!el) return;
  const form = el.querySelector("[data-tc-form]");
  const results = el.querySelector("[data-tc-results]");
  const live = el.querySelector("[data-tc-live]");
  const dialog = el.querySelector("[data-tc-dialog]");
  const subject = el.querySelector("[data-tc-subject]");
  const body = el.querySelector("[data-tc-body]");
  const copyStatus = el.querySelector("[data-tc-copy-status]");
  const copyLabel = el.querySelector("[data-tc-copy-label]");
  const polishBtn = el.querySelector("[data-tc-polish]");
  const polishLabel = el.querySelector("[data-tc-polish-label]");
  const polishBadge = el.querySelector("[data-tc-polish-badge]");
  let beforePolish = null;

  let documents = ctx.documents;
  let trip = tripOf(documents);
  let copyTimer = 0;

  const readForm = () => ({ destination: form.elements.destination.value, depart: form.elements.depart.value, return: form.elements.return.value });

  function onTripChange() {
    const next = readForm();
    if (next.destination === trip.destination && next.depart === trip.depart && next.return === trip.return) return;
    trip = next;
    form.elements.return.min = isISO(trip.depart) ? trip.depart : "";
    const r = runCheck(ctx, documents, trip);
    if (!r.error) {
      documents = { ...documents, trip };
      ctx.saveDocuments(documents);
    }
    results.innerHTML = resultsHTML(ctx, documents, trip, { pop: true });
    live.textContent = r.error ? r.error : `${VERDICTS[r.verdict].kicker}. ${r.headline}. ${r.summary.passed} checks passed, ${r.summary.toFix} to fix.`;
  }

  function openEmail() {
    const r = runCheck(ctx, documents, trip);
    const key = JSON.stringify([trip, r.checks.map((c) => c.status), documents.i20?.travelSigned, documents.visa?.expires]);
    if (draftCache.key !== key) draftCache = { key, ...draftDsoEmail({ persona: ctx.persona, documents, trip, checks: r.checks, today: ctx.today }) };
    subject.value = draftCache.subject;
    body.value = draftCache.body;
    copyStatus.textContent = "Check the details and fill in anything in [brackets] before you send it.";
    copyLabel.textContent = "Copy";
    beforePolish = null;
    if (polishLabel) polishLabel.textContent = "Polish with Qoder";
    if (polishBadge) polishBadge.innerHTML = "";
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    // No live server (the public copy): offer the polish only for the built-in draft, which has a recorded live run.
    if (polishBtn && ctx.engine !== "qoder") {
      polishBtn.hidden = true;
      const draft = { subject: subject.value, body: body.value };
      import("../engine/agent.js")
        .then((mod) => (mod.NO_SERVER && mod.hasRecorded ? mod.hasRecorded("api/ai/dso-email", draft) : false))
        .then((has) => {
          if (has && dialog.open && subject.value === draft.subject && body.value === draft.body) polishBtn.hidden = false;
        })
        .catch(() => {});
    }
  }

  function closeEmail() {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  async function polishEmail() {
    if (!polishBtn || polishBtn.getAttribute("aria-disabled") === "true") return;
    if (beforePolish) {
      subject.value = beforePolish.subject;
      body.value = beforePolish.body;
      draftCache = { ...draftCache, ...beforePolish };
      beforePolish = null;
      polishLabel.textContent = "Polish with Qoder";
      polishBadge.innerHTML = "";
      copyStatus.textContent = "Back to Anchor's draft.";
      return;
    }
    polishBtn.setAttribute("aria-disabled", "true");
    polishBtn.setAttribute("aria-busy", "true");
    polishLabel.textContent = "Polishing with Qoder";
    copyStatus.textContent = "Rewriting the wording. Dates, names and [brackets] stay exactly as they are.";
    try {
      const { runAiTask } = await import("../engine/agent.js");
      const original = { subject: subject.value, body: body.value };
      const key = draftCache.key;
      const r = await runAiTask("dso-email", original);
      // Apply only to the draft that was sent: not if the student edited it, closed the dialog or changed the trip.
      const unchanged = dialog.open && draftCache.key === key && subject.value === original.subject && body.value === original.body;
      if (!unchanged) {
        polishLabel.textContent = "Polish with Qoder";
        copyStatus.textContent = "You edited the draft while Qoder was working, so your version was kept.";
      } else if (r && r.engine === "qoder") {
        beforePolish = original;
        subject.value = r.subject;
        body.value = r.body;
        draftCache = { ...draftCache, subject: r.subject, body: r.body };
        polishLabel.textContent = "Undo polish";
        polishBadge.innerHTML = r.recorded
          ? `<span class="ask-engine ask-engine-live" title="${ctx.h.esc(RECORDED_TITLE)}">${ic(ctx, "spark", 12)}${ctx.h.esc(recordedLabel(r.recorded, r.model))}</span>`
          : `<span class="ask-engine ask-engine-live">${ic(ctx, "spark", 12)}Qoder · ${ctx.h.esc(r.model)} · ${Math.max(1, Math.round(r.ms / 1000))}s</span>`;
        copyStatus.textContent = "Polished. Anchor checked that every date, amount, placeholder and status term (F-1, I-20, SEVIS) is still there.";
      } else {
        polishLabel.textContent = "Polish with Qoder";
        copyStatus.textContent = r?.reason ? `${r.reason}. Your draft is unchanged.` : "Live polish is not available here. Your draft is unchanged.";
      }
    } finally {
      polishBtn.removeAttribute("aria-disabled");
      polishBtn.removeAttribute("aria-busy");
    }
  }

  async function copyEmail() {
    const ok = await copyText(`Subject: ${subject.value}\n\n${body.value}`, dialog);
    clearTimeout(copyTimer);
    if (ok) {
      copyLabel.textContent = "Copied";
      copyStatus.textContent = "Copied. Paste it into your mail app.";
      ctx.toast("Email copied. Anchor did not send anything.");
      copyTimer = setTimeout(() => {
        copyLabel.textContent = "Copy";
        copyStatus.textContent = "Check the details and fill in anything in [brackets] before you send it.";
      }, 2400);
    } else {
      body.focus();
      body.select();
      copyStatus.textContent = "Copy is blocked here. The message is selected: press Ctrl or Cmd + C.";
    }
  }

  function addPlan() {
    const r = runCheck(ctx, documents, trip);
    if (!r.fixPlan.length) return;
    // A step whose rule already has an open item on the timeline (from the rule engine or My Documents) is not added twice.
    const covered = new Set((ctx.allItems?.() || []).filter((i) => !i.done && i.ruleId).map((i) => i.ruleId));
    const fresh = r.fixPlan.filter((step) => !step.ruleId || !covered.has(step.ruleId));
    ctx.addItems(fresh);
    const skipped = r.fixPlan.length - fresh.length;
    ctx.toast(
      fresh.length
        ? `Added ${fresh.length} ${fresh.length === 1 ? "step" : "steps"} to your timeline${skipped ? ` (${skipped} already there)` : ""}.`
        : "Every step is already on your timeline.",
    );
    ctx.rerender();
    root.querySelector("[data-tc-focus]")?.focus();
  }

  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", onTripChange);
  form.addEventListener("change", onTripChange);

  el.addEventListener("input", (e) => {
    if (e.target === subject || e.target === body) draftCache = { ...draftCache, subject: subject.value, body: body.value };
  });

  el.addEventListener("click", (e) => {
    const act = e.target.closest("[data-tc]")?.dataset.tc;
    if (act === "email") openEmail();
    else if (act === "close") closeEmail();
    else if (act === "copy") copyEmail();
    else if (act === "polish") polishEmail();
    else if (act === "add-plan") addPlan();
  });

  // Opened from Today's "Email your DSO": show the drafted email right away, and go back to Today when it closes.
  if (sessionStorage.getItem("anchor.openDsoEmail")) {
    sessionStorage.removeItem("anchor.openDsoEmail");
    if (el.querySelector('[data-tc="email"]')) {
      dialog.addEventListener(
        "close",
        () => {
          location.hash = "#today";
          setTimeout(() => document.querySelector('[data-act="dso-email"]')?.focus(), 400);
        },
        { once: true },
      );
      openEmail();
    }
  }
}

export function items() {
  return [];
}
