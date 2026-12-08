// Turns the student's immigration documents into statuses, countdowns and timeline deadlines. Pure: no DOM.
import { RULE_BY_ID, WATCH_SEED, SIX_MONTH_EXEMPT, SIX_MONTH_SOURCE, AVR_DESTINATIONS } from "../data/rules.js";
import { parseDate, fmt, addDays, addMonths, daysBetween } from "./rules-engine.js";
import { travelCheck } from "./travel.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TITLES = { passport: "Passport", visa: "F-1 visa stamp", i20: "Form I-20", i94: "I-94 record", ead: "EAD (OPT card)" };
const SOON_DAYS = 60;
const AVR_MAX_DAYS = 30;
const I94_SOURCE = { label: "CBP I-94 website", url: "https://i94.cbp.dhs.gov/", status: "check" };
const DS_RULING = WATCH_SEED.find((w) => w.id === "ds-rule");
const AVR_SET = new Set(AVR_DESTINATIONS.map((d) => d.toLowerCase()));

export function isValidISO(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && fmt(parseDate(s)) === s;
}

export function longDate(iso) {
  if (!isValidISO(iso)) return "No date";
  const d = parseDate(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

const EXEMPT_LOWER = new Set([...SIX_MONTH_EXEMPT].map((c) => c.toLowerCase()));
const COUNTRY_ALIASES = { "south korea": "korea", "republic of korea": "korea", uk: "united kingdom", "great britain": "united kingdom", uae: "united arab emirates" };
export const isSixMonthExempt = (country) => {
  const c = String(country || "").trim().toLowerCase().replace(/\s+/g, " ");
  return EXEMPT_LOWER.has(COUNTRY_ALIASES[c] || c);
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Calendar distance between two ISO dates (from <= to): "31 days", "5 mo 6 days", "1 yr 3 mo".
function span(from, to) {
  const days = daysBetween(from, to);
  if (days < 60) return plural(days, "day");
  const a = parseDate(from);
  const b = parseDate(to);
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (addMonths(from, months) > to) months -= 1;
  const rest = daysBetween(addMonths(from, months), to);
  const years = Math.floor(months / 12);
  const mo = months % 12;
  if (years) return mo ? `${years} yr ${mo} mo` : `${years} yr`;
  return rest ? `${mo} mo ${plural(rest, "day")}` : `${mo} mo`;
}

/** "expires in 1 yr 3 mo" / "expired 8 days ago" / "expires today", split so the UI can emphasize the span. */
export function countdown(iso, today, verbs = { ahead: "expires in", behind: "expired", now: "expires" }) {
  if (!isValidISO(iso) || !isValidISO(today)) return null;
  const days = daysBetween(today, iso);
  if (days === 0) return { lead: verbs.now, span: "today", tail: "", text: `${verbs.now} today`, days };
  if (days > 0) {
    const s = span(today, iso);
    return { lead: verbs.ahead, span: s, tail: "", text: `${verbs.ahead} ${s}`, days };
  }
  const s = span(iso, today);
  return { lead: verbs.behind, span: s, tail: "ago", text: `${verbs.behind} ${s} ago`, days };
}

function pctLeft(start, end, today) {
  if (!isValidISO(end)) return 0;
  const left = daysBetween(today, end);
  if (left <= 0) return 0;
  if (!isValidISO(start) || start >= end) return 1;
  return Math.min(1, left / daysBetween(start, end));
}

const cite = (ruleId, source) => ({ ruleId, source: source || RULE_BY_ID[ruleId].source });

function entry(key, o) {
  const cites = o.cites || [];
  return {
    key,
    title: TITLES[key],
    status: "ok",
    headline: "",
    detail: "",
    daysLeft: null,
    pctLeft: 0,
    ruleId: cites[0]?.ruleId ?? null,
    source: cites[0]?.source ?? null,
    expires: null,
    countdownLabel: "",
    facts: [],
    link: null,
    ...o,
    cites,
  };
}

const missing = (key, what, cites, extra = {}) =>
  entry(key, { status: "warn", headline: "Add your dates", detail: `Add ${what} so Anchor can count down to it.`, cites, ...extra });

/** The trip on file, or null. A trip only matters while the student has not come back from it yet. */
export function activeTrip(docs, today) {
  const t = docs?.trip;
  if (!t || !isValidISO(t.depart) || !isValidISO(t.return) || t.return < t.depart || t.return < today) return null;
  const destination = String(t.destination || "").trim();
  return { destination, to: destination || "your trip", depart: t.depart, return: t.return, days: daysBetween(t.depart, t.return) };
}

const fromWhere = (trip) => (trip.destination ? `from ${trip.destination}` : "from your trip");

function passportStatus(docs, today, trip) {
  const p = docs.passport;
  const country = String(p?.country || "").trim();
  const exempt = isSixMonthExempt(country);
  const cites = [cite("passport-validity", exempt ? SIX_MONTH_SOURCE : undefined)];
  if (!isValidISO(p?.expires)) return missing("passport", "your passport's expiry date", cites);

  const daysLeft = daysBetween(today, p.expires);
  const on = longDate(p.expires);
  const base = { daysLeft, pctLeft: pctLeft(p.issued, p.expires, today), expires: p.expires, countdownLabel: "Passport", cites };

  if (daysLeft < 0)
    return entry("passport", {
      ...base,
      status: "bad",
      headline: "Expired: renew before any travel",
      detail: `Your passport expired on ${on}. You need a valid passport to re-enter the U.S., so renew it before you book any international trip.`,
    });
  if (trip && p.expires < trip.return)
    return entry("passport", {
      ...base,
      status: "bad",
      headline: "Expires before you return",
      detail: `Your passport expires ${on}, before you come back ${fromWhere(trip)} on ${longDate(trip.return)}. Renew it before you fly.`,
    });

  if (exempt) {
    const soon = p.expires < addMonths(today, 6);
    return entry("passport", {
      ...base,
      headline: soon ? "Valid for re-entry" : "Valid for travel",
      detail: `${country} is on the U.S. six-month exemption list, so your passport only needs to be valid through the day you re-enter the U.S. ${
        soon ? `It expires ${on}, so start the renewal soon.` : `Yours is good until ${on}.`
      }`,
    });
  }

  const needThrough = addMonths(trip ? trip.return : today, 6);
  if (p.expires < needThrough)
    return entry("passport", {
      ...base,
      status: "warn",
      headline: "Under six months of validity",
      detail: trip
        ? `To re-enter, your passport must be valid for six months after you come back on ${longDate(trip.return)}: that is through ${longDate(needThrough)}. Yours expires ${on}. Renew it before you travel.`
        : `To re-enter the U.S. after a trip, your passport must be valid for at least six months past the re-entry date. Yours expires ${on}, so renew it before you travel.`,
    });
  return entry("passport", {
    ...base,
    headline: "Valid for travel",
    detail: `To re-enter the U.S., your passport must be valid for six months past your re-entry date. Yours is good until ${on}.`,
  });
}

function visaStatus(docs, today, trip) {
  const v = docs.visa;
  if (!isValidISO(v?.expires)) return missing("visa", "your visa's expiry date", [cite("visa-stamp")]);

  const daysLeft = daysBetween(today, v.expires);
  const expired = daysLeft < 0;
  const on = longDate(v.expires);
  const post = String(v.issuedAt || "").trim();
  const base = { daysLeft, pctLeft: pctLeft(v.issued, v.expires, today), expires: v.expires, countdownLabel: "Visa stamp", cites: [cite("visa-stamp")] };

  if (trip && v.expires < trip.return) {
    const nearby = AVR_SET.has(trip.destination.toLowerCase());
    if (nearby && trip.days < AVR_MAX_DAYS)
      return entry("visa", {
        ...base,
        status: "warn",
        headline: "Covered by automatic revalidation",
        detail: `Your visa ${expired ? "expired" : "expires"} ${on}, but a ${plural(trip.days, "day")} trip to ${trip.destination} is under ${AVR_MAX_DAYS} days, so you can come back on it with a valid I-20 and an unexpired I-94. Confirm with your DSO before you go.`,
        cites: [cite("avr"), cite("visa-stamp")],
      });
    const tooLong = nearby ? ` Automatic revalidation only covers trips under ${AVR_MAX_DAYS} days.` : "";
    return entry("visa", {
      ...base,
      status: "bad",
      headline: expired ? "New visa needed to come back" : "Expires before you return",
      detail: expired
        ? `Your visa expired on ${on}. That's OK while you stay in the U.S., but you can't come back ${fromWhere(trip)} on ${longDate(trip.return)} without a new one. Book a visa appointment${post ? ` at ${post}` : ""} before you go.${tooLong}`
        : `Your visa expires ${on}, before you come back ${fromWhere(trip)} on ${longDate(trip.return)}. You need a valid visa on the day you re-enter, so renew it${post ? ` at ${post}` : ""} during the trip or return earlier.${tooLong}`,
    });
  }

  if (expired)
    return entry("visa", {
      ...base,
      status: "warn",
      headline: "OK to stay, not to re-enter",
      detail: "Expired, and that's OK while you stay in the U.S. You need a new visa to come back from a trip home.",
    });
  return entry("visa", {
    ...base,
    headline: "Valid for re-entry",
    detail: trip
      ? `Your visa is valid until ${on}, which covers your return ${fromWhere(trip)} on ${longDate(trip.return)}.`
      : `Your visa is valid until ${on}. You can travel abroad and come back on it until then.`,
  });
}

// `sig` is Travel check's own I-20 verdict for the trip on file, so both pages judge the signature the same way.
function i20Status(docs, today, trip, sig) {
  const d = docs.i20;
  const months = docs.ead ? 6 : 12;
  const validity = `${months} months${docs.ead ? " while you are on OPT" : ""}`;
  const cites = [cite("i20-travel"), cite("opt-window")];
  const facts = isValidISO(d?.programEnd)
    ? [
        { label: "Program ends", date: d.programEnd },
        { label: "OPT filing window opens", date: addDays(d.programEnd, -90), ruleId: "opt-window" },
      ]
    : [];

  if (!isValidISO(d?.travelSigned))
    return entry("i20", {
      status: "warn",
      headline: "No travel signature on file",
      detail: `Add the date your DSO last signed page 2 of your I-20. To re-enter the U.S. the signature must be less than ${months} months old.`,
      countdownLabel: "Travel signature",
      cites,
      facts,
    });

  const expires = addMonths(d.travelSigned, months);
  const daysLeft = daysBetween(today, expires);
  const until = longDate(expires);
  const base = { daysLeft, pctLeft: pctLeft(d.travelSigned, expires, today), expires, countdownLabel: "Travel signature", cites, facts };

  if (daysLeft < 0)
    return entry("i20", {
      ...base,
      status: "bad",
      headline: "Travel signature expired",
      detail: `Your DSO's signature from ${longDate(d.travelSigned)} was valid ${validity} and ran out on ${until}. It does not affect your stay, but get a new one before you leave the U.S.`,
    });

  const warnings = [];
  const covered = trip && sig?.status === "pass";
  if (trip && (sig ? sig.status === "fail" : trip.return > expires)) {
    warnings.push({
      headline: "New signature needed before your trip",
      detail: `Your travel signature is valid ${validity}, until ${until}. You come back ${fromWhere(trip)} on ${longDate(trip.return)}, ${plural(
        daysBetween(expires, trip.return),
        "day",
      )} after it expires. Ask your DSO to sign your I-20 again before you fly on ${longDate(trip.depart)}.`,
    });
  }
  if (trip && trip.return > addMonths(trip.depart, 5)) {
    cites.push(cite("five-month-absence"));
    warnings.push({
      headline: "Trip is longer than five months",
      detail: `F-1 students can generally re-enter after five months or less abroad; a longer absence can mean you need a new I-20. Talk to your DSO before you book.`,
    });
  }
  if (!warnings.length && !covered && daysLeft <= SOON_DAYS) {
    warnings.push({
      headline: "Travel signature expires soon",
      detail: `Your travel signature is valid ${validity}, until ${until}. If you plan to travel after that, ask your DSO for a new one first.`,
    });
  }
  if (warnings.length)
    return entry("i20", { ...base, status: "warn", headline: warnings[0].headline, detail: warnings.map((w) => w.detail).join(" ") });

  if (covered)
    return entry("i20", {
      ...base,
      headline: "Travel signature covers your trip",
      detail: `${sig.detail}${daysLeft <= SOON_DAYS ? " Get a new signature before any later trip." : ""}`,
    });
  return entry("i20", {
    ...base,
    headline: "Travel signature valid",
    detail: `Signed ${longDate(d.travelSigned)} and valid ${validity} for re-entry, until ${until}.`,
  });
}

function i94Status(docs, today) {
  const r = docs.i94;
  const until = String(r?.admitUntil || "").trim();

  if (/^d\/?s$/i.test(until)) {
    const ruled = DS_RULING ? longDate(DS_RULING.date) : "Nov 16, 2026";
    return entry("i94", {
      headline: "Duration of status",
      detail: `You are admitted for as long as you keep your F-1 status, with no fixed end date. A federal court vacated the fixed-date admission rule on ${ruled}; it is on appeal watch, so Anchor keeps tracking it.`,
      pctLeft: 1,
      countdownLabel: "Admitted until",
      link: { href: "#watch", label: "See it in the Watcher" },
      cites: [
        {
          ruleId: null,
          title: DS_RULING?.title || "Duration-of-status rule (appeal watch)",
          quote: DS_RULING?.body || "",
          note: true,
          source: { label: `${DS_RULING?.sourceLabel || "Federal Register"} (appeal watch)`, url: DS_RULING?.url || "#", status: "check" },
        },
      ],
    });
  }

  const cites = [{ ruleId: null, title: "I-94 admit-until date", quote: "Your I-94 record shows the date your admission ends. Look up your most recent record on the CBP website.", note: true, source: I94_SOURCE }];
  if (!isValidISO(until)) return missing("i94", "your I-94 admit-until date, or mark it D/S,", cites, { countdownLabel: "Admitted until" });

  const daysLeft = daysBetween(today, until);
  const base = { daysLeft, pctLeft: pctLeft(r.lastEntry, until, today), expires: until, countdownLabel: "Admitted until", cites };
  if (daysLeft < 0)
    return entry("i94", {
      ...base,
      status: "bad",
      headline: "Admission period ended",
      detail: `Your I-94 shows you were admitted until ${longDate(until)}. Staying past that date puts your status at risk. Contact your DSO today.`,
    });
  if (daysLeft <= SOON_DAYS)
    return entry("i94", {
      ...base,
      status: "warn",
      headline: "Admission period ends soon",
      detail: `Your I-94 shows you are admitted until ${longDate(until)}. Talk to your DSO now about extending your stay or leaving on time.`,
    });
  return entry("i94", { ...base, headline: "Admitted until a fixed date", detail: `Your I-94 shows you are admitted until ${longDate(until)}.` });
}

const eadLimit = (ead) => (/stem|\(c\)\(3\)\(c\)/i.test(String(ead?.category || "")) ? 150 : 90);
const eadUsed = (ead) => Math.max(0, Math.floor(Number(ead?.unemploymentDaysUsed) || 0));

function eadStatus(docs, today) {
  const e = docs.ead;
  if (!e || typeof e !== "object") {
    const end = docs.i20?.programEnd;
    const opens = isValidISO(end) ? addDays(end, -90) : null;
    return entry("ead", {
      status: "none",
      headline: "No OPT card yet",
      detail: opens
        ? `No OPT card yet. Your OPT filing window opens ${longDate(opens)}.`
        : "No OPT card yet. Add your program end date to your I-20 to see when your OPT filing window opens.",
      countdownLabel: "OPT filing window",
      opens,
      cites: [cite("opt-window")],
    });
  }

  const cites = [cite("opt-unemployment")];
  const limit = eadLimit(e);
  const used = eadUsed(e);
  const unemployment = { used, limit, left: Math.max(0, limit - used) };
  if (!isValidISO(e.end)) return missing("ead", "your OPT card's end date", cites, { unemployment, countdownLabel: "OPT card" });

  const daysLeft = daysBetween(today, e.end);
  const on = longDate(e.end);
  const usedText = `You have used ${used} of ${limit} unemployment days.`;
  const base = { daysLeft, pctLeft: pctLeft(e.start, e.end, today), expires: e.end, countdownLabel: "OPT card", cites, unemployment };

  if (daysLeft < 0)
    return entry("ead", {
      ...base,
      status: "bad",
      headline: "OPT card expired",
      detail: `Your work authorization ended on ${on}. You generally have 60 days from then to leave, transfer or change status, so plan the next step with your DSO now.`,
      cites: [...cites, cite("grace-60")],
    });
  if (used >= limit)
    return entry("ead", {
      ...base,
      status: "bad",
      headline: "Unemployment limit reached",
      detail: `${usedText} That is the maximum, and it puts your F-1 status at risk. Contact your DSO today.`,
    });
  if (used >= limit - 30)
    return entry("ead", {
      ...base,
      status: "warn",
      headline: `${plural(unemployment.left, "unemployment day")} left`,
      detail: `${usedText} Report any new job in the SEVP Portal as soon as you start so the count stops.`,
    });
  if (daysLeft <= SOON_DAYS)
    return entry("ead", { ...base, status: "warn", headline: "OPT card ends soon", detail: `Your work authorization ends ${on}. ${usedText}` });
  if (isValidISO(e.start) && e.start > today)
    return entry("ead", { ...base, headline: "OPT approved", detail: `You can start working on ${longDate(e.start)}, and the card runs until ${on}. ${usedText}` });
  return entry("ead", { ...base, headline: "Work authorized", detail: `You can work in your field of study until ${on}. ${usedText}` });
}

/** One status per document, always in the order passport, visa, i20, i94, ead. */
export function documentStatus(docs, today) {
  const d = docs && typeof docs === "object" ? docs : {};
  const trip = activeTrip(d, today);
  // With a trip on file, the I-20 verdict comes from the same engine Travel check runs.
  const sig = trip ? travelCheck({ documents: d, trip, today, programEnd: d.i20?.programEnd }).checks.find((c) => c.id === "i20") : null;
  return [passportStatus(d, today, trip), visaStatus(d, today, trip), i20Status(d, today, trip, sig), i94Status(d, today), eadStatus(d, today)];
}

/** Header summary: how many of the documents the student holds are ready, and what expires next. */
export function travelReadiness(statuses) {
  const held = statuses.filter((s) => s.status !== "none");
  const next = statuses.filter((s) => s.expires && s.daysLeft >= 0).sort((a, b) => a.daysLeft - b.daysLeft)[0];
  return {
    ready: held.filter((s) => s.status === "ok").length,
    total: held.length,
    notNeeded: statuses.filter((s) => s.status === "none").map((s) => s.key),
    nextExpiry: next ? { key: next.key, title: next.title, label: next.countdownLabel, date: next.expires, daysLeft: next.daysLeft } : null,
    worst: ["bad", "warn", "ok"].find((x) => held.some((s) => s.status === x)) || "none",
  };
}

// Six months ahead is the target; if that already passed, give a realistic date a month out instead of an overdue item.
function passportRenewBy(expires, today) {
  const sixAhead = addMonths(expires, -6);
  return sixAhead > today ? sixAhead : addDays(today, 30) < expires ? addDays(today, 30) : today;
}

/**
 * Renewal reminders 12, 9 and 6 months before the passport expires, each marked passed once its day is behind us,
 * plus the renew-by date the timeline's "Renew passport" item uses. The six-month reminder passes on the same day
 * the passport card switches to "renew soon" (exempt countries) or "Under six months of validity" (the rest).
 */
export function passportReminders(docs, today) {
  const expires = docs?.passport?.expires;
  if (!isValidISO(expires) || !isValidISO(today)) return null;
  return {
    expires,
    reminders: [12, 9, 6].map((months) => {
      const date = addMonths(expires, -months);
      return { months, date, passed: date < today };
    }),
    renewBy: passportRenewBy(expires, today),
  };
}

const item = (ruleId, extra) => ({ category: "immigration", severity: "high", ruleId, source: RULE_BY_ID[ruleId].source, origin: "documents", ...extra });

/** Timeline items in the rules-engine shape. The I-20 travel-signature deadline stays with deriveDeadlines. */
export function documentItems(docs, today) {
  const d = docs && typeof docs === "object" ? docs : {};
  const trip = activeTrip(d, today);
  const [passport, visa] = documentStatus(d, today);
  const out = [];

  const p = d.passport;
  if (isValidISO(p?.expires) && p.expires <= addMonths(today, 24)) {
    const country = String(p.country || "").trim();
    const renewBy = passportRenewBy(p.expires, today);
    out.push(
      item("passport-validity", {
        id: "doc-passport-renew",
        title: "Renew passport",
        date: renewBy,
        severity: passport.status === "bad" ? "critical" : "high",
        source: passport.source,
        why: isSixMonthExempt(country)
          ? `Your ${country} passport expires ${longDate(p.expires)}. ${country} is on the U.S. exemption list, so it only has to be valid on the day you re-enter the U.S., but renewing six months ahead keeps every trip simple.`
          : `Your ${country ? `${country} ` : ""}passport expires ${longDate(p.expires)}. To re-enter the U.S. it must be valid for six months past your re-entry date, so after ${longDate(renewBy)} any trip abroad puts your return at risk.`,
        steps: [
          `Check renewal processing times with ${country ? `the ${country} consulate or representative office` : "your country's consulate"}`,
          "Renew before you book any international trip",
          "Update the new dates in My Documents",
        ],
      }),
    );
  }

  if (visa.status === "bad" && trip) {
    const post = String(d.visa.issuedAt || "").trim();
    const bookBy = addDays(trip.depart, -7);
    out.push(
      item("visa-stamp", {
        id: "doc-visa-appointment",
        title: "Book a visa appointment before your trip",
        date: bookBy < today ? today : bookBy,
        severity: "critical",
        why: `Your F-1 visa ${visa.daysLeft < 0 ? "expired" : "expires"} ${longDate(d.visa.expires)}. That is fine while you stay in the U.S., but you need a valid visa to come back ${fromWhere(trip)} on ${longDate(trip.return)}.`,
        steps: [
          post ? `Book an F-1 visa appointment at ${post}` : "Book an F-1 visa appointment at the U.S. embassy or consulate where you will be",
          "Bring your passport, your I-20 with a current travel signature, transcripts and proof of funding",
          "Keep your return flight flexible until the visa is back in your passport",
        ],
      }),
    );
  }

  const e = d.ead;
  if (e && typeof e === "object" && isValidISO(e.end)) {
    out.push(
      item("grace-60", {
        id: "doc-ead-end",
        title: "OPT work authorization (EAD) ends",
        date: e.end,
        severity: "critical",
        why: `Your OPT card expires ${longDate(e.end)}. After that day you can no longer work on it, and you generally have 60 days to leave, transfer or change status.`,
        steps: [
          "If your degree qualifies, ask your DSO about the STEM OPT extension: you can file up to 90 days before this date",
          "Otherwise decide with your DSO: new program, change of status or departure",
        ],
      }),
    );

    if (e.end >= today) {
      const limit = eadLimit(e);
      const used = eadUsed(e);
      const left = limit - used;
      const from = isValidISO(e.start) && e.start > today ? e.start : today;
      const date = left <= 0 ? today : addDays(from, left);
      if (date <= e.end)
        out.push(
          item("opt-unemployment", {
            id: "doc-ead-unemployment",
            title: left <= 0 ? "OPT unemployment limit reached" : `OPT unemployment limit: ${plural(left, "day")} left`,
            date,
            severity: "critical",
            why:
              left <= 0
                ? `You have used ${used} of ${limit} unemployment days on OPT. Contact your DSO today.`
                : `You have used ${used} of ${limit} unemployment days on OPT. Unemployed every day from ${from === today ? "today" : longDate(from)}, you would reach the limit on this date.`,
            steps: ["Report any new job in the SEVP Portal within 10 days of starting", "Tell your DSO if you are getting close to the limit"],
          }),
        );
    }
  }

  return out;
}
