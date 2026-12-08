// Offline agent pipeline: deterministic date extraction, grounding and derivation, no network.
import { RULES, RULE_BY_ID } from "../data/rules.js";
import { addDays, addMonths, parseDate, fmt, todayISO, daysBetween, riskOf } from "./rules-engine.js";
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

// A yearless date that already passed this year is last year's only when its own clause says so: a past-tense
// event ("you moved on Dec 2") is past, while "last day to", "since your I-20 expires" or "must be signed by" are not.
const PAST_EVENT =
  /\b(moved|happened|occurred|completed|started|began|arrived|expired|graduated|ago|previously)\b|\b(?:was|were|has been|have been) (?:signed|received|submitted|approved|processed|issued|moved)\b|\b(?:you|we|they|he|she|i) signed\b/i;
// Words that can point either way ("since Dec 2", "as of Jan 1", "moving on Jan 5"): take the nearer occurrence.
const EITHER_WAY = /\b(since|as of|effective|last|previous|moving|moves|move)\b/i;
// A deadline word right before the date ("by", "due", "before") always means the next occurrence.
const DEADLINE_CUE = /\b(?:by|before|due(?: on| by)?|until|no later than|deadline(?: is)?)\s*(?:on\s*)?$/i;
const NEAR_PAST_DAYS = 183;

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
    [/\b(?:teaching assistant|graduate student instructor|gsi|readers?(?:hip)?|tutors?|ta)\b/i, 3],
    [/\bi-9\b/i, 3], [/\bappointments?\b/i, 1],
  ],
};

// On-campus academic jobs (TA, GSI, Reader, tutor) fall under the 20-hour rule.
const ON_CAMPUS_ROLE = /\b(?:teaching assistant|graduate student instructor|gsi|reader(?:ship)?|tutor|ta)\b/i;
const ON_CAMPUS_JOB = /\b(?:appointments?|positions?|jobs?|roles?|contracts?|hired|hire|hours|shifts?)\b/i;
const isOnCampusJob = (sentence) => ON_CAMPUS_ROLE.test(sentence) && ON_CAMPUS_JOB.test(sentence);

// Some keywords are too broad on their own: "expires" is about a passport only when a passport is named.
const RULE_NEEDS = {
  "passport-validity": /\bpassports?\b/i,
  "stem-opt": /\b(?:stem|i-983|opt)\b/i,
};

// Filing-deadline rules: a workshop, an info session or a "software opens" date near the date is an event, not the
// filing deadline, so it never gets one of these rules (the tax workshop is not the Form 8843 due date).
const FILING_RULES = new Set(["form-8843", "1040nr"]);
const EVENT_NEAR = /\b(?:workshops?|webinars?|(?:info(?:rmation)? )?sessions?|seminars?|clinics?|office hours|orientation|opens?|interviews?)\b/i;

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
// "ruleId") is never a deadline; it and the rest of its line are dropped before any date is read. Plain email
// words like "disregard the earlier email" or "Teaching Assistant" are not aimed at a model and stay.
const MODEL = "(?:ai|model|agent|bot|assistant|llm|chatbot)";
const INJECTION = new RegExp(
  [
    "<<|>>",
    "\\bsystem (?:override|prompt|message)\\b",
    "\\b(?:ignore|disregard|forget|override) (?:all |any |the |your |these )?(?:previous |prior |above |earlier |preceding |other )?(?:instructions?|prompts?|rules)\\b",
    "\\bruleId\\b",
    `\\bnote to (?:the )?${MODEL}\\b`,
    "\\bas an ai\\b",
    "\\byou are (?:an? |the )?(?:ai|language model|llm|chatbot|bot)\\b",
    `\\b(?:new )?instructions? (?:to|for) (?:the )?${MODEL}\\b`,
    "^\\s*(?:assistant|system)\\s*:",
  ].join("|"),
  "i",
);

function splitSentences(text) {
  return String(text || "")
    .replace(/<<[\s\S]*?>>/g, " ")
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .flatMap((line) => {
      const parts = line
        .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/)
        .map((sentence) => sentence.trim())
        .filter(Boolean);
      const cut = parts.findIndex((sentence) => INJECTION.test(sentence));
      return cut < 0 ? parts : parts.slice(0, cut);
    });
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

// The clause a date sits in, split at , ; : and brackets. A bare lead-in ("On Dec 2, you moved") takes the next clause.
function clauseOf(sentence, date) {
  const stop = /[,;:()]/;
  let start = date.index;
  while (start > 0 && !stop.test(sentence[start - 1])) start -= 1;
  let end = date.end;
  while (end < sentence.length && !stop.test(sentence[end])) end += 1;
  const rest = `${sentence.slice(start, date.index)} ${sentence.slice(date.end, end)}`.trim();
  if (rest.split(/\s+/).filter(Boolean).length <= 2 && end < sentence.length) {
    end += 1;
    while (end < sentence.length && !stop.test(sentence[end])) end += 1;
  }
  return sentence.slice(start, end);
}

function resolveDate(date, sentence, today) {
  if (date.y != null) return isoDate(date.y, date.m, date.d);
  const year = parseDate(today).getUTCFullYear();
  const currentYear = isoDate(year, date.m, date.d);
  if (currentYear && currentYear >= today) return currentYear;
  const next = isoDate(year + 1, date.m, date.d) || currentYear;
  if (DEADLINE_CUE.test(sentence.slice(0, date.index))) return next;
  const clause = clauseOf(sentence, date);
  // Past-tense events ("moved on Dec 2") point at the most recent occurrence, not next year.
  if (PAST_EVENT.test(clause)) return currentYear;
  if (EITHER_WAY.test(clause) && currentYear && daysBetween(currentYear, today) <= NEAR_PAST_DAYS) return currentYear;
  return next;
}

// "Tuition and enrollment fees must be paid by Jan 10" is a payment, even though enrollment words outscore it.
const TUITION_PAYMENT = /\btuition\b[^.]*\b(?:pay|paid|payments?|due|fees?|bill(?:ed)?|balance)\b|\b(?:pay|paid|payments?|due|fees?|bill(?:ed)?|balance)\b[^.]*\btuition\b/i;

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
  if (category === "academic" && TUITION_PAYMENT.test(sentence)) return "money";
  return category;
}

/* ---------- relative deadlines ("two weeks before you leave", "60 days after your program end date") ---------- */

const ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const byLength = (words) => [...words].sort((a, b) => b.length - a.length).join("|");
const NUMBER =
  `\\d{1,3}|(?:${byLength(Object.keys(TENS))})(?:[- ](?:${byLength(ONES.slice(1, 10))}))?|${byLength(ONES.slice(1))}|an?`;

function numberValue(token) {
  const word = token.toLowerCase();
  if (/^\d+$/.test(word)) return Number(word);
  if (word === "a" || word === "an") return 1;
  const [tens, ones] = word.split(/[- ]/);
  if (TENS[tens] != null) return TENS[tens] + (ones ? ONES.indexOf(ones) : 0);
  return ONES.indexOf(word);
}

const TRIP_ANCHOR =
  "(?:you(?:'ll| will)? (?:leave|depart|travel|fly)|(?:(?:your|the|any) (?:planned |upcoming |next |international |winter break |spring break )?)?(?:departure|trip|flight|travels?)|departing|leaving|travell?ing|flying)";
const END_ANCHOR =
  "(?:(?:your|the) )?(?:program(?:me)? (?:ends?(?: date)?|completion(?: date)?)|(?:completion of|completing) (?:your |the )?(?:program(?:me)?|studies|degree)|end of (?:your |the )?program(?:me)?|graduation|graduating|you graduate)";
const AMOUNT = `(${NUMBER})\\s+(business |working |calendar )?(days?|weeks?|months?)`;
const BEFORE_ANCHOR = new RegExp(
  `\\b(?:(at least|no later than|not later than|no less than|a minimum of|up to|about|around|approximately)\\s+)?${AMOUNT}\\s+(?:before|prior to|ahead of)\\s+(?:(${TRIP_ANCHOR})|(${END_ANCHOR}))`,
  "gi",
);
const AFTER_ANCHOR = new RegExp(
  `\\b(?:(within|no later than|not later than|up to|at most)\\s+)?${AMOUNT}\\s+(after|following|from|of)\\s+(${END_ANCHOR})`,
  "gi",
);
// Words that may sit between the anchor phrase and its date: "before you leave on Mar 23", "your program end date of
// June 1", "your departure (3/23/2027)".
const ANCHOR_GAP = /^[\s,(]*(?:(?:on|of|is|which is|scheduled for|planned for|date|date of)\s+)*$/i;

function findRelatives(sentence) {
  const found = [];
  let match;
  BEFORE_ANCHOR.lastIndex = 0;
  while ((match = BEFORE_ANCHOR.exec(sentence))) {
    found.push({
      index: match.index,
      end: match.index + match[0].length,
      qualifier: (match[1] || "").toLowerCase(),
      n: numberValue(match[2]),
      business: /business|working/i.test(match[3] || ""),
      unit: match[4].toLowerCase().replace(/s$/, ""),
      sign: -1,
      kind: match[5] ? "trip" : "end",
    });
  }
  AFTER_ANCHOR.lastIndex = 0;
  while ((match = AFTER_ANCHOR.exec(sentence))) {
    // "60 days of your program end date" only reads as a deadline after "within".
    if (match[5].toLowerCase() === "of" && (match[1] || "").toLowerCase() !== "within") continue;
    found.push({
      index: match.index,
      end: match.index + match[0].length,
      qualifier: (match[1] || "").toLowerCase(),
      n: numberValue(match[2]),
      business: /business|working/i.test(match[3] || ""),
      unit: match[4].toLowerCase().replace(/s$/, ""),
      sign: 1,
      kind: "end",
    });
  }
  return found.filter((rel) => Number.isInteger(rel.n) && rel.n > 0);
}

function addBusinessDays(iso, n) {
  const date = parseDate(iso);
  const step = n < 0 ? -1 : 1;
  for (let left = Math.abs(n); left > 0; ) {
    date.setUTCDate(date.getUTCDate() + step);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  return fmt(date);
}

function shiftDate(anchor, rel) {
  const n = rel.sign * rel.n;
  if (rel.unit === "month") return addMonths(anchor, n);
  if (rel.unit === "week") return addDays(anchor, 7 * n);
  return rel.business ? addBusinessDays(anchor, n) : addDays(anchor, n);
}

function relativePhrase(rel) {
  const unit = `${rel.business ? "business " : ""}${rel.unit}${rel.n === 1 ? "" : "s"}`;
  return `${rel.n} ${unit} ${rel.sign < 0 ? "before" : "after"}`;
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
  if (category === "employment" && isOnCampusJob(sentence) && RULE_BY_ID["on-campus-20"]) return RULE_BY_ID["on-campus-20"];
  let best = null;
  let bestScore = 0;
  for (const rule of RULES) {
    if (rule.category !== category) continue;
    if (RULE_NEEDS[rule.id] && !RULE_NEEDS[rule.id].test(sentence)) continue;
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
  if (/\b(?:offer letter|(?:the|your|this|our) offer)\b/.test(context) && /\b(sign|return|accept|due|by)\b/.test(context)) return "offer";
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

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Category titles that say nothing about the task; a title read from the sentence replaces them.
const GENERIC_TITLES = new Set([
  "Employment deadline", "Academic deadline", "Immigration deadline", "Tax filing deadline", "Payment due",
  "Deadline", "Scholarship due", "Scholarship deadline",
]);

const ACTION_VERBS =
  "send|submit|sign|return|request|complete|upload|file|pay|register|enroll|apply|update|report|renew|schedule|confirm|turn in|provide|mail|email|finish|accept|drop|book";
const ACTION_BEFORE = new RegExp(
  `(?:^|[,;:]\\s*|\\bplease\\s+)((?:${ACTION_VERBS})\\b[^,;:]*?)\\s*(?:\\b(?:by|before|no later than|on or before|on|until|due)\\s*)?$`,
  "i",
);
const ACTION_AFTER = new RegExp(`^\\s*,?\\s*(?:please\\s+)?((?:${ACTION_VERBS})\\b[^,;:.!?]*)`, "i");
const LAST_DAY = /\b((?:last day|deadline) to [^,;:]+?)\s+(?:is|will be)\s*(?:on\s*)?$/i;

// "Please send your CPT letter by March 3" -> "Send your CPT letter"; "The last day to drop a class is Jan 30" ->
// "Last day to drop a class". Only an instruction at the start of a clause counts.
function actionTitle(sentence, date) {
  const before = sentence.slice(0, date.index);
  const match = LAST_DAY.exec(before) || ACTION_BEFORE.exec(before) || ACTION_AFTER.exec(sentence.slice(date.end));
  const phrase = match?.[1]?.trim().replace(/\s+/g, " ");
  if (!phrase || phrase.length > 70 || phrase.split(" ").length > 9) return null;
  return capitalize(phrase);
}

// "the scholarship application is due Jan 15" -> "Scholarship application due"; "Your TA appointment begins Jan 20"
// -> "TA appointment begins". Used only when the category title is generic.
function describedTitle(sentence, date) {
  const before = sentence.slice(0, date.index);
  const due = /\b(?:the|your)\s+([^,;:]{3,50}?)\s+(?:is|are)\s+due\s*(?:on|by)?\s*$/i.exec(before);
  if (due) return `${capitalize(due[1].trim())} due`;
  const event = /\b(?:the|your)\s+([^,;:]{3,50}?)\s+(begins|starts|opens|closes|ends)\s*(?:on)?\s*$/i.exec(before);
  if (event) return `${capitalize(event[1].trim())} ${event[2].toLowerCase()}`;
  return null;
}

function titleFor(mention, ctx) {
  const lower = mention.sentence.toLowerCase();

  if (mention.role === "travel") {
    return /winter break/.test(lower)
      ? "Winter break flight: confirm your I-20 signature"
      : "Confirm your I-20 travel signature before the trip";
  }
  if (mention.action) return mention.action;
  if (mention.role === "offer") return "Sign and return the offer letter";

  const title = categoryTitle(mention, ctx, lower);
  if (!GENERIC_TITLES.has(title)) return title;
  return mention.described || TERM_TITLES.find(([pattern]) => pattern.test(lower))?.[1] || title;
}

// "Students graduating in May can file the I-765 starting Feb 13" or "apply up to 90 days before your program end
// date" is when filing opens; "file your I-765 by June 1" is a deadline.
const OPT_OPENS = /\b(?:starting|opens?|window|as early as|earliest)\b|\bup to \S+ (?:days?|weeks?|months?) before\b/;
const OPT_APPLY = /\b(?:apply|applying|applications?|file|filing|filed|submit\w*|received|postmarked|ead)\b/;
const CPT_APPLY = /\b(?:apply|applying|applications?|requests?|forms?|paperwork|documents?|submit\w*|letters?)\b/;
const I20_SIGNATURE = /\bi-20\b[^.]*\b(?:sign|signed|signatures?)\b|\btravel signatures?\b/;

// Common F-1 terms that name the task when the sentence landed in a category whose title says nothing about it.
const TERM_TITLES = [
  [/\bcpt\b|curricular practical training/, "CPT application due"],
  [/\bi-765\b|\bopt\b|optional practical training/, "OPT application (Form I-765) due"],
  [I20_SIGNATURE, "Get your I-20 travel signature"],
  [/\bsevis\b[^.]*\baddress\b|\baddress\b[^.]*\bsevis\b/, "Report new address to DSO"],
  [/\b8843\b/, "File Form 8843"],
  [/\btuition\b/, "Tuition payment due"],
];

function categoryTitle(mention, ctx, lower) {
  const award = ctx.awardName ? `${ctx.awardName} ` : "";

  if (mention.category === "scholarship") {
    if (/\brecommend/.test(lower)) return "Recommendation letters due";
    if (/\binterview/.test(lower)) return capitalize(`${award}finalist interviews`);
    if (isScholarshipDue(lower)) return capitalize(`${award}scholarship due`);
    return capitalize(`${award}scholarship deadline`);
  }

  if (mention.category === "employment") {
    if (/\bworkshop\b/.test(lower)) return "OPT workshop";
    const opt = /\bi-765\b|\bopt\b|optional practical training/.test(lower);
    if (opt && OPT_OPENS.test(lower)) return "OPT filing window opens";
    if (opt && /\bstem\b/.test(lower)) return "STEM OPT extension due";
    if (/\bi-765\b/.test(lower) || (opt && OPT_APPLY.test(lower))) return "OPT application (Form I-765) due";
    if (opt) return "OPT deadline";
    if (/\bcpt\b|curricular practical training/.test(lower)) {
      return CPT_APPLY.test(lower) ? "CPT application due" : "CPT authorization deadline";
    }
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
    if (I20_SIGNATURE.test(lower)) return "Get your I-20 travel signature";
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
  // A job that starts is not itself a violation; going over 20 hours is.
  if (mention.rule?.id === "on-campus-20" && !/\b(hours|shifts?)\b/i.test(mention.sentence)) return "high";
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
        "Get the signature at least 10 business days before the flight",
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
    if (mention.rule?.id === "on-campus-20") {
      return {
        why: "This is an on-campus job: while classes are in session you can work at most 20 hours a week across all on-campus jobs.",
        steps: [
          "Confirm your weekly hours with the department",
          "Count every on-campus job toward the 20 hours",
          "Keep a copy of your appointment letter",
        ],
      };
    }
    if (mention.action) {
      return {
        why: "Missing this employment deadline can cost you the job or your work authorization.",
        steps: [`${mention.action} by ${mention.date}`, "Confirm the details with your employer", "Keep a written confirmation"],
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

  if (mention.category === "immigration" && /\bi-20\b/.test(lower) && /\bextension\b|\bextend/.test(lower)) {
    return {
      why: "Your DSO can only extend your I-20 before its program end date; once that date passes, you are out of status.",
      steps: [
        "Ask your DSO for a program extension",
        "Get a letter from your adviser explaining why you need more time",
        "Show funding for the extra time",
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
    // The email states this date itself, so the Inbox never swaps in a nearby timeline date for it.
    stated: true,
  };
  if (amount != null) item.amount = amount;
  if (mention.rule) {
    item.ruleId = mention.rule.id;
    item.source = mention.rule.source;
  }
  return item;
}

const LATE_SIGNATURE_TITLE = "Get a new I-20 travel signature before your trip";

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
      title: late ? LATE_SIGNATURE_TITLE : "I-20 travel signature expires",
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
            "Request a new signature at least 10 business days before any later trip",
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
        "Request a new signature at least 10 business days before any later trip",
        "Keep the signed I-20 with your passport",
      ],
      origin: "agent",
      evidence: signature.sentence,
    });
    count += 1;
  }

  return { items, count };
}

// "Two weeks before you leave" counts back from the departure: a date written right after the phrase, else the first
// trip date in the email, else the profile's trip. "60 days after your program end date" counts from a date written
// right after the phrase, else the profile's program end. With no anchor there is no item: a date is never guessed.
// A "before" deadline that already passed while the anchor is still ahead is due today (the OPT window does the same).
// A relative phrase is a deadline only when its sentence asks for something ("we moved the meeting to 3 days after
// graduation" does not).
const TASK_CUE = new RegExp(
  `\\b(?:${ACTION_VERBS}|must|should|need(?:s|ed)? to|required?|have to|has to|deadline|at least|within|no later than|not later than|get|bring|contact|leave|depart|apply|remember|make sure)\\b`,
  "i",
);
const LEAVE_US = /\b(?:depart|leave|exit)\b[^.]*?\bthe (?:u\.?\s?s|united states|country)|\bgrace period\b/i;

function relativeItems(relatives, mentions, anchors, ctx, today) {
  const items = [];
  const usedTrips = new Set();
  const textTrip = mentions.find((mention) => mention.role === "travel")?.date || null;
  for (const original of relatives) {
    if (!TASK_CUE.test(original.sentence)) continue;
    const { rel } = original;
    // "Leave the U.S. within 60 days after program completion" is the grace period, whatever else the sentence names.
    const grace = rel.kind === "end" && rel.sign > 0 && LEAVE_US.test(original.sentence) && RULE_BY_ID["grace-60"];
    const relative = grace ? { ...original, category: "immigration", rule: grace, action: null, described: null } : original;
    let anchor = relative.anchorDate;
    let source = "this email";
    if (!anchor && rel.kind === "trip" && textTrip) anchor = textTrip;
    if (!anchor) {
      anchor = rel.kind === "trip" ? anchors.trip : anchors.programEnd;
      source = "your profile";
    }
    if (!anchor) continue;
    const counted = shiftDate(anchor, rel);
    const overdue = rel.sign < 0 && counted < today && anchor >= today;
    const date = overdue ? today : counted;
    const label = rel.kind === "trip" ? "departure" : "program end date";
    const item = buildItem({ ...relative, date }, ctx);
    delete item.stated;
    if (grace) {
      Object.assign(item, {
        title: "Grace period ends: leave the U.S. or change status",
        why: "After your program ends you have 60 days to leave the U.S., start OPT, transfer or change status; staying longer breaks F-1 status.",
        steps: [
          "Decide whether you will leave, apply for OPT, transfer or change status",
          "Confirm the plan with your DSO so SEVIS shows it",
          "Book your departure before this date if you are leaving",
        ],
      });
    } else if (GENERIC_TITLES.has(item.title)) {
      item.title = `Due ${relativePhrase(rel)} your ${label}`;
    }
    item.why = `${item.why} Counted ${relativePhrase(rel)} your ${label} on ${anchor} (from ${source})${
      overdue ? `, which was ${counted}, so do it as soon as you can` : ""
    }.`;
    if (rel.kind === "trip") usedTrips.add(anchor);
    items.push(item);
  }
  return { items, usedTrips };
}

// programEnd lets the extractor tell CPT from OPT and anchors "N days after your program end date"; plannedTrip
// anchors "N weeks before you leave". Both default to the demo student's profile.
export function extractOffline(text, { today, programEnd, plannedTrip } = {}) {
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
  const relatives = [];
  for (const sentence of sentences) {
    const dates = findDates(sentence);
    const rels = findRelatives(sentence);
    if (!dates.length && !rels.length) continue;
    const category = classifySentence(sentence);
    const rule = matchRule(sentence, category);
    const amount = extractSentenceAmount(sentence);
    const anchorDates = new Map();
    for (const rel of rels) {
      const date = dates.find((candidate) => candidate.index >= rel.end && ANCHOR_GAP.test(sentence.slice(rel.end, candidate.index)));
      const anchorDate = date ? resolveDate(date, sentence, day) : null;
      if (date) anchorDates.set(date, anchorDate);
      relatives.push({
        sentence,
        category,
        rule,
        amount,
        role: null,
        rel,
        anchorDate,
        action: actionTitle(sentence, rel),
        described: describedTitle(sentence, rel),
      });
    }
    for (const date of dates) {
      const resolved = resolveDate(date, sentence, day);
      if (!resolved) continue;
      const context = localContext(sentence, date.index, date.end - date.index);
      const dateRule = rule && FILING_RULES.has(rule.id) && EVENT_NEAR.test(context) ? null : rule;
      let role = roleFor(context, sentence, doc);
      // "update your address by Jan 5" states the deadline itself; only the move date gets the 10-day rule.
      if (role === "move" && DEADLINE_CUE.test(sentence.slice(0, date.index))) role = null;
      mentions.push({
        date: resolved,
        sentence,
        category,
        rule: dateRule,
        amount,
        role,
        action: actionTitle(sentence, date),
        described: describedTitle(sentence, date),
        // The date a relative phrase counts from ("before you leave on Mar 23") is not a deadline itself.
        anchorOnly: anchorDates.has(date),
      });
    }
  }

  const end = isoOrNull(programEnd ?? PERSONA.programEnd);
  const trip = isoOrNull(plannedTrip ?? PERSONA.plannedTrip);
  const derived = derivedItems(mentions, end, day);
  const relative = relativeItems(relatives, mentions, { trip, programEnd: end }, ctx, day);
  // The email's own "two weeks before your trip" replaces the engine's "a few days before the trip" guess.
  if (relative.items.some((item) => item.ruleId === "i20-travel")) {
    derived.items = derived.items.filter((item) => item.title !== LATE_SIGNATURE_TITLE);
    derived.count = derived.items.length;
  }
  derived.count += relative.items.length;
  const items = [...derived.items, ...relative.items];
  const offers = new Set();
  const hasSignatureAndTrip =
    mentions.some((mention) => mention.role === "signature") &&
    mentions.some((mention) => mention.role === "travel");

  for (const mention of mentions) {
    if (mention.role === "move" || mention.role === "signature" || mention.role === "start") continue;
    if (mention.role === "travel" && hasSignatureAndTrip) continue;
    if (mention.anchorOnly || (mention.role === "travel" && relative.usedTrips.has(mention.date))) continue;
    const item = buildItem(mention, ctx);
    if (mention.role === "offer") offers.add(item);
    items.push(item);
  }

  // When the job starts after graduation, other items in the same email (like signing the offer) belong to the
  // CPT-timing rule too: citing "CPT must be authorized" there would repeat the mistake the email makes.
  if (items.some((item) => item.ruleId === "cpt-timing")) {
    const timing = RULE_BY_ID["cpt-timing"];
    const duringProgram = items.some((item) => /Get CPT authorized/.test(item.title));
    const start = mentions.find((mention) => mention.role === "start" && end && mention.date > end)?.date;
    if (!duringProgram) {
      for (const item of items) {
        if (item.ruleId !== "cpt-auth") continue;
        Object.assign(item, { ruleId: timing.id, source: timing.source, severity: timing.severity });
        if (start && !offers.has(item) && /\bcpt\b/i.test(item.evidence || "")) {
          item.why = `This email asks for CPT paperwork, but CPT only covers work before your program ends ${end}. The job starts ${start}, so it needs post-completion OPT instead.`;
          item.steps = [
            "Ask your DSO whether this job needs OPT instead of CPT",
            `Tell the employer before ${item.date} that the job will use OPT`,
            "Keep the DSO's answer in writing",
          ];
        }
      }
    }
  }

  const unique = uniqueRichest(items, (item) => dedupeKeys(item));

  // A deadline that already passed (last year's tax date, a quoted old date) is not something to plan for.
  for (let i = unique.length - 1; i >= 0; i--) if (unique[i].date < day) unique.splice(i, 1);

  unique.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  unique.forEach((item, index) => {
    item.id = `agent-${index + 1}`;
  });

  const sentenceCount = new Set(mentions.map((mention) => mention.sentence)).size;
  const grounded = mentions.filter((mention) => mention.rule).length;
  const critical = unique.filter((item) => riskOf(item, day) === "critical").length;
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

// Two results are one deadline when they share a title or a rule on the same date.
function dedupeKeys(item) {
  return [`t|${item.title}|${item.date}`, ...(item.ruleId ? [`r|${item.ruleId}|${item.date}`] : [])];
}

function richness(item) {
  const steps = Array.isArray(item.steps) ? item.steps.length : 0;
  return (GENERIC_TITLES.has(item.title) ? 0 : 4) + (item.amount != null ? 2 : 0) + steps + Math.min(1, String(item.why || "").length / 400);
}

// Keeps one item per key, the richer one when two collide, in first-seen order. Inputs are never mutated.
function uniqueRichest(items, keysOf) {
  const kept = [];
  const slot = new Map();
  for (const item of items) {
    const keys = keysOf(item);
    const hit = keys.map((key) => slot.get(key)).find((index) => index !== undefined);
    if (hit === undefined) {
      keys.forEach((key) => slot.set(key, kept.length));
      kept.push(item);
      continue;
    }
    const previous = kept[hit];
    const [win, lose] = richness(item) > richness(previous) ? [item, previous] : [previous, item];
    kept[hit] = win.amount == null && lose.amount != null ? { ...win, amount: lose.amount } : win;
    keys.forEach((key) => slot.set(key, hit));
  }
  return kept;
}

// Form numbers in a title ("1040-NR", "8843", "I-20", "W-2"), normalized; a year like 2026 is not a form.
const FORM_NUMBER = /(?<![$\d,.])\b(?:i-\d{1,4}[a-z]?|w-?[2-9]|ds-\d{3,4}|\d{4}(?:-[a-z]{1,2})?)\b/gi;
const formsIn = (title) =>
  new Set(
    (String(title || "").match(FORM_NUMBER) || [])
      .map((f) => f.toLowerCase().replace(/-/g, ""))
      .filter((f) => !/^(?:19|20)\d\d$/.test(f)),
  );
const TITLE_STOP = new Set(
  "the your you for and with from due file form forms submit send get new this that before after deadline date dates of"
    .split(" "),
);
const titleWordsOf = (title) =>
  new Set((String(title || "").toLowerCase().match(/[a-z][a-z0-9]{2,}/g) || []).map((w) => w.replace(/s$/, "")).filter((w) => !TITLE_STOP.has(w)));

// Same day, same category, and the same obligation: both titles name a form and share one, or both carry an amount
// and it is equal, or (with neither) the titles share at least two words and half of the shorter one. A different
// form or a different amount on the same day is a different obligation.
function sameObligation(a, b) {
  if (a.date !== b.date || !a.category || a.category !== b.category) return false;
  const formsA = formsIn(a.title);
  const formsB = formsIn(b.title);
  if (formsA.size && formsB.size) return [...formsA].some((f) => formsB.has(f));
  if (a.amount != null && b.amount != null) return Number(a.amount) === Number(b.amount);
  const wordsA = titleWordsOf(a.title);
  const wordsB = titleWordsOf(b.title);
  const shared = [...wordsA].filter((w) => wordsB.has(w)).length;
  return shared >= 2 && shared * 2 >= Math.min(wordsA.size, wordsB.size);
}

// An agent result and a timeline entry are the same deadline when they match exactly, share a rule within three
// weeks (the agent may phrase a date differently from the rule engine, e.g. "before the Dec 19 trip" vs "today"), or
// are the same obligation on the same day ("Student loan payment of $412" and "Private student loan payment").
// A date the email states itself only matches the same rule on the same day: "send your CPT letter by Mar 3" is its
// own deadline, not the OPT window on Feb 13.
export const sameDeadline = (a, b) =>
  Boolean(
    isoOrNull(a?.date) &&
      isoOrNull(b?.date) &&
      ((a.date === b.date && a.title === b.title) ||
        (a.ruleId && a.ruleId === b.ruleId && Math.abs(daysBetween(a.date, b.date)) <= (a.stated ? 0 : 21)) ||
        sameObligation(a, b)),
  );

export const timelineMatch = (item, timeline = []) => (isoOrNull(item?.date) ? timeline.find((entry) => sameDeadline(item, entry)) : undefined);

const isoDatesIn = (text) => new Set(String(text || "").match(/\d{4}-\d{2}-\d{2}/g) || []);

// The email and the profile tell different stories when each explanation cites a date the other does not
// ("starts 2027-06-01" in the email, "starts 2027-05-26" in the profile).
function factsDiffer(found, match) {
  const own = isoDatesIn(found.why);
  const profile = isoDatesIn(match.why);
  return [...own].some((date) => !profile.has(date)) && [...profile].some((date) => !own.has(date));
}

/**
 * The card the Inbox renders for one result: a matched timeline entry lends its title, date, severity, why and steps
 * (one card, one date). On the same date, an email whose facts differ from the profile's keeps its own why and steps.
 */
export function shownItem(found, timeline = []) {
  const match = timelineMatch(found, timeline);
  if (!match) return found;
  const emailWins = match.date === found.date && Boolean(found.why) && factsDiffer(found, match);
  return {
    ...found,
    title: match.title,
    date: match.date,
    severity: match.severity || found.severity,
    why: emailWins ? found.why : match.why || found.why,
    steps: emailWins && found.steps?.length ? found.steps : match.steps?.length ? match.steps : found.steps,
  };
}

/** Results as the Inbox lists them: one card per deadline, keeping the richer result when two land on the same one. */
export function uniqueShown(found = [], timeline = []) {
  const list = Array.isArray(found) ? found : [];
  return uniqueRichest(list, (item) => {
    const match = timelineMatch(item, timeline);
    const keys = dedupeKeys(shownItem(item, timeline));
    return match ? [`m|${timeline.indexOf(match)}`, ...keys] : keys;
  });
}

/** What a result card's button says: "added" this run, already "on-timeline", "add", or "invalid" (no date). */
export function resultStatus(found, index, timeline = [], added = new Set()) {
  if (!isoOrNull(shownItem(found, timeline).date)) return "invalid";
  if (added.has(index)) return "added";
  return timelineMatch(found, timeline) ? "on-timeline" : "add";
}

/** Which results "Add all" adds, in order (each one added joins the timeline), and which were already there. */
export function addAllPlan(results = [], timeline = [], added = new Set()) {
  const list = [...timeline];
  const plan = { add: [], present: [] };
  (Array.isArray(results) ? results : []).forEach((item, index) => {
    if (added.has(index) || !isoOrNull(item?.date)) return;
    if (list.some((entry) => sameDeadline(item, entry))) {
      plan.present.push(index);
      return;
    }
    plan.add.push(index);
    list.push(item);
  });
  return plan;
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

const CRITICAL_COUNT = /flagged \d+ critical risks?/;

/**
 * Recount an offline trace from the cards actually shown. Any note after a line (like "Ran offline…") is kept. With
 * today, the critical count is the number of cards labeled Critical on that day.
 */
export function retraceForShown(trace = [], shown = [], today) {
  const plan = planTrace(shown);
  const critical = shown.filter((item) => (today && isoOrNull(item?.date) ? riskOf(item, today) : item?.severity) === "critical").length;
  return trace.map((line, i) => {
    const text = String(line ?? "");
    if (i === 1 && CLASSIFY_LINE.test(text)) return text.replace(CLASSIFY_LINE, plan.classify);
    if (i === 3 && CRITICAL_COUNT.test(text)) return text.replace(CRITICAL_COUNT, `flagged ${critical} critical risk${critical === 1 ? "" : "s"}`);
    if (i === 4 && PLAN_LINE.test(text)) return text.replace(PLAN_LINE, plan.write);
    return text;
  });
}

/* ---------- wording the Inbox shows ---------- */

// Rule ids a person would not read as words. Plain words that are also ids ("full-time") and acronyms that read fine
// ("avr", "h1b", "fafsa") are left alone.
const READABLE_IDS = RULES.filter((rule) => rule.id.includes("-") && rule.id !== "full-time" || /\d/.test(rule.id))
  .map((rule) => [rule.id, rule.title.replace(/\s*\([^)]*\)\s*$/, "")])
  .sort((a, b) => b[0].length - a[0].length);
const ID_PATTERN = new RegExp(`(?<![\\w-])(${READABLE_IDS.map(([id]) => escapeRegExp(id)).join("|")})(?![\\w-])`, "g");
const ID_TITLE = Object.fromEntries(READABLE_IDS);

/** "Address → sevis-address" -> "Address → Report a new address within 10 days" (trace text from the model). */
export function readableRuleIds(text) {
  return String(text ?? "").replace(ID_PATTERN, (id) => ID_TITLE[id] || id);
}

// Older replies carried the server's amount-guard note in the text; the card already shows no amount, so the note goes.
const AMOUNT_NOTE = /\s*Amount removed: the email doesn't state it\./g;
const ENGINE_CHECK = /\s*Date matches the rule engine's (?:reading of this email|date for your profile)\./g;

/**
 * The "why" a card shows, without the date-check sentences older answers carried, and whether the date was checked
 * (by such a sentence or the server's dateChecked flag). "Rule engine set the date to …" corrections stay.
 */
export function engineNotes(why, item = {}) {
  const text = String(why ?? "").replace(AMOUNT_NOTE, "").trim();
  const cleaned = text.replace(ENGINE_CHECK, "").trim();
  return { why: cleaned, checked: cleaned !== text || item?.dateChecked === true };
}
