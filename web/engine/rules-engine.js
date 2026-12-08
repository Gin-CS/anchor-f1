// Turns profile dates into concrete deadlines using the official rule library.
import { RULE_BY_ID } from "../data/rules.js";

const DAY = 86400000;

export function parseDate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fmt(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(s, n) {
  return fmt(new Date(parseDate(s).getTime() + n * DAY));
}

export function addMonths(s, n) {
  const d = parseDate(s);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fmt(d);
}

export function daysBetween(a, b) {
  return Math.round((parseDate(b) - parseDate(a)) / DAY);
}

export function todayISO() {
  const now = new Date();
  return fmt(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

function fromRule(ruleId, extra) {
  const r = RULE_BY_ID[ruleId];
  return {
    category: r.category,
    severity: r.severity,
    ruleId,
    source: r.source,
    origin: "rule",
    ...extra,
  };
}

// The next time a yearly "MM-DD" filing date comes around, today included.
function nextYearly(today, monthDay) {
  const y = parseDate(today).getUTCFullYear();
  const thisYear = `${y}-${monthDay}`;
  return today <= thisYear ? thisYear : `${y + 1}-${monthDay}`;
}

/**
 * Derive rule-based deadlines from a profile.
 * Profile fields (all ISO dates, optional unless noted): programEnd (required), moveDate, plannedTrip,
 * i20TravelSigned, internshipStart, cptAuthorized (bool), onOPT (bool), optStart, unemployedDays (number),
 * onCampusHours (number), hasUSWages (bool).
 */
export function deriveDeadlines(p, today = todayISO()) {
  const out = [];
  const end = p.programEnd;

  if (end) {
    const open = addDays(end, -90);
    const close = addDays(end, 60);
    out.push(
      fromRule("opt-window", {
        id: "rule-opt-open",
        title: "OPT filing window opens",
        date: open,
        why: `Earliest day USCIS accepts your I-765: 90 days before your ${end} program end date.`,
        steps: ["Ask your DSO for the OPT recommendation 2-3 weeks before", "Prepare photos, I-94 and EAD fee"],
      }),
      fromRule("opt-window", {
        id: "rule-opt-close",
        title: "Last day to file for OPT",
        date: close,
        why: "USCIS must receive your I-765 within 60 days after your program end date, or you lose OPT.",
        steps: ["File early: aim for the first 30 days of the window", "Keep the USCIS receipt notice"],
      }),
      fromRule("grace-60", {
        id: "rule-grace",
        title: "Grace period ends (if no OPT filed)",
        date: close,
        why: "Without OPT or a transfer, you must leave or change status by this day.",
        steps: ["Decide: OPT, grad school transfer, or departure", "Confirm the date with your DSO"],
      }),
    );
  }

  if (p.moveDate) {
    out.push(
      fromRule("sevis-address", {
        id: "rule-address",
        title: "Report your new address to your DSO",
        date: addDays(p.moveDate, 10),
        why: `You moved on ${p.moveDate}; SEVIS must be updated within 10 days.`,
        steps: ["Update your address in the international office portal", "Save the confirmation email"],
      }),
    );
  }

  if (p.i20TravelSigned) {
    const months = p.onOPT ? 6 : 12;
    const expires = addMonths(p.i20TravelSigned, months);
    const item = fromRule("i20-travel", {
      id: "rule-travel-sig",
      title: "I-20 travel signature expires",
      date: expires,
      why: `Your DSO signed your I-20 on ${p.i20TravelSigned}; it is valid ${months} months for re-entry.`,
      steps: ["Request a new signature at least 10 business days before any trip"],
    });
    if (p.plannedTrip && p.plannedTrip < expires) {
      const returnBy = p.plannedReturn || addDays(p.plannedTrip, 21);
      if (returnBy > expires) {
        item.severity = "critical";
        item.why += ` You return around ${returnBy}, after it expires, so get a new signature before your ${p.plannedTrip} flight.`;
        // Ask about two weeks before the flight (DSOs take 5-10 business days); if that has passed, today.
        const ask = addDays(p.plannedTrip, -14);
        item.date = ask > today ? ask : today;
        if (ask <= today) item.why += ` DSOs take 5-10 business days, and that lead time ended ${ask}, so ask your DSO today.`;
        item.title = "Get a new I-20 travel signature before your trip";
      }
    }
    out.push(item);
  }

  if (p.internshipStart && p.programEnd && p.internshipStart > p.programEnd) {
    // CPT only covers work while the student is still enrolled. A job that starts after the program end date needs
    // post-completion OPT, so the real deadline is filing for OPT early enough for the EAD card to arrive.
    const open = addDays(p.programEnd, -90);
    out.push(
      fromRule("cpt-timing", {
        id: "rule-internship-opt",
        title: "Your internship starts after graduation: file for OPT, not CPT",
        date: open > today ? open : today,
        severity: "high",
        why: `Your internship starts ${p.internshipStart}, after your program ends ${p.programEnd}. CPT only covers work while you're enrolled, so this job needs post-completion OPT. File when the window opens on ${open} so the EAD card can arrive before your start date.`,
        steps: ["Ask your DSO to recommend OPT in SEVIS", "File Form I-765 within 30 days of the recommendation", "Don't start work until the EAD card arrives and its start date has passed"],
      }),
    );
  } else if (p.internshipStart && !p.cptAuthorized) {
    out.push(
      fromRule("cpt-auth", {
        id: "rule-cpt",
        title: "Get CPT authorized before your internship",
        date: addDays(p.internshipStart, -30),
        why: `Your internship starts ${p.internshipStart}. Working even one day before CPT is in SEVIS is a status violation.`,
        steps: ["Send the offer letter to your DSO", "Enroll in the required internship course", "Do not start until the CPT I-20 is issued"],
      }),
    );
  }

  if (p.onOPT && p.optStart) {
    const used = p.unemployedDays || 0;
    const left = Math.max(0, 90 - used);
    out.push(
      fromRule("opt-unemployment", {
        id: "rule-unemployment",
        title: `OPT unemployment clock: ${left} days left`,
        date: addDays(today, left),
        why: `You have used ${used} of 90 unemployment days.`,
        steps: ["Report employment in the SEVP portal within 10 days of starting"],
      }),
    );
  }

  if (typeof p.onCampusHours === "number" && p.onCampusHours > 20) {
    out.push(
      fromRule("on-campus-20", {
        id: "rule-hours",
        title: `On-campus hours too high (${p.onCampusHours}/week)`,
        date: today,
        severity: "critical",
        why: "More than 20 hours a week while school is in session violates F-1 status.",
        steps: ["Ask your supervisor to cap shifts at 20 hours today"],
      }),
    );
  }

  // With U.S. wages, Form 8843 rides along with the 1040-NR due April 15. With none, it is filed alone by June 15.
  // Unknown wages keep the earlier April date.
  const noWages = p.hasUSWages === false;
  const due = nextYearly(today, noWages ? "06-15" : "04-15");
  const taxYear = Number(due.slice(0, 4)) - 1;
  out.push(
    fromRule("form-8843", {
      id: "rule-8843",
      title: noWages ? `Form 8843 (tax year ${taxYear})` : `Form 8843 + 1040-NR (tax year ${taxYear})`,
      date: due,
      why: p.hasUSWages
        ? "You had U.S. wages, so file 1040-NR with Form 8843 attached by April 15."
        : noWages
          ? "You had no U.S. wages, so you file Form 8843 by itself, due June 15."
          : "Every F-1 student files Form 8843, even with no income.",
      steps: noWages
        ? ["Fill in Form 8843 with your days in the U.S.", "Mail it to the IRS address in the form instructions by June 15"]
        : ["Wait for your W-2 / 1042-S (late January)", "Use the school's free nonresident tax software"],
    }),
  );

  return out;
}

/** Status Shield: 100 minus penalties for open critical/high items that are close or overdue. */
// Risks compound instead of simply adding up: each open risk removes its share of what is left,
// so four urgent items read as "at risk" (about 40), not as zero.
export function statusShield(items, today = todayISO()) {
  let score = 100;
  const reasons = [];
  for (const it of items) {
    if (it.done) continue;
    const d = daysBetween(today, it.date);
    const weight = it.severity === "critical" ? 1 : it.severity === "high" ? 0.5 : 0.2;
    let pen = 0;
    if (d < 0) pen = 30;
    else if (d <= 7) pen = 18;
    else if (d <= 21) pen = 8;
    else if (d <= 60) pen = 3;
    pen *= weight;
    const before = score;
    score *= 1 - pen / 100;
    if (pen >= 4) reasons.push({ id: it.id, title: it.title, penalty: Math.round(before - score) });
  }
  reasons.sort((a, b) => b.penalty - a.penalty);
  return { score: Math.max(0, Math.round(score)), reasons: reasons.slice(0, 4) };
}

export function riskOf(item, today = todayISO()) {
  const d = daysBetween(today, item.date);
  if (d < 0) return "overdue";
  if (item.severity === "critical" && d <= 14) return "critical";
  if (d <= 7) return "high";
  return item.severity;
}

/**
 * What-if warning: the trip comes back after the program end date. Leaving after the program ends usually ends
 * F-1 status unless the student re-enters on approved OPT, so the UI tells them to check with their DSO first.
 */
export function tripAfterProgramEnd({ programEnd, tripReturn } = {}) {
  const iso = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
  return iso(programEnd) && iso(tripReturn) && tripReturn > programEnd;
}
