// My Documents (#docs): the student's immigration documents as countdowns, plain-English meanings and cited rules.
import { documentStatus, documentItems, travelReadiness, activeTrip, countdown, longDate, isValidISO, isSixMonthExempt, passportReminders } from "../engine/documents.js";
import { DOCUMENTS } from "../data/persona.js";

export const meta = { id: "docs", label: "My Documents" };

const KEYS = ["passport", "visa", "i20", "i94", "ead"];
const SHORT = { passport: "Passport", visa: "Visa", i20: "I-20", i94: "I-94", ead: "EAD" };
const NOUN = { passport: "Passport", visa: "Visa stamp", i20: "I-20", i94: "I-94 record", ead: "OPT card" };
const EDIT = { passport: "Edit passport", visa: "Edit visa stamp", i20: "Edit I-20", i94: "Edit I-94 record", ead: "Edit OPT card" };
const STATUS = {
  ok: { pill: "doc-pill-ok", label: "Ready", icon: "check" },
  warn: { pill: "risk-high", label: "Expires soon", icon: "alert" },
  bad: { pill: "risk-critical", label: "Needs action", icon: "alert" },
  none: { pill: "cat", label: "Not needed yet", icon: "info" },
};
const COUNTRIES = [
  "Bangladesh", "Brazil", "Canada", "China", "Colombia", "France", "Germany", "Hong Kong", "India", "Indonesia", "Iran", "Japan", "Korea",
  "Malaysia", "Mexico", "Nepal", "Nigeria", "Pakistan", "Philippines", "Saudi Arabia", "Singapore", "Taiwan", "Thailand", "Turkey",
  "United Kingdom", "Vietnam",
];
const EAD_CATEGORIES = ["Post-completion OPT (c)(3)(B)", "STEM OPT extension (c)(3)(C)"];
const MASK = { passport: "•••• ", i20: "N00•••• " };

const date = (name, label, what, o = {}) => ({ name, label, what, type: "date", ...o });
const FIELDS = {
  passport: [
    { name: "country", label: "Country", type: "select", options: COUNTRIES, hint: true },
    { name: "last4", label: "Passport number", type: "last4" },
    date("issued", "Issued", "issue date"),
    date("expires", "Expires", "expiry date", { after: "issued", afterMsg: "Expiry must be after the issue date." }),
  ],
  visa: [
    { name: "issuedAt", label: "Issued at", type: "text", max: 60, placeholder: "Embassy or consulate, e.g. AIT Taipei", wide: true },
    date("issued", "Issued", "issue date"),
    date("expires", "Expires", "expiry date", { after: "issued", afterMsg: "Expiry must be after the issue date." }),
  ],
  i20: [
    { name: "last4", label: "SEVIS ID", type: "last4" },
    date("travelSigned", "Travel signature", "signature date", { optional: true, hint: "Page 2, signed by your DSO." }),
    date("programStart", "Program start", "program start date"),
    date("programEnd", "Program end", "program end date", { after: "programStart", afterMsg: "Program end must be after the start date." }),
  ],
  i94: [
    { name: "ds", label: "Admitted for duration of status (D/S)", type: "checkbox", wide: true },
    date("admitUntil", "Admit until", "admit-until date", { offWhen: "ds", hint: "Only if your I-94 shows a date." }),
    date("lastEntry", "Most recent entry", "entry date", { optional: true }),
  ],
  ead: [
    { name: "category", label: "Category", type: "select", options: EAD_CATEGORIES, wide: true },
    date("start", "Start", "start date"),
    date("end", "End", "end date", { after: "start", afterMsg: "End date must be after the start date." }),
    { name: "unemploymentDaysUsed", label: "Unemployment days used", type: "number", min: 0, max: 150, wide: true, hint: "Out of 90 days (150 on STEM OPT)." },
  ],
};

// Survives rerenders so a render triggered elsewhere never loses what the student is typing.
const ui = { editing: null, draft: null, errors: {}, focus: null, saved: null };

const ICONS = {
  passport: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M9 10h6M9.5 16.5h5"/>',
  visa: '<path d="M10 3h4a1 1 0 0 1 1 1v4.3c0 .9.4 1.8 1.1 2.4l.9.8V14H7v-2.5l.9-.8A3.2 3.2 0 0 0 9 8.3V4a1 1 0 0 1 1-1z"/><path d="M5 14h14v3.5H5zM5 21h14"/>',
  i20: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h5M8 17h8"/>',
  i94: '<path d="M3 12h11M10 8l4 4-4 4"/><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
};
const svg = (name, size = 16) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
const docIcon = (key, ctx, size = 20) => (key === "ead" ? ctx.h.icon("docs", size) : svg(key, size));

const last4Of = (value) => (/([A-Za-z0-9]{1,4})$/.exec(String(value || "")) || [])[1] || "";
// Only ever shows the mask plus the last 4, whatever ended up in storage.
const masked = (key, value) => (last4Of(value) ? MASK[key] + last4Of(value) : "");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const safeDocs = (ctx) => (ctx.documents && typeof ctx.documents === "object" ? ctx.documents : {});

const countryHint = (c) =>
  !c
    ? ""
    : isSixMonthExempt(c)
      ? `${c} is on the U.S. six-month exemption list: the passport only has to be valid on the day you re-enter.`
      : `${c} is not on the U.S. exemption list: the passport must be valid six months past re-entry.`;

/* ---------- summary strip ---------- */
function summary(statuses, docs, ctx) {
  const { esc, icon, relDays } = ctx.h;
  const r = travelReadiness(statuses);
  const trip = activeTrip(docs, ctx.today);
  const expired = statuses.filter((s) => s.expires && s.daysLeft < 0);
  const notNeeded = r.notNeeded.map((k) => SHORT[k]).join(", ");

  const segments = statuses
    .map(
      (s) => `<li><button type="button" class="doc-seg doc-${s.status}" data-doc-jump="${s.key}" aria-label="${esc(s.title)}: ${esc(STATUS[s.status].label)}. Go to card.">
        <span class="doc-seg-bar"></span><span class="doc-seg-name">${icon(STATUS[s.status].icon, 11)}${SHORT[s.key]}</span></button></li>`,
    )
    .join("");

  const next = r.nextExpiry
    ? `<p class="doc-sum-value"><strong class="tnum">${esc(longDate(r.nextExpiry.date))}</strong></p>
       <p class="doc-sum-note">${esc(SHORT[r.nextExpiry.key])} ${esc(r.nextExpiry.label.toLowerCase())} · ${esc(relDays(r.nextExpiry.date))}</p>`
    : `<p class="doc-sum-value"><strong>Nothing coming up</strong></p>`;

  return `
  <section class="card doc-summary doc-${r.worst}" aria-labelledby="doc-sum-title">
    <div class="doc-sum-cell doc-sum-ready">
      <h2 class="doc-sum-label" id="doc-sum-title">Travel readiness</h2>
      <p class="doc-sum-value"><strong class="tnum">${r.ready} of ${r.total}</strong> ${r.total === 1 ? "document" : "documents"} ready for travel</p>
      <ol class="doc-meter">${segments}</ol>
      <p class="doc-sum-note">${
        trip ? `Checked against your trip${trip.destination ? ` to ${esc(trip.destination)}` : ""}, back ${esc(longDate(trip.return))}.` : "No trip on file, so this assumes you are staying in the U.S."
      }${notNeeded ? ` ${esc(notNeeded)} not needed yet.` : ""}</p>
    </div>
    <div class="doc-sum-cell">
      <h2 class="doc-sum-label">${expired.length ? "Needs action" : "Next expiry"}</h2>
      ${expired.map((s) => `<p class="doc-sum-value doc-sum-expired"><strong>${icon("alert", 16)} ${esc(NOUN[s.key])} ${esc(countdown(s.expires, ctx.today).text)}</strong></p>`).join("")}
      ${expired.length && r.nextExpiry ? `<p class="doc-sum-note">Next expiry: ${esc(SHORT[r.nextExpiry.key])}, ${esc(longDate(r.nextExpiry.date))} · ${esc(relDays(r.nextExpiry.date))}</p>` : next}
    </div>
    <div class="doc-sum-cell">
      <h2 class="doc-sum-label">Trip on file</h2>
      ${
        trip
          ? `<p class="doc-sum-value"><strong>${esc(trip.destination || "Trip abroad")}</strong></p>
             <p class="doc-sum-note tnum">${esc(longDate(trip.depart))} to ${esc(longDate(trip.return))}</p>
             <p class="doc-sum-note">${plural(trip.days, "day")} abroad</p>`
          : `<p class="doc-sum-value"><strong>None yet</strong></p>
             <p class="doc-sum-note">Add one to test every document against your return date.</p>`
      }
      <a class="btn btn-sm doc-sum-action" href="#travel">${icon("travel", 15)}Plan a trip${icon("arrow", 14)}</a>
    </div>
  </section>`;
}

/* ---------- card: display ---------- */
function holderLine(s, docs, ctx) {
  const { esc } = ctx.h;
  const d = docs[s.key] || {};
  const number = (v) => (v ? `<span class="doc-number">${esc(v)}</span>` : "");
  const parts = {
    passport: [esc(d.country || "Country not set"), number(masked("passport", d.number))],
    visa: [esc(d.type || "F-1"), esc(d.issuedAt || "")],
    i20: [esc(d.school || "SEVIS record"), number(masked("i20", d.sevisId))],
    i94: [`Class ${esc(d.classOfAdmission || "F-1")}`, "Arrival record"],
    ead: [esc(d.category || "Optional Practical Training")],
  }[s.key];
  return parts.filter(Boolean).join('<span class="doc-dot" aria-hidden="true">·</span>');
}

function keyDates(s, docs) {
  const d = docs[s.key] || {};
  const on = (iso) => (isValidISO(iso) ? longDate(iso) : "Not added");
  switch (s.key) {
    case "passport":
      return [["Issued", on(d.issued)], ["Expires", on(d.expires)]];
    case "visa":
      return [["Issued", on(d.issued)], ["Expires", on(d.expires)], ...(d.entries ? [["Entries", d.entries === "M" ? "Multiple" : String(d.entries)]] : [])];
    case "i20":
      return [["Travel signature", on(d.travelSigned)], ["Signature valid until", on(s.expires)], ...s.facts.map((f) => [f.label, on(f.date)])];
    case "i94":
      return [["Most recent entry", on(d.lastEntry)], ["Admit until", isValidISO(d.admitUntil) ? longDate(d.admitUntil) : s.status === "ok" ? "D/S" : "Not added"]];
    default:
      if (s.status === "none") return [["OPT filing window opens", on(s.opens)], ["Program ends", on(docs.i20?.programEnd)]];
      return [["Starts", on(d.start)], ["Ends", on(d.end)], ["Unemployment used", `${s.unemployment.used} of ${s.unemployment.limit} days`]];
  }
}

// Passport renewal reminders 12, 9 and 6 months before expiry (TripIt style). Passed ones say so in words.
function remindersBlock(s, docs, ctx) {
  if (s.key !== "passport") return "";
  const r = passportReminders(docs, ctx.today);
  if (!r) return "";
  const { esc, icon, relDays } = ctx.h;
  const next = r.reminders.find((x) => !x.passed);
  const rows = r.reminders
    .map((x) => {
      const state = x.passed
        ? `${icon("check", 13)}<span>Passed</span>`
        : x === next
          ? `<span>Next · ${esc(relDays(x.date))}</span>`
          : `<span>Upcoming</span>`;
      return `<li class="${x.passed ? "is-passed" : x === next ? "is-next" : ""}"><span class="doc-remind-when">${x.months} months before</span><span class="tnum">${esc(longDate(x.date))}</span><span class="doc-remind-state">${state}</span></li>`;
    })
    .join("");
  const note = next ? "" : `<p class="doc-remind-note">All three reminders have passed. Your timeline asks you to renew by ${esc(longDate(r.renewBy))}.</p>`;
  return `<div class="doc-remind"><p class="doc-remind-title">Renewal reminders</p><ul>${rows}</ul>${note}</div>`;
}

function countdownBlock(s, ctx) {
  const { esc } = ctx.h;
  const block = (lead, big, tail, sub) =>
    `<div class="doc-countdown"><p class="doc-count">${lead ? `<span>${esc(lead)}</span>` : ""}<strong class="tnum">${esc(big)}</strong>${tail ? `<span>${esc(tail)}</span>` : ""}</p>
     <p class="doc-count-sub">${esc(sub)}</p></div>`;
  if (s.expires) {
    const c = countdown(s.expires, ctx.today);
    return block(c.lead, c.span, c.tail, `${s.countdownLabel} · ${longDate(s.expires)}`);
  }
  if (s.key === "i94" && s.status === "ok") return block("admitted for", "D/S", "", "Duration of status · no fixed end date");
  if (s.status === "none" && s.opens) {
    const c = countdown(s.opens, ctx.today, { ahead: "filing opens in", behind: "filing opened", now: "filing opens" });
    return block(c.lead, c.span, c.tail, `OPT filing window · ${longDate(s.opens)}`);
  }
  return block("", "No date yet", "", "Add your dates to start the countdown");
}

function validityBar(s) {
  const pct = Math.round(s.pctLeft * 100);
  // D/S has no end date, so a fill level would mean nothing: keep the row's space but draw no bar.
  if (!s.expires && s.status === "ok") return `<div class="doc-bar doc-bar-none" aria-hidden="true"></div>`;
  const label = s.expires ? `${pct}% of the validity period left` : "";
  if (!label) return `<div class="doc-bar" aria-hidden="true"><span></span></div>`;
  return `<div class="doc-bar" role="img" aria-label="${label}"><span style="--pct:${s.pctLeft > 0 ? Math.max(pct, 3) : 0}%"></span></div>`;
}

function ruleBlock(s, ctx) {
  const { esc, icon, sourceChip } = ctx.h;
  const rows = s.cites
    .map((c) => {
      const rule = c.ruleId ? ctx.rules[c.ruleId] : null;
      const title = c.title || rule?.title || "Rule";
      const quote = c.quote ?? rule?.quote;
      return `<li><strong>${esc(title)}</strong>${rule?.summary ? `<p>${esc(rule.summary)}</p>` : ""}${quote ? (c.note ? `<p class="doc-rule-note">${esc(quote)}</p>` : `<blockquote>${esc(quote)}</blockquote>`) : ""}
        <div class="doc-rule-src">${sourceChip(c.source)}<span>${esc(c.source?.label || "")}</span></div></li>`;
    })
    .join("");
  return `<details class="doc-rule"><summary>${icon("chevron", 12)}${s.cites.length > 1 ? "The rules behind this" : "The rule behind this"}</summary><ul>${rows}</ul></details>`;
}

function card(s, i, docs, ctx) {
  if (ui.editing === s.key) return formCard(s, i, docs, ctx);
  const { esc, icon, sourceChip } = ctx.h;
  const st = STATUS[s.status];
  const adding = s.key === "ead" && s.status === "none";
  // The engine's detail is a complete sentence on its own; drop the part the headline already says.
  const detail = s.detail.startsWith(`${s.headline}. `) ? s.detail.slice(s.headline.length + 2) : s.detail;
  return `
  <article class="card doc-card doc-${s.status}${ui.saved === s.key ? " doc-saved" : ""}" style="--i:${i}" data-doc-card="${s.key}" tabindex="-1" aria-labelledby="doc-${s.key}-title">
    <header class="doc-top">
      <span class="doc-icon" aria-hidden="true">${docIcon(s.key, ctx)}</span>
      <div class="doc-id">
        <h3 class="doc-title" id="doc-${s.key}-title">${esc(s.title)}</h3>
        <p class="doc-holder">${holderLine(s, docs, ctx)}</p>
      </div>
      <span class="pill ${st.pill}">${st.label}</span>
    </header>
    <div class="doc-body">
      ${countdownBlock(s, ctx)}
      ${validityBar(s)}
      <dl class="doc-dates">${keyDates(s, docs)
        .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd class="tnum">${esc(v)}</dd></div>`)
        .join("")}</dl>
      ${remindersBlock(s, docs, ctx)}
      <div class="doc-meaning">
        <p class="doc-headline">${icon(st.icon, 15)}<span>${esc(s.headline)}</span></p>
        <p class="doc-detail">${esc(detail)}</p>
        ${s.link ? `<a class="doc-link" href="${esc(s.link.href)}">${esc(s.link.label)}${icon("arrow", 13)}</a>` : ""}
      </div>
      ${ruleBlock(s, ctx)}
    </div>
    <footer class="doc-foot">
      ${sourceChip(s.source)}
      <button type="button" class="btn btn-sm" data-doc-edit="${s.key}" aria-label="${adding ? "Add OPT card" : EDIT[s.key]}">${
        adding ? `${icon("plus", 14)}Add OPT card` : `${svg("edit", 14)}Edit`
      }</button>
    </footer>
  </article>`;
}

/* ---------- card: edit form ---------- */
function draftFor(key, docs) {
  const d = docs[key] || {};
  const v = (name) => (isValidISO(d[name]) ? d[name] : "");
  switch (key) {
    case "passport":
      return { country: d.country || "", last4: last4Of(d.number), issued: v("issued"), expires: v("expires") };
    case "visa":
      return { issuedAt: d.issuedAt || "", issued: v("issued"), expires: v("expires") };
    case "i20":
      return { last4: last4Of(d.sevisId), travelSigned: v("travelSigned"), programStart: v("programStart"), programEnd: v("programEnd") };
    case "i94":
      return { ds: !isValidISO(d.admitUntil), admitUntil: v("admitUntil"), lastEntry: v("lastEntry") };
    default:
      return { category: d.category || EAD_CATEGORIES[0], start: v("start"), end: v("end"), unemploymentDaysUsed: String(d.unemploymentDaysUsed ?? 0) };
  }
}

function validate(key, draft) {
  const errors = {};
  for (const f of FIELDS[key]) {
    const v = typeof draft[f.name] === "string" ? draft[f.name].trim() : draft[f.name];
    if (f.type === "date") {
      if (f.offWhen && draft[f.offWhen]) continue;
      if (!v) {
        if (!f.optional) errors[f.name] = `Enter the ${f.what}.`;
      } else if (!isValidISO(v)) errors[f.name] = "Use a real date in YYYY-MM-DD form.";
      else if (f.after && isValidISO(draft[f.after]) && v <= draft[f.after]) errors[f.name] = f.afterMsg;
    } else if (f.type === "last4") {
      if (!/^[A-Za-z0-9]{0,4}$/.test(v)) errors[f.name] = "For your privacy, type only the last 4 characters.";
    } else if (f.type === "number") {
      const n = Number(v);
      if (v === "" || !Number.isInteger(n) || n < f.min || n > f.max) errors[f.name] = `Enter a whole number from ${f.min} to ${f.max}.`;
    } else if (f.type === "select") {
      if (!v) errors[f.name] = `Choose a ${f.label.toLowerCase()}.`;
    } else if (f.type === "text" && v.length > f.max) errors[f.name] = `Keep this under ${f.max} characters.`;
  }
  return errors;
}

function buildDoc(key, draft, old) {
  const t = (name) => String(draft[name] ?? "").trim();
  const prev = old && typeof old === "object" ? old : {};
  switch (key) {
    case "passport":
      return { ...prev, country: t("country"), number: masked("passport", t("last4").toUpperCase()), issued: t("issued"), expires: t("expires") };
    case "visa":
      return { type: "F-1", ...prev, issuedAt: t("issuedAt"), issued: t("issued"), expires: t("expires") };
    case "i20":
      return { ...prev, sevisId: masked("i20", t("last4").toUpperCase()), programStart: t("programStart"), programEnd: t("programEnd"), travelSigned: t("travelSigned") };
    case "i94":
      return { classOfAdmission: "F-1", ...prev, admitUntil: draft.ds ? "D/S" : t("admitUntil"), lastEntry: t("lastEntry") };
    default:
      return { ...prev, category: t("category"), start: t("start"), end: t("end"), unemploymentDaysUsed: Number(t("unemploymentDaysUsed")) };
  }
}

function field(key, f, ctx) {
  const { esc } = ctx.h;
  const id = `doc-${key}-${f.name}`;
  const value = ui.draft[f.name];
  const err = ui.errors[f.name];
  const hint = f.type === "last4" ? "Last 4 characters only. Never the full number." : f.name === "country" ? countryHint(value) : f.hint || "";
  const hasHint = Boolean(hint) || f.hint === true;
  const described = [hasHint ? `${id}-hint` : "", err ? `${id}-err` : ""].filter(Boolean).join(" ");
  const aria = `${err ? ' aria-invalid="true"' : ""}${described ? ` aria-describedby="${described}"` : ""}`;
  const notes = `${hasHint ? `<p class="doc-hint" id="${id}-hint">${esc(hint)}</p>` : ""}${err ? `<p class="doc-err" id="${id}-err">${esc(err)}</p>` : ""}`;

  if (f.type === "checkbox")
    return `<div class="doc-wide"><label class="doc-check" for="${id}"><input type="checkbox" class="check" id="${id}" name="${f.name}" ${value ? "checked" : ""}/>${esc(f.label)}</label></div>`;

  let control;
  if (f.type === "select") {
    const options = f.options.includes(value) || !value ? f.options : [value, ...f.options];
    control = `<select id="${id}" name="${f.name}"${aria}>${value ? "" : '<option value="">Choose…</option>'}${options
      .map((o) => `<option value="${esc(o)}"${o === value ? " selected" : ""}>${esc(o)}</option>`)
      .join("")}</select>`;
  } else if (f.type === "date") {
    control = `<input type="date" id="${id}" name="${f.name}" value="${esc(value)}" min="1990-01-01" max="2099-12-31"${f.offWhen && ui.draft[f.offWhen] ? " disabled" : ""}${aria}/>`;
  } else if (f.type === "last4") {
    control = `<input type="text" id="${id}" name="${f.name}" value="${esc(value)}" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Last 4 only, e.g. 4821"${aria}/>`;
  } else if (f.type === "number") {
    control = `<input type="number" id="${id}" name="${f.name}" value="${esc(value)}" min="${f.min}" max="${f.max}" step="1" inputmode="numeric"${aria}/>`;
  } else {
    control = `<input type="text" id="${id}" name="${f.name}" value="${esc(value)}" maxlength="${f.max}" autocomplete="off" placeholder="${esc(f.placeholder || "")}"${aria}/>`;
  }
  const label = `${esc(f.label)}${f.type === "last4" ? ' <span class="doc-label-note">last 4 only</span>' : f.optional ? ' <span class="doc-label-note">optional</span>' : ""}`;
  return `<div class="field${f.wide ? " doc-wide" : ""}"><label for="${id}">${label}</label>${control}${notes}</div>`;
}

function formCard(s, i, docs, ctx) {
  const { esc, icon } = ctx.h;
  const hasCard = Boolean(docs[s.key]);
  const heading = s.key === "ead" && !hasCard ? "Add OPT card" : EDIT[s.key];
  const count = Object.keys(ui.errors).length;
  return `
  <article class="card doc-card doc-editing" style="--i:${i}" data-doc-card="${s.key}" tabindex="-1" aria-labelledby="doc-${s.key}-title">
    <header class="doc-top">
      <span class="doc-icon" aria-hidden="true">${docIcon(s.key, ctx)}</span>
      <div class="doc-id">
        <h3 class="doc-title" id="doc-${s.key}-title">${esc(heading)}</h3>
        <p class="doc-holder">Saved only in this browser</p>
      </div>
    </header>
    <form class="doc-form" data-doc-form="${s.key}" novalidate>
      ${count ? `<p class="doc-form-error" role="alert">${icon("alert", 14)}Fix ${plural(count, "field")} to save.</p>` : ""}
      <div class="doc-fields">${FIELDS[s.key].map((f) => field(s.key, f, ctx)).join("")}</div>
      <div class="doc-form-actions">
        <button type="submit" class="btn btn-primary btn-sm">${icon("check", 14)}Save</button>
        <button type="button" class="btn btn-ghost btn-sm" data-doc-cancel>Cancel</button>
        ${s.key === "ead" && hasCard ? `<button type="button" class="btn btn-ghost btn-sm doc-remove" data-doc-remove>Remove card</button>` : ""}
      </div>
    </form>
  </article>`;
}

/* ---------- page ---------- */
export function view(ctx) {
  const { esc, icon } = ctx.h;
  const docs = safeDocs(ctx);
  const statuses = documentStatus(docs, ctx.today);
  const isDemo = JSON.stringify(docs) === JSON.stringify(DOCUMENTS);
  return `
  <div class="docs-page" data-doc-page>
    <header class="page-head">
      <div>
        <p class="eyebrow">Immigration documents</p>
        <h1>${esc(meta.label)}</h1>
        <p class="sub">Every date on your passport, visa, I-20, I-94 and OPT card, turned into a countdown and a plain-English answer.</p>
      </div>
    </header>
    ${summary(statuses, docs, ctx)}
    <h2 class="sr-only">Your documents</h2>
    <div class="doc-grid">
      ${statuses.map((s, i) => card(s, i, docs, ctx)).join("")}
      <aside class="card doc-privacy" style="--i:${statuses.length}" aria-labelledby="doc-privacy-title">
        <span class="doc-icon" aria-hidden="true">${svg("lock", 20)}</span>
        <h3 class="doc-title" id="doc-privacy-title">Stored only in this browser</h3>
        <p>Anchor keeps these dates in this browser's local storage. It only ever asks for the last 4 characters of a document number, never the whole thing.</p>
        <p class="doc-privacy-state">${isDemo ? "Showing demo data for a fictional student." : "Showing your saved edits."}</p>
        <button type="button" class="btn btn-sm" data-doc-reset>${icon("refresh", 14)}Reset to demo data</button>
      </aside>
    </div>
  </div>`;
}

export function items(ctx) {
  return documentItems(ctx.documents, ctx.today);
}

/* ---------- events ---------- */
function close(key, ctx) {
  ui.editing = null;
  ui.draft = null;
  ui.errors = {};
  ui.focus = { key, to: "edit" };
  ctx.rerender();
}

function save(key, docs, ctx, message) {
  ctx.saveDocuments(docs);
  ui.saved = key;
  close(key, ctx);
  // ctx.toast renders into the app's #toasts live region (role="status"), which announces the confirmation.
  ctx.toast(message);
}

function readForm(form, key) {
  for (const f of FIELDS[key]) {
    const el = form.elements[f.name];
    if (el) ui.draft[f.name] = f.type === "checkbox" ? el.checked : el.value;
  }
}

function onClick(e, page, ctx) {
  const t = e.target.closest("[data-doc-edit],[data-doc-cancel],[data-doc-remove],[data-doc-reset],[data-doc-jump]");
  if (!t || !page.contains(t)) return;
  const docs = safeDocs(ctx);

  if (t.dataset.docJump) {
    const target = page.querySelector(`[data-doc-card="${t.dataset.docJump}"]`);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
    target?.focus({ preventScroll: true });
  } else if (t.dataset.docEdit) {
    const key = t.dataset.docEdit;
    if (!KEYS.includes(key)) return;
    ui.editing = key;
    ui.draft = draftFor(key, docs);
    ui.errors = {};
    ui.focus = { key, to: "form" };
    ctx.rerender();
  } else if ("docCancel" in t.dataset) {
    close(ui.editing, ctx);
  } else if ("docRemove" in t.dataset) {
    save("ead", { ...docs, ead: null }, ctx, "OPT card removed.");
  } else if ("docReset" in t.dataset) {
    ctx.resetDocuments();
    ui.editing = null;
    ui.draft = null;
    ui.errors = {};
    ui.focus = { to: "reset" };
    ctx.rerender();
    ctx.toast("Demo data restored.");
  }
}

function onSubmit(e, ctx) {
  const form = e.target.closest("[data-doc-form]");
  if (!form) return;
  e.preventDefault();
  const key = form.dataset.docForm;
  if (ui.editing !== key) return;
  readForm(form, key);
  const errors = validate(key, ui.draft);
  if (Object.keys(errors).length) {
    ui.errors = errors;
    ui.focus = { key, to: "error" };
    ctx.rerender();
    return;
  }
  const docs = safeDocs(ctx);
  save(key, { ...docs, [key]: buildDoc(key, ui.draft, docs[key]) }, ctx, `${NOUN[key]} saved. Countdowns updated.`);
}

function onInput(e) {
  const form = e.target.closest("[data-doc-form]");
  const name = e.target.name;
  if (!form || !ui.draft || !name) return;
  ui.draft[name] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
  const spec = FIELDS[form.dataset.docForm]?.find((f) => f.offWhen === name);
  if (spec) form.elements[spec.name].disabled = e.target.checked;
  if (name === "country") {
    const hint = form.querySelector(`#${e.target.id}-hint`);
    if (hint) hint.textContent = countryHint(e.target.value);
  }
}

function restoreFocus(page) {
  const f = ui.focus;
  ui.focus = null;
  if (!f) return;
  const card = f.key ? page.querySelector(`[data-doc-card="${f.key}"]`) : null;
  const el =
    f.to === "reset"
      ? page.querySelector("[data-doc-reset]")
      : f.to === "form"
        ? card?.querySelector("select, input:not([disabled])")
        : f.to === "error"
          ? card?.querySelector('[aria-invalid="true"]')
          : card?.querySelector("[data-doc-edit]");
  el?.focus({ preventScroll: true });
}

export function mount(root, ctx) {
  // #main survives every render but this container is replaced, so its listeners go with it and never pile up.
  const page = root.querySelector("[data-doc-page]");
  if (!page) return;
  page.addEventListener("click", (e) => onClick(e, page, ctx));
  page.addEventListener("submit", (e) => onSubmit(e, ctx));
  page.addEventListener("input", onInput);
  page.addEventListener("change", onInput);
  page.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && ui.editing && e.target.closest("[data-doc-form]")) close(ui.editing, ctx);
  });
  restoreFocus(page);
  ui.saved = null;
}
