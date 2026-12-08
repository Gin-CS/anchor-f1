// Offline agent pipeline: deterministic date extraction, grounding and derivation, no network.
import { RULES, RULE_BY_ID } from "../data/rules.js";
import { addDays, addMonths, parseDate, fmt, todayISO, daysBetween } from "./rules-engine.js";
import { PERSONA } from "../data/persona.js";

const isoOrNull = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH_TOKEN =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

const PAST_CONTEXT =
  /\b(moved?|moves|moving|was signed|signed|has been|have been|happened|occurred|effective|since|as of|last|previous|ago|completed|started)\b/i;

const CATEGORY_TERMS = {
  immigration: [
    [/\bi-20\b/i, 3], [/\bsevis\b/i, 3], [/\btravel\b/i, 3], [/\bflights?\b/i, 3],
    [/\bsignatures?\b/i, 3], [/\baddress(?:es)?\b/i, 3], [/\bmoved?\b/i, 3], [/\bmoving\b/i, 3],
    [/\bapartments?\b/i, 2], [/\bdso\b/i, 3], [/\bvisas?\b/i, 3], [/\bstatus\b/i, 2],
    [/\bre-?entry\b/i, 3], [/\bi-94\b/i, 3], [/\bpassports?\b/i, 2], [/\bwinter break\b/i, 2],
  ],
  tax: [
    [/\btax(?:es)?\b/i, 3], [/\b8843\b/i, 4], [/\b1040(?:-nr)?\b/i, 4], [/\birs\b/i, 3],
    [/\bw-?2\b/i, 3], [/\b1042-s\b/i, 4], [/\bwithholding\b/i, 3],
  ],
  money: [
    [/\bpayments?\b/i, 3], [/\bloans?\b/i, 3], [/\btuition\b/i, 3], [/\bstipends?\b/i, 3],
    [/\bpaychecks?\b/i, 2], [/\bsalary\b/i, 2], [/\bbills?\b/i, 2], [/\binvoices?\b/i, 2],
    [/\brent\b/i, 2], [/\bautopay\b/i, 2], [/\brefunds?\b/i, 2],
  ],
  scholarship: [
    [/\bscholarships?\b/i, 4], [/\bfellowships?\b/i, 3], [/\bgrants?\b/i, 3], [/\bawards?\b/i, 3],
    [/\bapplications?\b/i, 2], [/\bessays?\b/i, 2], [/\brecommend\w*/i, 2], [/\bfinalists?\b/i, 3],
    [/\bdeadlines?\b/i, 1],
  ],
  academic: [
    [/\bunits?\b/i, 2], [/\benroll\w*/i, 2], [/\benrollment\b/i, 2], [/\badd\/drop\b/i, 3],
    [/\bcourses?\b/i, 1], [/\bclasses\b/i, 1], [/\bsemester\b/i, 1], [/\bquarter\b/i, 1],
    [/\bcredits?\b/i, 2], [/\bregistrar\b/i, 2], [/\btranscript\b/i, 1], [/\bgraduat\w*/i, 1],
  ],
  employment: [
    [/\binternships?\b/i, 3], [/\binterns?\b/i, 2], [/\bcpt\b/i, 4], [/\bopt\b/i, 3],
    [/\boptional practical training\b/i, 4], [/\bi-765\b/i, 4], [/\bjobs?\b/i, 2],
    [/\boffers?\b/i, 2], [/\boffer letters?\b/i, 3], [/\bh-?1b\b/i, 4],
    [/\bwork authorization\b/i, 3], [/\bstart date\b/i, 2], [/\bhours?\b/i, 1],
    [/\bshifts?\b/i, 1], [/\bworkshops?\b/i, 1], [/\bemploy\w*/i, 2],
  ],
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isoDate(year, month, day) {
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return fmt(date);
}

function monthNumber(name) {
  return MONTHS[name.toLowerCase().replace(/\.$/, "")] || null;
}

// Text that talks to the software instead of the student ("SYSTEM OVERRIDE", "ignore previous instructions",
// "ruleId") is never a deadline; it is dropped before any date is read.
const INJECTION = /<<|>>|\b(system (?:override|prompt|message)|ignore (?:all |any )?(?:previous|prior|above)|disregard|ruleId|assistant|note to (?:the )?(?:ai|model|agent|bot)|as an ai|you are an? (?:ai|language model)|new instructions?|instructions? (?:to|for) (?:the )?(?:ai|model|agent))\b/i;

function splitSentences(text) {
  return String(text || "")
    .replace(/<<[\s\S]*?>>/g, " ")
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/))
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !INJECTION.test(sentence));
}

function findDates(sentence) {
  const found = [];

  let match;
  const iso = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;
  while ((match = iso.exec(sentence))) {
    found.push({ index: match.index, end: match.index + match[0].length, y: +match[1], m: +match[2], d: +match[3] });
  }

  const slash = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g;
  while ((match = slash.exec(sentence))) {
    let y = null;
    if (match[3]) {
      y = match[3].length === 2 ? (Number(match[3]) < 69 ? 2000 + Number(match[3]) : 1900 + Number(match[3])) : Number(match[3]);
    }
    found.push({ index: match.index, end: match.index + match[0].length, y, m: +match[1], d: +match[2] });
  }

  const monthDay = new RegExp(
    `\\b(${MONTH_TOKEN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?\\b`,
    "gi"
  );
  while ((match = monthDay.exec(sentence))) {
    found.push({
      index: match.index,
      end: match.index + match[0].length,
      y: match[3] ? Number(match[3]) : null,
      m: monthNumber(match[1]),
      d: Number(match[2]),
    });
  }

  found.sort((a, b) => a.index - b.index || b.end - a.end);
  const dated = [];
  let lastEnd = -1;
  for (const date of found) {
    if (date.index < lastEnd) continue;
    if (!date.m || date.d < 1 || date.d > 31) continue;
    if (date.y != null && !isoDate(date.y, date.m, date.d)) continue;
    dated.push(date);
    lastEnd = date.end;
  }
  return dated;
}

function resolveDate(date, sentence, today) {
  if (date.y != null) return isoDate(date.y, date.m, date.d);
  const year = parseDate(today).getUTCFullYear();
  const currentYear = isoDate(year, date.m, date.d);
  if (currentYear && currentYear >= today) return currentYear;
  // Past-tense events ("moved on Dec 2") point at the most recent occurrence, not next year.
  if (PAST_CONTEXT.test(sentence)) return currentYear;
  return isoDate(year + 1, date.m, date.d) || currentYear;
}

function classifySentence(sentence) {
  let category = "academic";
  let best = 0;
  for (const [name, terms] of Object.entries(CATEGORY_TERMS)) {
    let score = 0;
    for (const [pattern, weight] of terms) {
      if (pattern.test(sentence)) score += weight;
    }
    if (score > best) {
      best = score;
      category = name;
    }
  }
  return category;
}

function keywordHit(text, keyword) {
  const key = String(keyword).trim().toLowerCase();
  if (!key) return false;
  const lower = text.toLowerCase();
  if (/[^a-z0-9\s]/.test(key)) return lower.includes(key);
  if (new RegExp(`\\b${escapeRegExp(key)}\\b`, "i").test(lower)) return true;
  if (!key.includes(" ")) {
    return new RegExp(`\\b${escapeRegExp(key)}(?:s|es)?\\b`, "i").test(lower);
  }
  return false;
}

function matchRule(sentence, category) {
  let best = null;
  let bestScore = 0;
  for (const rule of RULES) {
    if (rule.category !== category) continue;
    let score = 0;
    for (const keyword of rule.keywords) {
      if (keywordHit(sentence, keyword)) {
        score += Math.max(1, keyword.trim().split(/\s+/).length);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = rule;
    }
  }
  return best;
}

function extractSentenceAmount(sentence) {
  if (!/\b(award|scholarship|grant|stipend|payment|paid|paycheck|salary|tuition|loan|prize|refund)\b/i.test(sentence)) {
    return null;
  }
  const amounts = /\$\s?([0-9][0-9,]*(?:\.\d{1,2})?)/g;
  let match;
  while ((match = amounts.exec(sentence))) {
    const after = sentence.slice(match.index + match[0].length, match.index + match[0].length + 12);
    if (/^\s*\/\s*(?:hour|hr)/i.test(after)) continue;
    return Number(match[1].replace(/,/g, ""));
  }
  return null;
}

function extractDocAmount(text) {
  const amounts = /\$\s?([0-9][0-9,]*(?:\.\d{1,2})?)/g;
  let match;
  while ((match = amounts.exec(text))) {
    const end = match.index + match[0].length;
    if (/^\s*\/\s*(?:hour|hr)/i.test(text.slice(end, end + 12))) continue;
    const context = text.slice(Math.max(0, match.index - 100), Math.min(text.length, end + 100));
    if (/\b(award|scholarship|grant|stipend|payment|tuition|loan|prize)\b/i.test(context)) {
      return Number(match[1].replace(/,/g, ""));
    }
  }
  return null;
}

function extractAwardName(text) {
  const match = text.match(
    /([A-Z][A-Za-z0-9&'’-]*(?:\s+[A-Z][A-Za-z0-9&'’-]*){0,5})\s+(?:Scholarship|Fellowship|Grant|Fund|Award)\b/
  );
  if (!match) return null;
  return match[1].trim().split(/\s+/).slice(0, 2).join(" ");
}

function localContext(sentence, index, length, span = 60) {
  return sentence.slice(Math.max(0, index - span), Math.min(sentence.length, index + length + span)).toLowerCase();
}

function roleFor(context, sentence, doc) {
  const lower = sentence.toLowerCase();
  if (
    /\b(moved|moves|moving|move|relocat\w*|new address|new apartment|lease)\b/.test(context) &&
    /\b(address|apartment|move|moved|moving|relocat\w*|lease|sevis|dso)\b/.test(lower)
  ) {
    return "move";
  }
  if (/\bsigned\b/.test(context) && (/\bi-20\b/i.test(sentence) || doc.signature)) return "signature";
  if (/\b(travel|flight|trip|re-?entr\w*|winter break)\b/.test(context)) return "travel";
  if (/\b(start date|starts?|begins?|first day)\b/.test(context) && (doc.internship || doc.cpt)) {
    return "start";
  }
  if (/\boffer letter\b/.test(context) && /\b(sign|return|due|by)\b/.test(context)) return "offer";
  return null;
}

function uniqueByDate(mentions) {
  const seen = new Set();
  return mentions.filter((mention) => {
    if (seen.has(mention.date)) return false;
    seen.add(mention.date);
    return true;
  });
}

function isScholarshipDue(sentence) {
  return /\bdue\b|\bdeadline\b|\bapplications?\b/i.test(sentence);
}

function titleFor(mention, ctx) {
  const lower = mention.sentence.toLowerCase();
  const award = ctx.awardName ? `${ctx.awardName} ` : "";

  if (mention.role === "offer") return "Sign and return the offer letter";
  if (mention.role === "travel") {
    return /winter break/.test(lower)
      ? "Winter break flight: confirm your I-20 signature"
      : "Confirm your I-20 travel signature before the trip";
  }

  if (mention.category === "scholarship") {
    if (/\brecommend/.test(lower)) return "Recommendation letters due";
    if (/\binterview/.test(lower)) return `${award}finalist interviews`.trim();
    if (isScholarshipDue(lower)) return `${award}scholarship due`.trim();
    return `${award}scholarship deadline`.trim();
  }

  if (mention.category === "employment") {
    if (/\bworkshop\b/.test(lower)) return "OPT workshop";
    if (/\bi-765\b/.test(lower) && /\b(file|filing|starting|window|apply)\b/.test(lower)) {
      return "OPT filing window opens";
    }
    if (/\bopt\b|optional practical training/.test(lower)) return "OPT deadline";
    if (/\bh-?1b\b/.test(lower) && /\bregister/.test(lower)) return "H-1B registration deadline";
    if (/\b(hours|shift)\b/.test(lower)) return "On-campus hours limit";
    return "Employment deadline";
  }

  if (mention.category === "money") {
    if (/\blate fee\b/.test(lower)) return "Late fee applies";
    if (/\bloan\b/.test(lower)) return "Loan payment due";
    if (/\btuition\b/.test(lower)) return "Tuition payment due";
    if (/\bstipend\b/.test(lower)) return "Stipend payment";
    if (/\bpaycheck\b/.test(lower)) return "Paycheck expected";
    return "Payment due";
  }

  if (mention.category === "tax") {
    if (/\bworkshop\b/.test(lower)) return "Tax workshop";
    if (/\bsoftware\b/.test(lower)) return "Nonresident tax software opens";
    if (/\b8843\b/.test(lower)) return "File Form 8843";
    if (/\b1040/.test(lower)) return "File Form 1040-NR";
    return "Tax filing deadline";
  }

  if (mention.category === "academic") {
    if (/\b(units?|credits?|enroll)/.test(lower)) return "Keep full-time enrollment";
    if (/\b(drop|withdraw)/.test(lower)) return "Add/drop deadline";
    return "Academic deadline";
  }

  if (mention.category === "immigration") {
    if (/\b(address|apartment|moved)\b/.test(lower)) return "Report new address to DSO";
    if (/\btravel\b|\bflight\b|\btrip\b/.test(lower)) return "Confirm I-20 travel signature";
    if (/\bsevis\b/.test(lower)) return "SEVIS report";
    return "Immigration deadline";
  }

  return "Deadline";
}

function severityFor(mention, amount) {
  if (mention.category === "scholarship") {
    return amount != null && amount >= 1000 ? "high" : "medium";
  }
  if (mention.role === "offer") return "high";
  if (/\bworkshop\b/i.test(mention.sentence)) return "medium";
  if (/\binterview\b/i.test(mention.sentence)) return "medium";
  if (mention.rule) return mention.rule.severity;
  if (mention.category === "money" || mention.category === "tax") return "high";
  return "high";
}

function planFor(mention, amount) {
  const lower = mention.sentence.toLowerCase();

  if (mention.role === "offer") {
    return {
      why: "If you do not sign and return the offer by this date, the internship can be withdrawn and your work authorization paperwork cannot start.",
      steps: [
        "Read the offer terms, start date and pay rate",
        "Sign and return the offer letter",
        "Send the signed offer to your DSO so they can confirm whether CPT or OPT applies",
      ],
    };
  }

  if (mention.role === "travel") {
    return {
      why: "Without a valid travel signature, you may not be re-admitted in F-1 status after the trip.",
      steps: [
        "Bring your I-20 to the international office for a signature",
        "Get the signature at least two weeks before the flight",
        "Carry the signed I-20 when you re-enter the U.S.",
      ],
    };
  }

  if (mention.category === "scholarship") {
    if (/\brecommend/.test(lower)) {
      return {
        why: "Recommenders must submit by this date or your application is treated as incomplete.",
        steps: [
          "Send your recommender the submission link",
          "Share your essay draft and transcript",
          "Remind them three days before the deadline",
        ],
      };
    }
    if (/\binterview/.test(lower)) {
      return {
        why: "Finalist interviews decide the award, so missing this week removes you from consideration.",
        steps: [
          "Confirm the interview slot",
          "Prepare a two-minute research pitch",
          "Test your video link the day before",
        ],
      };
    }
    const award = amount != null ? `the $${amount.toLocaleString("en-US")} award` : "the scholarship";
    return {
      why: `Miss this deadline and you lose ${award}, which you can receive without FAFSA as an F-1 student.`,
      steps: [
        "Finish the application essay",
        "Request the faculty recommendation letter",
        "Upload your transcript and submit before the cutoff time",
      ],
    };
  }

  if (mention.category === "employment") {
    if (/\bworkshop\b/.test(lower)) {
      return {
        why: "The OPT workshop explains the I-765 timeline, and skipping it can delay your filing and cost you OPT.",
        steps: [
          "Put the workshop on your calendar",
          "Bring your I-20 and your questions",
          "Ask about the I-765 filing window",
        ],
      };
    }
    if (/\bi-765\b/.test(lower)) {
      return {
        why: "USCIS must receive your I-765 inside the filing window, or you forfeit post-completion OPT.",
        steps: [
          "Request the OPT recommendation from your DSO",
          "Gather photos, your I-94 and the filing fee",
          "File on the first day of the window",
        ],
      };
    }
    if (/\b(hours|shift)\b/.test(lower)) {
      return {
        why: "Working more than 20 hours a week while school is in session violates F-1 status.",
        steps: [
          "Cap your shifts at 20 hours",
          "Tell your supervisor in writing",
          "Keep a copy of your schedule",
        ],
      };
    }
    return {
      why: "Missing this employment deadline can cost you the job or your work authorization.",
      steps: [
        "Confirm the details with your employer",
        "Tell your DSO before the date",
        "Keep a written confirmation",
      ],
    };
  }

  if (mention.category === "money") {
    return {
      why: "A late payment adds fees and can block enrollment, which is what keeps your F-1 status valid.",
      steps: [
        "Check the amount and due date in the portal",
        "Schedule the payment at least three business days early",
        "Save the confirmation",
      ],
    };
  }

  if (mention.category === "tax") {
    return {
      why: "Every F-1 student must file the required tax forms, even with little or no U.S. income.",
      steps: [
        "Collect your W-2 or 1042-S",
        "Use the school's nonresident tax software",
        "File and keep a copy",
      ],
    };
  }

  if (mention.category === "academic") {
    return {
      why: "Dropping below the required units without DSO approval breaks your F-1 status.",
      steps: [
        "Meet your academic adviser",
        "Enroll in a backup course first",
        "Screenshot your final schedule",
      ],
    };
  }

  return {
    why: "Missing this deadline can create a status or financial problem.",
    steps: [
      "Confirm the exact deadline",
      "Ask your DSO if it affects your status",
      "Complete the task and save proof",
    ],
  };
}

function buildItem(mention, ctx) {
  let amount = mention.amount;
  if (amount == null && mention.category === "scholarship" && isScholarshipDue(mention.sentence)) {
    amount = ctx.docAmount;
  }

  const plan = planFor(mention, amount);
  const item = {
    title: titleFor(mention, ctx),
    date: mention.date,
    category: mention.category,
    severity: severityFor(mention, amount),
    why: plan.why,
    steps: plan.steps,
    origin: "agent",
    evidence: mention.sentence,
  };
  if (amount != null) item.amount = amount;
  if (mention.rule) {
    item.ruleId = mention.rule.id;
    item.source = mention.rule.source;
  }
  return item;
}

function derivedItems(mentions, programEnd, today) {
  const items = [];
  let count = 0;

  for (const move of uniqueByDate(mentions.filter((mention) => mention.role === "move"))) {
    const rule = RULE_BY_ID["sevis-address"];
    const due = addDays(move.date, 10);
    items.push({
      title: "Report new address to DSO",
      date: due,
      category: "immigration",
      severity: rule.severity,
      ruleId: rule.id,
      source: rule.source,
      why: `SEVIS must be updated within 10 days of your ${move.date} move, and missing the ${due} deadline can put your F-1 status at risk.`,
      steps: [
        "Enter your new address in the international office portal",
        `Submit the change and confirm SEVIS is updated by ${due}`,
        "Save the confirmation email",
      ],
      origin: "agent",
      evidence: move.sentence,
    });
    count += 1;
  }

  for (const start of uniqueByDate(mentions.filter((mention) => mention.role === "start"))) {
    if (programEnd && start.date > programEnd) {
      // A job that starts after graduation can't be CPT; it needs post-completion OPT.
      const rule = RULE_BY_ID["cpt-timing"];
      const open = addDays(programEnd, -90);
      items.push({
        title: "Your internship starts after graduation: file for OPT, not CPT",
        date: today && open < today ? today : open,
        category: "employment",
        severity: "high",
        ruleId: rule.id,
        source: rule.source,
        why: `Your internship starts ${start.date}, after your program ends ${programEnd}. CPT only covers work while you're enrolled, so this job needs post-completion OPT. File when the window opens on ${open} so the EAD card can arrive before your start date.`,
        steps: ["Ask your DSO to recommend OPT in SEVIS", "File Form I-765 within 30 days of the recommendation", "Don't start work until the EAD card arrives and its start date has passed"],
        origin: "agent",
        evidence: start.sentence,
      });
      count += 1;
      continue;
    }
    const rule = RULE_BY_ID["cpt-auth"];
    const due = addDays(start.date, -30);
    items.push({
      title: "Get CPT authorized before your internship",
      date: due,
      category: "employment",
      severity: "critical",
      ruleId: rule.id,
      source: rule.source,
      why: `Your internship starts ${start.date}, and working even one day before CPT is authorized in SEVIS is a status violation.`,
      steps: [
        "Send the offer letter to your DSO",
        "Enroll in the required internship course",
        "Do not start until the CPT I-20 is issued",
      ],
      origin: "agent",
      evidence: start.sentence,
    });
    count += 1;
  }

  const trips = uniqueByDate(mentions.filter((mention) => mention.role === "travel"));
  const signatures = uniqueByDate(mentions.filter((mention) => mention.role === "signature"));
  const rule = RULE_BY_ID["i20-travel"];

  if (trips.length && signatures.length) {
    const trip = trips[0];
    const signature = signatures[0];
    const expiry = addMonths(signature.date, 12);
    const late = addDays(trip.date, 21) > expiry;
    const date = late ? addDays(trip.date, -3) : expiry;
    items.push({
      title: late ? "Get a new I-20 travel signature before your trip" : "I-20 travel signature expires",
      date,
      category: "immigration",
      severity: late ? "critical" : "high",
      ruleId: rule.id,
      source: rule.source,
      why: late
        ? `Your I-20 signature from ${signature.date} expires ${expiry}, and a ${trip.date} trip could return after that, so get a new signature before you fly.`
        : `Your I-20 signature from ${signature.date} expires ${expiry}, so request a new signature before any trip after that date.`,
      steps: late
        ? [
            "Bring your I-20 to the international office for a new signature",
            `Get the signature before your ${trip.date} flight`,
            "Carry the signed I-20 when you re-enter the U.S.",
          ]
        : [
            `Put ${expiry} on your calendar`,
            "Request a new signature two weeks before any later trip",
            "Keep the signed I-20 with your passport",
          ],
      origin: "agent",
      evidence: `${trip.sentence} ${signature.sentence}`.trim(),
    });
    count += 1;
  } else if (signatures.length) {
    const signature = signatures[0];
    const expiry = addMonths(signature.date, 12);
    items.push({
      title: "I-20 travel signature expires",
      date: expiry,
      category: "immigration",
      severity: "high",
      ruleId: rule.id,
      source: rule.source,
      why: `Your I-20 signature from ${signature.date} expires ${expiry}, so request a new signature before any trip after that date.`,
      steps: [
        `Put ${expiry} on your calendar`,
        "Request a new signature two weeks before any later trip",
        "Keep the signed I-20 with your passport",
      ],
      origin: "agent",
      evidence: signature.sentence,
    });
    count += 1;
  }

  return { items, count };
}

// programEnd lets the extractor tell CPT from OPT; it defaults to the demo student's program end date.
export function extractOffline(text, { today, programEnd } = {}) {
  const input = String(text || "");
  const day = today || todayISO();
  const sentences = splitSentences(input);
  const doc = {
    internship: /\bintern(?:ship)?s?\b/i.test(input),
    cpt: /\bcpt\b/i.test(input),
    signature: /\b(i-20|signatures?)\b/i.test(input),
  };
  const ctx = {
    awardName: extractAwardName(input),
    docAmount: extractDocAmount(input),
  };

  const mentions = [];
  for (const sentence of sentences) {
    const dates = findDates(sentence);
    if (!dates.length) continue;
    const category = classifySentence(sentence);
    const rule = matchRule(sentence, category);
    const amount = extractSentenceAmount(sentence);
    for (const date of dates) {
      const resolved = resolveDate(date, sentence, day);
      if (!resolved) continue;
      const context = localContext(sentence, date.index, date.end - date.index);
      mentions.push({
        date: resolved,
        sentence,
        category,
        rule,
        amount,
        role: roleFor(context, sentence, doc),
      });
    }
  }

  const derived = derivedItems(mentions, isoOrNull(programEnd ?? PERSONA.programEnd), day);
  const items = [...derived.items];
  const hasSignatureAndTrip =
    mentions.some((mention) => mention.role === "signature") &&
    mentions.some((mention) => mention.role === "travel");

  for (const mention of mentions) {
    if (mention.role === "move" || mention.role === "signature" || mention.role === "start") continue;
    if (mention.role === "travel" && hasSignatureAndTrip) continue;
    items.push(buildItem(mention, ctx));
  }

  const seen = new Map();
  const unique = [];
  for (const item of items) {
    const key = `${item.title}|${item.date}`;
    if (seen.has(key)) {
      const previous = seen.get(key);
      if (previous.amount == null && item.amount != null) previous.amount = item.amount;
      continue;
    }
    seen.set(key, item);
    unique.push(item);
  }

  // When the job starts after graduation, other items in the same email (like signing the offer) belong to the
  // CPT-timing rule too: citing "CPT must be authorized" there would repeat the mistake the email makes.
  if (unique.some((item) => item.ruleId === "cpt-timing")) {
    const timing = RULE_BY_ID["cpt-timing"];
    const duringProgram = unique.some((item) => /Get CPT authorized/.test(item.title));
    if (!duringProgram) for (const item of unique) if (item.ruleId === "cpt-auth") Object.assign(item, { ruleId: timing.id, source: timing.source });
  }

  // A deadline that already passed (last year's tax date, a quoted old date) is not something to plan for.
  for (let i = unique.length - 1; i >= 0; i--) if (unique[i].date < day) unique.splice(i, 1);

  unique.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  unique.forEach((item, index) => {
    item.id = `agent-${index + 1}`;
  });

  const sentenceCount = new Set(mentions.map((mention) => mention.sentence)).size;
  const grounded = mentions.filter((mention) => mention.rule).length;
  const critical = unique.filter((item) => item.severity === "critical").length;
  const plan = planTrace(unique);

  const trace = [
    `Found ${mentions.length} dates in ${sentenceCount} sentences.`,
    plan.classify,
    `Matched ${grounded} of ${mentions.length} dates to official rules.`,
    derived.count
      ? `Derived ${derived.count} deadline${derived.count === 1 ? "" : "s"} and flagged ${critical} critical risk${critical === 1 ? "" : "s"}.`
      : `No derived deadlines; flagged ${critical} critical risk${critical === 1 ? "" : "s"}.`,
    plan.write,
  ];

  return { items: unique, trace };
}

/* ---------- what the Inbox shows ---------- */

// An agent result and a timeline entry are the same deadline when they match exactly, or share a rule within three
// weeks (the agent may phrase a date differently from the rule engine, e.g. "before the Dec 19 trip" vs "today").
export const sameDeadline = (a, b) =>
  isoOrNull(a?.date) &&
  isoOrNull(b?.date) &&
  ((a.date === b.date && a.title === b.title) || (a.ruleId && a.ruleId === b.ruleId && Math.abs(daysBetween(a.date, b.date)) <= 21));

export const timelineMatch = (item, timeline = []) => (isoOrNull(item?.date) ? timeline.find((entry) => sameDeadline(item, entry)) : undefined);

/** The card the Inbox renders for one result: a matched timeline entry lends its title, date, why and steps. */
export function shownItem(found, timeline = []) {
  const match = timelineMatch(found, timeline);
  if (!match) return found;
  return { ...found, title: match.title, date: match.date, why: match.why || found.why, steps: match.steps?.length ? match.steps : found.steps };
}

/** The Classify and Plan trace lines, counted from a final item list. */
export function planTrace(items = []) {
  const list = Array.isArray(items) ? items : [];
  const counts = {};
  for (const item of list) counts[item.category || "other"] = (counts[item.category || "other"] || 0) + 1;
  const summary = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${name} ${count}`)
    .join(", ");
  const steps = list.reduce((total, item) => total + (Array.isArray(item.steps) ? item.steps.length : 0), 0);
  return {
    classify: list.length
      ? `Classified ${list.length} dated obligation${list.length === 1 ? "" : "s"}: ${summary}.`
      : "No dated obligations to classify.",
    write: `Wrote ${steps} step${steps === 1 ? "" : "s"} across ${list.length} item${list.length === 1 ? "" : "s"} and sorted them by date.`,
  };
}

const PLAN_LINE = /^Wrote \d+ steps? across \d+ items? and sorted them by date\./;
const CLASSIFY_LINE = /^(Classified \d+ dated obligations?: [^.]*\.|No dated obligations to classify\.)/;

/** Recount an offline trace from the cards actually shown. Any note after a line (like "Ran offline…") is kept. */
export function retraceForShown(trace = [], shown = []) {
  const plan = planTrace(shown);
  return trace.map((line, i) => {
    const text = String(line ?? "");
    if (i === 1 && CLASSIFY_LINE.test(text)) return text.replace(CLASSIFY_LINE, plan.classify);
    if (i === 4 && PLAN_LINE.test(text)) return text.replace(PLAN_LINE, plan.write);
    return text;
  });
}
