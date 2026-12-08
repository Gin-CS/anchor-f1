// Travel check: a trip plus the student's documents in, a go / no-go verdict with cited rules out. Pure functions, no DOM.
import { RULE_BY_ID, SIX_MONTH_EXEMPT, SIX_MONTH_SOURCE, AVR_DESTINATIONS } from "../data/rules.js";
import { addDays, addMonths, daysBetween, parseDate, todayISO } from "./rules-engine.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const isISO = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const norm = (s) => String(s ?? "").trim().toLowerCase();
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const ALIASES = { "south korea": "korea", "republic of korea": "korea", uk: "united kingdom", "great britain": "united kingdom", uae: "united arab emirates" };
const canon = (s) => ALIASES[norm(s)] || norm(s);
const EXEMPT = new Set([...SIX_MONTH_EXEMPT].map(norm));
const AVR = new Set(AVR_DESTINATIONS.map(norm));
// Automatic revalidation is not available to nationals of designated state sponsors of terrorism (22 CFR 41.112(d)).
const AVR_EXCLUDED = new Set(["cuba", "iran", "north korea", "syria"]);
export { canon as canonCountry };

export function longDate(iso) {
  const d = parseDate(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}
function medDate(iso) {
  const d = parseDate(iso);
  return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** Move n weekdays forward (or back when n is negative). Public holidays are not skipped. */
export function addBusinessDays(iso, n) {
  const step = n < 0 ? -1 : 1;
  let left = Math.abs(n);
  let cur = iso;
  while (left > 0) {
    cur = addDays(cur, step);
    const dow = parseDate(cur).getUTCDay();
    if (dow !== 0 && dow !== 6) left--;
  }
  return cur;
}

const ruleSource = (ruleId) => RULE_BY_ID[ruleId]?.source || null;
const DS_SOURCE = { label: "8 CFR 214.2(f)(5)", url: RULE_BY_ID["grace-60"]?.source.url, status: "check" };

function makeCheck(id, label, status, detail, ruleId, fix = null, source = null) {
  return { id, label, status, detail, ruleId, source: source || ruleSource(ruleId), fix };
}

function incomplete(message) {
  return { verdict: "caution", headline: message, error: message, checks: [], fixPlan: [], summary: { passed: 0, toFix: 0, failed: 0, warned: 0 }, tripDays: 0, marks: [] };
}

export function travelCheck({ documents, trip, today, programEnd } = {}) {
  const docs = documents || {};
  const t = trip || docs.trip || {};
  const now = isISO(today) ? today : todayISO();
  const depart = t.depart;
  const ret = t.return;
  if (!isISO(depart) || !isISO(ret)) return incomplete("Add your departure and return dates to run the check");
  if (ret < depart) return incomplete("Your return date is before your departure date");

  const dest = String(t.destination || "").trim();
  const destName = dest && norm(dest) !== "other" ? dest : "your destination";
  const tripDays = daysBetween(depart, ret);
  const due = (iso) => (iso < now ? now : iso);
  const checks = [];
  const plan = [];
  const addPlan = (key, item) =>
    plan.push({ category: "immigration", origin: "travel", ...item, id: `trip-${key}-${item.date}`, source: item.source || ruleSource(item.ruleId) });

  /* I-20 travel signature (computed first: automatic visa revalidation depends on it) */
  const signed = docs.i20?.travelSigned;
  const sigMonths = docs.ead ? 6 : 12;
  const sigExpires = isISO(signed) ? addMonths(signed, sigMonths) : null;
  const sigOk = !!sigExpires && sigExpires >= ret;
  const sigIdeal = addBusinessDays(depart, -10);
  const sigLate = sigIdeal < now;
  const sigFix = { title: sigExpires ? "Request a new travel signature" : "Request a travel signature", by: due(sigIdeal) };
  let i20Check;
  if (!sigExpires) {
    i20Check = makeCheck(
      "i20",
      "I-20 travel signature",
      "warn",
      "No travel signature date on file. Add it in My Documents, or ask your DSO to sign your I-20 for travel.",
      "i20-travel",
      sigFix,
    );
  } else if (sigOk) {
    i20Check = makeCheck(
      "i20",
      "I-20 travel signature",
      "pass",
      `Signed ${medDate(signed)} and valid ${sigMonths} months${docs.ead ? " (6 while on OPT)" : ""}, through ${medDate(sigExpires)}. That covers your return on ${medDate(ret)}.`,
      "i20-travel",
    );
  } else {
    const gap = daysBetween(sigExpires, ret);
    i20Check = makeCheck(
      "i20",
      "I-20 travel signature",
      "fail",
      `Signed ${medDate(signed)}, so it runs out ${medDate(sigExpires)}: ${plural(gap, "day")} before you return on ${medDate(ret)}.`,
      "i20-travel",
      sigFix,
    );
  }
  if (!sigOk) {
    addPlan("i20-signature", {
      title: "Request a new I-20 travel signature",
      date: sigFix.by,
      severity: sigExpires ? "critical" : "high",
      ruleId: "i20-travel",
      why:
        (sigExpires
          ? `Your travel signature runs out ${medDate(sigExpires)}, before you return on ${medDate(ret)}.`
          : "There is no travel signature date on file for your I-20.") +
        (sigLate
          ? ` DSOs take 5-10 business days and you fly on ${medDate(depart)}, so ask today and request expedited handling.`
          : ` DSOs take 5-10 business days, so ask at least 10 business days before your ${medDate(depart)} flight.`),
      steps: [
        "Send the request to your DSO (use the drafted email) or file it in the international office portal",
        "Collect or download the signed I-20 before your flight",
        "Carry the signed I-20 in your carry-on, not in checked luggage",
      ],
    });
  }

  /* Passport */
  const passport = docs.passport || {};
  const country = String(passport.country || "").trim();
  const exempt = EXEMPT.has(canon(country));
  if (!isISO(passport.expires)) {
    checks.push(makeCheck("passport", "Passport validity", "warn", "No passport expiry date on file. Add it in My Documents to check this.", "passport-validity"));
  } else {
    const needed = exempt ? ret : addMonths(ret, 6);
    const ok = passport.expires >= needed;
    const exp = medDate(passport.expires);
    let detail;
    if (exempt && ok) detail = `${country} is on the U.S. six-month exemption list, so your passport only has to be valid through your return on ${medDate(ret)}. It expires ${exp}.`;
    else if (exempt) detail = `${country} is exempt from the six-month rule, but your passport expires ${exp}, before your return on ${medDate(ret)}.`;
    else if (ok) detail = `Six-month rule: it must be valid through ${medDate(needed)}, six months after your return. It expires ${exp}.`;
    else
      detail = `${country || "Your passport country"} is not on the exemption list, so the six-month rule applies: it must be valid through ${medDate(needed)}. It expires ${exp}.`;
    const fix = ok ? null : { title: "Renew your passport", by: due(addDays(depart, -30)) };
    checks.push(makeCheck("passport", "Passport validity", ok ? "pass" : "fail", detail, "passport-validity", fix, exempt ? SIX_MONTH_SOURCE : null));
    if (fix) {
      addPlan("passport", {
        title: "Renew your passport",
        date: fix.by,
        severity: "critical",
        ruleId: "passport-validity",
        why: `To re-enter on ${medDate(ret)} your passport must be valid through ${medDate(needed)}; it expires ${exp}.`,
        steps: [
          `Ask ${country ? `the ${country} embassy or consulate` : "your country's embassy or consulate"} how long a renewal takes`,
          "If your valid visa is in the old passport, keep it and carry both passports",
          "Update the passport details in My Documents",
        ],
      });
    }
  }

  /* Visa stamp, or automatic visa revalidation */
  const visa = docs.visa || {};
  const i94Until = docs.i94?.admitUntil;
  const i94Valid = !i94Until || /^d\/s$/i.test(String(i94Until).trim()) || (isISO(i94Until) && i94Until >= ret);
  const avrDest = AVR.has(canon(dest)) && i94Valid && !AVR_EXCLUDED.has(canon(country));
  const shortTrip = tripDays < 30;
  if (!isISO(visa.expires)) {
    checks.push(makeCheck("visa", "F-1 visa stamp", "warn", "No visa expiry date on file. Add it in My Documents to check this.", "visa-stamp"));
  } else if (visa.expires >= ret) {
    checks.push(makeCheck("visa", "F-1 visa stamp", "pass", `Valid through ${medDate(visa.expires)}, which covers your return on ${medDate(ret)}.`, "visa-stamp"));
  } else {
    const expired = visa.expires < now ? `Expired ${medDate(visa.expires)}` : `Expires ${medDate(visa.expires)}, before your return`;
    if (avrDest && shortTrip && sigOk) {
      checks.push(
        makeCheck(
          "visa",
          "F-1 visa stamp",
          "pass",
          `${expired}, but automatic visa revalidation covers a ${tripDays}-day trip to ${dest}. Carry your I-20 and I-94 record.`,
          "avr",
        ),
      );
    } else if (avrDest && shortTrip) {
      checks.push(
        makeCheck(
          "visa",
          "F-1 visa stamp",
          "fail",
          `${expired}. Automatic visa revalidation can cover this ${tripDays}-day trip to ${dest}, but only with a valid I-20 travel signature.`,
          "avr",
          { title: "Get the I-20 travel signature so revalidation applies", by: sigFix.by },
        ),
      );
    } else {
      const atHome = canon(dest) === canon(country) && visa.issuedAt;
      const where = atHome ? visa.issuedAt : "a U.S. embassy or consulate";
      const fix = { title: `Book a visa appointment at ${where}`, by: due(addDays(depart, -7)) };
      const tooLong = avrDest ? ` Automatic revalidation only covers trips under 30 days; this one is ${tripDays}.` : "";
      checks.push(
        makeCheck(
          "visa",
          "F-1 visa stamp",
          "fail",
          `${expired}. That is fine while you stay in the U.S., but you need a valid visa to come back from ${destName}.${tooLong}`,
          "visa-stamp",
          fix,
        ),
      );
      addPlan("visa-appointment", {
        title: fix.title,
        date: fix.by,
        severity: "critical",
        ruleId: "visa-stamp",
        why: `Your F-1 visa ${visa.expires < now ? "expired" : "expires"} ${medDate(visa.expires)}, and a visa can only be renewed outside the U.S. Book the interview now so the new visa is in your passport before you fly back on ${medDate(ret)}.`,
        steps: [
          "Complete Form DS-160 and pay the visa application fee",
          `Book the earliest interview slot after you land on ${medDate(depart)}`,
          "Bring your passport, signed I-20, SEVIS fee receipt and proof of funding",
          "Leave buffer days: the consulate keeps your passport until the visa is issued",
        ],
      });
    }
  }

  checks.push(i20Check);

  /* Trip length */
  const limit = addMonths(depart, 5);
  if (ret <= limit) {
    checks.push(makeCheck("absence", "Trip length", "pass", `${plural(tripDays, "day")} abroad, within the five-month limit (which would fall on ${medDate(limit)}).`, "five-month-absence"));
  } else {
    const fix = { title: `Return by ${medDate(limit)}, or ask your DSO about a new I-20`, by: due(addDays(depart, -14)) };
    checks.push(
      makeCheck(
        "absence",
        "Trip length",
        "fail",
        `${plural(tripDays, "day")} abroad passes the five-month limit on ${medDate(limit)}. Longer absences can require a new I-20.`,
        "five-month-absence",
        fix,
      ),
    );
    addPlan("absence", {
      title: "Talk to your DSO about being abroad more than 5 months",
      date: fix.by,
      severity: "critical",
      ruleId: "five-month-absence",
      why: `You would be out of the U.S. from ${medDate(depart)} to ${medDate(ret)}. F-1 students can generally re-enter after five months or less; a longer absence can require a new I-20.`,
      steps: [`Move your return to ${medDate(limit)} or earlier if you can`, "If not, ask your DSO what a longer absence means for your SEVIS record before you leave"],
    });
  }

  /* Return versus program end */
  const end = isISO(programEnd) ? programEnd : docs.i20?.programEnd;
  if (!isISO(end)) {
    checks.push(makeCheck("program-end", "Return before program end", "warn", "No program end date on file. Add it to your I-20 in My Documents to check this.", "opt-window"));
  } else if (ret <= end) {
    checks.push(
      makeCheck("program-end", "Return before program end", "pass", `You return ${medDate(ret)}, ${plural(daysBetween(ret, end), "day")} before your program ends on ${medDate(end)}.`, "opt-window"),
    );
  } else {
    const fix = { title: "Confirm your OPT plan with your DSO before you leave", by: due(addDays(depart, -14)) };
    checks.push(
      makeCheck(
        "program-end",
        "Return before program end",
        "warn",
        `You return ${medDate(ret)}, after your program ends on ${medDate(end)}. Re-entry after that needs approved OPT and your EAD card.`,
        "opt-window",
        fix,
      ),
    );
    addPlan("program-end", {
      title: fix.title,
      date: fix.by,
      severity: "high",
      ruleId: "opt-window",
      why: `Your program ends ${medDate(end)} and you plan to return on ${medDate(ret)}. Without approved OPT and an EAD you may not be able to re-enter in F-1 status.`,
      steps: ["Ask your DSO whether to travel before your OPT is approved", "If you already have an EAD, carry it with proof of employment or a job search"],
    });
  }

  /* I-94 */
  const admit = String(docs.i94?.admitUntil || "").trim();
  const usesAvr = checks.some((c) => c.id === "visa" && c.ruleId === "avr");
  if (/^d\s*\/?\s*s$/i.test(admit)) {
    checks.push(
      makeCheck(
        "i94",
        "I-94 record",
        "pass",
        usesAvr
          ? "Admitted until D/S (duration of status), so it is unexpired. Automatic revalidation needs it: carry a printout."
          : "Admitted until D/S (duration of status): no fixed end date while you keep F-1 status. You get a new I-94 record when you re-enter.",
        usesAvr ? "avr" : null,
        null,
        usesAvr ? null : DS_SOURCE,
      ),
    );
  } else if (isISO(admit) && admit >= ret) {
    checks.push(makeCheck("i94", "I-94 record", "pass", `Admitted until ${medDate(admit)}, after your return on ${medDate(ret)}.`, usesAvr ? "avr" : null, null, usesAvr ? null : DS_SOURCE));
  } else {
    checks.push(
      makeCheck(
        "i94",
        "I-94 record",
        "warn",
        isISO(admit)
          ? `Your I-94 shows ${medDate(admit)}, before your return. F-1 students are normally admitted for D/S: ask your DSO to review it.`
          : "No admit-until value on file. F-1 students are normally admitted for D/S: check your latest I-94 and add it in My Documents.",
        usesAvr ? "avr" : null,
        null,
        usesAvr ? null : DS_SOURCE,
      ),
    );
  }

  addPlan("pack", {
    title: "Pack your re-entry documents",
    date: due(addDays(depart, -1)),
    severity: "medium",
    ruleId: "visa-stamp",
    why: `You show these at the port of entry when you return on ${medDate(ret)}. Keep them in your carry-on.`,
    steps: [
      "Passport",
      usesAvr ? "Expired F-1 visa plus a printout of your I-94 record (automatic revalidation)" : "Valid F-1 visa",
      "I-20 with a valid DSO travel signature",
      "Proof of enrollment and funding (recommended)",
    ],
  });

  // Document dates the page can plot against the trip.
  const statusOf = (id) => checks.find((c) => c.id === id)?.status || "pass";
  const marks = [];
  if (isISO(visa.expires)) marks.push({ id: "visa", label: visa.expires < now ? "Visa expired" : "Visa expires", date: visa.expires, status: statusOf("visa") });
  if (sigExpires) marks.push({ id: "i20", label: sigExpires < now ? "I-20 signature expired" : "I-20 signature expires", date: sigExpires, status: statusOf("i20") });
  if (isISO(passport.expires)) marks.push({ id: "passport", label: "Passport expires", date: passport.expires, status: statusOf("passport") });
  if (isISO(end)) marks.push({ id: "program-end", label: "Program ends", date: end, status: statusOf("program-end") });

  const failed = checks.filter((c) => c.status === "fail").length;
  const warned = checks.filter((c) => c.status === "warn").length;
  const passed = checks.length - failed - warned;
  const verdict = failed ? "no-go" : warned ? "caution" : "go";
  const headline = failed
    ? `Fix ${plural(failed, "thing")} before you fly`
    : warned
      ? `Check ${plural(warned, "thing")} before you fly`
      : "Ready to travel";
  const RANK = { critical: 0, high: 1, medium: 2 };
  const fixPlan = plan.sort((a, b) => a.date.localeCompare(b.date) || RANK[a.severity] - RANK[b.severity]);

  return { verdict, headline, error: null, checks, fixPlan, summary: { passed, failed, warned, toFix: failed + warned }, tripDays, marks };
}

/** Draft (never send) an email asking the DSO for a travel signature and flagging anything else the check found. */
export function draftDsoEmail({ persona, documents, trip, checks, today } = {}) {
  const docs = documents || {};
  const t = trip || docs.trip || {};
  const list = checks || [];
  const byId = (id) => list.find((c) => c.id === id);
  const name = persona?.name || "[your name]";
  const school = persona?.school || docs.i20?.school || "";
  const rawSevis = String(docs.i20?.sevisId || "");
  const sevis = rawSevis && /^N\d{10}$/i.test(rawSevis.replace(/\s/g, "")) ? rawSevis : "[your SEVIS ID]";
  const dest = t.destination && norm(t.destination) !== "other" ? t.destination : "[destination]";
  const depart = isISO(t.depart) ? longDate(t.depart) : "[departure date]";
  const ret = isISO(t.return) ? longDate(t.return) : "[return date]";

  const signed = docs.i20?.travelSigned;
  const sigExpires = isISO(signed) ? addMonths(signed, docs.ead ? 6 : 12) : null;
  const i20 = byId("i20");
  const needsSignature = !i20 || i20.status !== "pass";

  const lines = [];
  lines.push("Dear International Student Advisor,", "");
  lines.push(
    `My name is ${name}, and I am an F-1 student${school ? ` at ${school}` : ""}${persona?.program ? ` (${persona.program})` : ""}. My SEVIS ID is ${sevis}.`,
    "",
  );
  lines.push(`I plan to travel to ${dest}, leaving on ${depart} and returning on ${ret}.`, "");
  if (needsSignature) {
    lines.push(
      (sigExpires
        ? `The travel signature on my I-20 is dated ${longDate(signed)}, so it will expire on ${longDate(sigExpires)}, before I return. Could you please sign my I-20 for travel before I leave on ${depart}?`
        : `My I-20 does not have a current travel signature. Could you please sign it for travel before I leave on ${depart}?`) +
        " Please let me know whether I should bring the form to your office or whether you will issue an updated copy electronically.",
      "",
    );
  } else {
    lines.push(
      `My I-20 travel signature is dated ${longDate(signed)}, so I understand it is valid through ${longDate(sigExpires)} and covers this trip. Could you please confirm that I do not need a new one?`,
      "",
    );
  }

  const notes = [];
  const visa = byId("visa");
  if (visa && isISO(docs.visa?.expires) && (visa.status === "fail" || visa.ruleId === "avr")) {
    const validUntil = docs.visa.expires < (today || "")
      ? `My F-1 visa expired on ${longDate(docs.visa.expires)}.`
      : `My F-1 visa is only valid until ${longDate(docs.visa.expires)}.`;
    if (visa.status === "pass") notes.push(`${validUntil} I plan to return under automatic visa revalidation and will carry my I-20 and I-94 record.`);
    else if (visa.ruleId === "avr") notes.push(`${validUntil} I understand I need a valid I-20 travel signature to return under automatic visa revalidation.`);
    else {
      const atHome = canon(t.destination) === canon(docs.passport?.country) && docs.visa.issuedAt;
      notes.push(
        `${validUntil} I plan to renew it at ${atHome ? docs.visa.issuedAt : "a U.S. embassy or consulate"} during this trip. Is there anything I should bring from your office for the interview?`,
      );
    }
  }
  if (byId("passport")?.status === "fail") notes.push(`My passport expires on ${longDate(docs.passport.expires)}, and I am renewing it before I travel.`);
  if (byId("absence")?.status === "fail") notes.push("I would be outside the U.S. for more than five months. Could you tell me what that means for my SEVIS record and I-20?");
  if (byId("program-end")?.status === "warn" && byId("program-end").fix)
    notes.push("I would return after my program end date. Could you advise me on travelling with OPT before I book?");
  if (notes.length) lines.push("I also wanted to mention:", ...notes.map((n) => `- ${n}`), "");

  lines.push("Thank you for your help.", "", "Best regards,", name);

  const range = isISO(t.depart) && isISO(t.return) ? `${medDate(t.depart)} to ${medDate(t.return)}` : "upcoming trip";
  const subject = needsSignature ? `I-20 travel signature request: travel ${range}` : `Travel plans ${range}: please confirm my documents`;
  return { subject, body: lines.join("\n") };
}
