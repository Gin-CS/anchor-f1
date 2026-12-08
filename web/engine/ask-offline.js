// Offline retrieval engine for Ask Anchor. Pure (no DOM, no imports): the browser and the Node server share it.

export const NO_MATCH_ANSWER =
  "I can't find an official rule in Anchor's library that answers that, so I won't guess. Please ask your DSO at the international student office.";

const MAX_WORDS = 120;
const MIN_SCORE = 3;
const HIGH_SCORE = 4;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const SYNONYMS = {
  work: ["working", "worked", "job", "employment", "employed"],
  hour: ["hr", "hrs"],
  travel: ["traveling", "travelling", "trip", "fly", "flying", "flight", "home", "vacation", "visit", "visiting"],
  expire: ["expired", "expiring", "expiration", "expiry"],
  move: ["moved", "moving", "relocate", "relocated"],
  file: ["apply", "applying", "application", "filing", "submit"],
  completion: ["graduate", "graduating", "graduation", "complete", "finish"],
  internship: ["intern"],
  unemployed: ["unemployment", "jobless"],
  leave: ["depart", "departure"],
  renew: ["renewal", "renewing"],
  enrollment: ["enroll", "enrolled", "class", "course"],
};
const CANON = Object.fromEntries(Object.entries(SYNONYMS).flatMap(([canon, list]) => list.map((word) => [word, canon])));

// Plain-language phrasings students use that the rule keywords do not list.
const EXTRA_KEYWORDS = {
  "grace-60": ["after graduation", "grace"],
  "full-time": ["part time", "full time"],
  fafsa: ["financial aid"],
  "opt-unemployment": ["lost job", "lose job"],
};

// Chinese questions: append the English words the rule keywords use, so the same scoring works. Longest terms win.
const ZH_TERMS = [
  ["没有收入", "no income"], ["零收入", "no income"], ["无收入", "no income"],
  ["签证过期", "visa expired"], ["签证到期", "visa expired"], ["签证面试", "visa appointment"], ["续签", "renew visa"],
  ["旅行签名", "travel signature"], ["旅行签字", "travel signature"], ["签名", "signature"], ["签字", "signature"],
  ["校内", "on campus"], ["校外", "off campus"], ["打工", "work"], ["工作", "work"], ["上班", "work"],
  ["小时", "hours"], ["钟头", "hours"],
  ["旅行", "travel"], ["旅游", "travel"], ["出国", "travel"], ["回国", "travel home"], ["回家", "travel home"],
  ["机票", "flight"], ["航班", "flight"], ["寒假", "winter break"], ["签证", "visa"],
  ["过期", "expired"], ["到期", "expired"], ["失效", "expired"],
  ["报税", "tax"], ["纳税", "tax"], ["税", "tax"], ["收入", "income"], ["工资", "wages"],
  ["搬家", "moved new address"], ["地址", "address"], ["护照", "passport"], ["六个月", "six months"],
  ["实习", "internship"], ["毕业", "graduation"], ["申请", "apply"], ["宽限期", "grace period"], ["失业", "unemployment"],
  ["学分", "units"], ["退课", "drop"], ["选课", "enrollment"], ["全日制", "full time"], ["助学金", "financial aid"],
  ["加拿大", "canada"], ["墨西哥", "mexico"], ["台湾", "taiwan"], ["五个月", "five months"],
].sort((a, b) => b[0].length - a[0].length);

function chineseHints(text) {
  if (!/[\u3400-\u9fff]/.test(text)) return "";
  const hits = [];
  const taken = new Array(text.length).fill(false);
  for (const [zh, en] of ZH_TERMS) {
    for (let at = text.indexOf(zh); at !== -1; at = text.indexOf(zh, at + zh.length)) {
      if (taken.slice(at, at + zh.length).some(Boolean)) continue;
      taken.fill(true, at, at + zh.length);
      hits.push([at, en]);
    }
  }
  const hours = [...text.matchAll(/(\d{1,3})\s*个?小时/g)].map((m) => [m.index, `${m[1]} hours`]);
  return " " + [...hits, ...hours].sort((a, b) => a[0] - b[0]).map((h) => h[1]).join(" ");
}

const STOP = new Set(
  "a an the i me my mine you your we is am are was were be been do does did can could should would will may might must have has had to of in on at for from with without by as and or but if then so it its this that these those there what when where which who how why many much any some no not out up about into than also just still need want get got make go going im ive dont u s us f1 student day please anchor per each every after before more most least long".split(
    " ",
  ),
);

function clean(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/\bre-?ent(?:ry|er)\b/g, "reentry")
    .replace(/\b([a-z]{1,2})-(\d+[a-z]?)\b/g, "$1$2")
    .replace(/\b(\d{3,4})-([a-z]{1,2})\b/g, "$1$2")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function stem(word) {
  if (word.length <= 3) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("sses") || word.endsWith("xes")) return word.slice(0, -2);
  if (word.endsWith("s") && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
}

function norm(word) {
  const stemmed = stem(word);
  return CANON[word] || CANON[stemmed] || stemmed;
}

const allWords = (text) => clean(text).split(" ").filter(Boolean).map(norm);
const tokens = (text) =>
  clean(text)
    .split(" ")
    .filter((word) => word && !STOP.has(word))
    .map(norm)
    .filter((word) => !STOP.has(word));

function indexRule(rule) {
  const seen = new Set();
  const keywords = [];
  for (const keyword of [...(rule.keywords || []), ...(EXTRA_KEYWORDS[rule.id] || [])]) {
    const phrase = allWords(keyword).join(" ");
    const toks = tokens(keyword);
    const key = toks.join(" ") || phrase;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keywords.push({ phrase, toks });
  }
  return { rule, keywords, title: new Set(tokens(rule.title)), summary: new Set(tokens(rule.summary)) };
}

// Full keyword match 4 (phrase 6), title word 2, summary or partial-keyword word 1. Quotes are not scored.
function scoreRule(index, query) {
  let score = 0;
  const covered = new Set();
  const partial = new Set();
  for (const keyword of index.keywords) {
    const contiguous = query.text.includes(` ${keyword.phrase} `);
    const allPresent = keyword.toks.length >= 2 && keyword.toks.every((tok) => query.set.has(tok));
    if (contiguous || allPresent) {
      score += keyword.phrase.includes(" ") ? 6 : 4;
      keyword.toks.forEach((tok) => covered.add(tok));
    } else keyword.toks.forEach((tok) => partial.add(tok));
  }
  for (const tok of query.set) {
    if (covered.has(tok)) continue;
    if (index.title.has(tok)) score += 2;
    else if (index.summary.has(tok) || partial.has(tok)) score += 1;
  }
  return score;
}

// Rules about leaving and re-entering the U.S. A work question that only mentions a break is not about them.
const TRAVEL_RULES = new Set(["visa-stamp", "i20-travel", "passport-validity", "avr", "five-month-absence"]);
const BREAK_WORDS = /\b(winter|summer|spring|holiday)\s+(break|vacation)\b|\bbreaks?\b|\bholidays?\b/i;

const isISO = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

function fmtDate(iso) {
  if (!isISO(iso)) return "";
  const [year, month, day] = iso.split("-").map(Number);
  return `${MONTHS[month - 1] || "?"} ${day}, ${year}`;
}

function addMonths(iso, count) {
  const [year, month, day] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + count, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

/** Small flat fact sheet for one student. Accepts a persona plus documents, or an already-flat profile. */
export function buildProfile(persona, documents) {
  const p = persona && typeof persona === "object" ? persona : {};
  const d = documents && typeof documents === "object" ? documents : {};
  const trip = d.trip || {};
  const flat = {
    name: p.name,
    school: p.school,
    program: p.program,
    country: d.passport?.country || p.country,
    programEnd: d.i20?.programEnd || p.programEnd,
    i20TravelSigned: d.i20?.travelSigned || p.i20TravelSigned,
    visaExpires: d.visa?.expires || p.visaExpires,
    passportExpires: d.passport?.expires || p.passportExpires,
    tripDestination: trip.destination || p.tripDestination,
    tripDepart: trip.depart || p.tripDepart || p.plannedTrip,
    tripReturn: trip.return || p.tripReturn,
    onCampusHours: p.onCampusHours,
    internshipStart: p.internshipStart,
    cptAuthorized: p.cptAuthorized,
    hasUSWages: p.hasUSWages,
    onOPT: d.ead ? true : p.onOPT,
  };
  return Object.fromEntries(Object.entries(flat).filter(([, value]) => value !== undefined && value !== null && value !== ""));
}

function trimWords(text, max = MAX_WORDS) {
  const words = String(text ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length <= max) return words.join(" ");
  const cut = words.slice(0, max).join(" ");
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return end > cut.length * 0.4 ? cut.slice(0, end + 1) : `${cut}…`;
}

function travelFacts(f, today) {
  const visaLapses = isISO(f.visaExpires) && (f.visaExpires < today || (isISO(f.tripReturn) && f.visaExpires < f.tripReturn));
  const sigExpires = isISO(f.i20TravelSigned) ? addMonths(f.i20TravelSigned, f.onOPT ? 6 : 12) : "";
  const sigLapses = Boolean(sigExpires) && isISO(f.tripReturn) && f.tripReturn >= today && sigExpires < f.tripReturn;
  return { visaLapses, sigExpires, sigLapses };
}

// One sentence tying a cited rule to the student's own record. Returns "" when there is nothing to add.
function factFor(ruleId, f, ctx) {
  const named = f.tripDestination && ctx.question.toLowerCase().includes(String(f.tripDestination).toLowerCase());
  const dest = named ? ` from ${f.tripDestination}` : "";
  switch (ruleId) {
    case "visa-stamp": {
      if (!isISO(f.visaExpires)) return "";
      if (f.visaExpires < ctx.today)
        return ctx.travel && !ctx.avr
          ? `Your F-1 visa stamp expired ${fmtDate(f.visaExpires)}, so you need a new visa before you can return${dest}.`
          : `Your F-1 visa stamp expired ${fmtDate(f.visaExpires)}.`;
      if (isISO(f.tripReturn) && f.visaExpires < f.tripReturn)
        return `Your visa stamp expires ${fmtDate(f.visaExpires)}, before your planned return on ${fmtDate(f.tripReturn)}.`;
      return `Your visa stamp is valid until ${fmtDate(f.visaExpires)}.`;
    }
    case "i20-travel": {
      if (!ctx.sigExpires) return "";
      const months = f.onOPT ? 6 : 12;
      const tail = ctx.sigLapses ? `, before your planned return on ${fmtDate(f.tripReturn)}` : "";
      return `Your I-20 travel signature is dated ${fmtDate(f.i20TravelSigned)}; ${months} months from then is ${fmtDate(ctx.sigExpires)}${tail}.`;
    }
    case "passport-validity":
      return isISO(f.passportExpires) ? `Your passport is valid until ${fmtDate(f.passportExpires)}.` : "";
    case "on-campus-20": {
      const asked = ctx.question.match(/(\d{1,3})\s*(?:hours?|hrs?)\b/i);
      const n = asked ? Number(asked[1]) : null;
      const verdict =
        n === null ? "" : n > 20 ? `${n} hours a week would be over that limit while school is in session. ` : `${n} hours a week is within that limit. `;
      const mine = typeof f.onCampusHours === "number" ? `Your profile shows ${f.onCampusHours} hours a week on campus.` : "";
      const onBreak = ctx.onBreak ? "Anchor's rule library covers term time only, so confirm your break hours with your DSO before you add shifts." : "";
      return `${verdict}${onBreak ? "" : mine} ${onBreak}`.trim();
    }
    case "opt-window":
    case "opt-30day-dso":
    case "grace-60":
      return isISO(f.programEnd) ? `Your program ends ${fmtDate(f.programEnd)}.` : "";
    case "cpt-auth":
    case "cpt-timing":
      if (isISO(f.internshipStart) && isISO(f.programEnd) && f.internshipStart > f.programEnd)
        return `Your internship starts ${fmtDate(f.internshipStart)}, after your program ends ${fmtDate(f.programEnd)}, so CPT can't cover it. It needs post-completion OPT.`;
      return isISO(f.internshipStart)
        ? `Your internship starts ${fmtDate(f.internshipStart)} and CPT is ${f.cptAuthorized ? "authorized" : "not authorized yet"}.`
        : "";
    case "1040nr":
      return f.hasUSWages === true ? "Your profile shows U.S. wages, so this applies to you." : "";
    case "avr":
      return isISO(f.visaExpires) && f.visaExpires < ctx.today ? `Your F-1 visa stamp expired ${fmtDate(f.visaExpires)}.` : "";
    case "five-month-absence":
      return isISO(f.tripDepart) && isISO(f.tripReturn)
        ? `Your planned trip${f.tripDestination ? ` to ${f.tripDestination}` : ""} is ${fmtDate(f.tripDepart)} to ${fmtDate(f.tripReturn)}.`
        : "";
    default:
      return "";
  }
}

function relatedItems(items, citations, today) {
  const picked = [];
  for (const ruleId of citations) {
    const matches = items
      .filter((item) => item && item.ruleId === ruleId && typeof item.id === "string" && isISO(item.date))
      .sort((a, b) => Number(a.date < today) - Number(b.date < today) || a.date.localeCompare(b.date));
    for (const item of matches) if (!picked.some((p) => p.id === item.id)) picked.push(item);
  }
  return picked.slice(0, 3);
}

const noMatch = () => ({ answer: NO_MATCH_ANSWER, citations: [], related: [], confidence: "check-with-DSO", engine: "offline" });

// Common student questions that no F-1 rule covers, with the office that does answer them.
const OFF_TOPIC = [
  {
    test: /\b(driver'?s?|driving)\s+licen[cs]e|\bdmv\b|\bstate id\b|\b(california|ca)\s+id\b|\bid card\b/i,
    answer: "This isn't an F-1 rule: driver's licenses and state ID cards come from the California DMV, not your DSO. Start at https://www.dmv.ca.gov",
  },
  {
    test: /\bssn\b|\bsocial security\b/i,
    answer: "This isn't an F-1 rule: the Social Security Administration issues SSNs, and as an F-1 student you need a job offer letter to apply. Start at https://www.ssa.gov",
  },
  {
    test: /\b(tax|taxes|irs)\b/i,
    answer: "This isn't an F-1 rule: the IRS answers general tax questions and has a page for international students. See https://www.irs.gov/individuals/international-taxpayers/foreign-students-scholars-teachers-researchers-and-exchange-visitors",
  },
  {
    test: /\binsurance\b|\bship\b|\b(health|medical|dental)\s+(plan|coverage)\b/i,
    answer: "This isn't an F-1 rule: student health insurance is UC SHIP, run by University Health Services. See https://uhs.berkeley.edu",
  },
  {
    test: /\b(housing|lease|landlord|rent|dorms?|sublets?|roommates?)\b/i,
    answer: "This isn't an F-1 rule: leases and housing questions go to your school's housing office, not your DSO. At Berkeley, start at https://housing.berkeley.edu",
  },
  {
    test: /\bbank\b|\b(checking|savings) account\b/i,
    answer: "This isn't an F-1 rule: each bank sets its own rules, and most accept your passport and I-20 to open an account. Ask the bank which documents it needs before you go.",
  },
];

/** The office that answers a common non-immigration question, or null. Never cites a rule. */
export function offTopicAnswer(question) {
  const hit = OFF_TOPIC.find((entry) => entry.test.test(String(question ?? "")));
  return hit ? { answer: hit.answer, citations: [], related: [], confidence: "check-with-DSO", engine: "offline" } : null;
}

/** Answer a question from the rule library and the student's own facts. Never invents a rule. */
export function answerOffline(question, { rules, items, documents, today, profile } = {}) {
  const ruleList = Array.isArray(rules) ? rules : Object.values(rules || {});
  const raw = String(question ?? "");
  const text = raw + chineseHints(raw);
  const query = { text: ` ${allWords(text).join(" ")} `, set: new Set(tokens(text)) };
  if (!query.set.size || !ruleList.length) return offTopicAnswer(raw) || noMatch();

  const day = isISO(today) ? today : new Date().toISOString().slice(0, 10);
  const facts = buildProfile(profile, documents);
  const trip = travelFacts(facts, day);
  const travel = ["travel", "abroad", "reentry"].some((tok) => query.set.has(tok));
  const offCampus = query.text.includes(" off campus ");
  // "How many hours can I work during winter break?" asks about work; "winter break" alone must not pull in trip rules.
  const workAsked = !travel && (query.set.has("work") || query.set.has("hour"));
  const onBreak = BREAK_WORDS.test(text);
  const noIncome = /\b(no|zero|without|any)\s+(u\.?s\.?\s+)?(income|wages)\b/i.test(text);

  const scored = ruleList
    .map((rule, order) => {
      let score = scoreRule(indexRule(rule), query);
      if (travel && trip.visaLapses && rule.id === "visa-stamp") score += 7;
      if (travel && trip.sigLapses && rule.id === "i20-travel") score += 3;
      if (travel && trip.visaLapses && rule.id === "avr" && score >= HIGH_SCORE) score += 7;
      if (noIncome && rule.id === "form-8843" && score > 0) score += 5;
      // The library has no off-campus work rule; do not pass the on-campus limit off as one.
      if (offCampus && rule.id === "on-campus-20") score = 0;
      if (workAsked && TRAVEL_RULES.has(rule.id)) score = 0;
      return { rule, score, order };
    })
    .filter((entry) => entry.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.order - b.order);
  if (!scored.length) return offTopicAnswer(raw) || noMatch();

  const top = scored[0];
  const chosen = [top.rule];
  if (scored[1] && scored[1].score >= top.score * 0.5) chosen.push(scored[1].rule);
  const wagesRule = ruleList.find((rule) => rule.id === "1040nr");
  if (top.rule.id === "form-8843" && facts.hasUSWages === true && wagesRule && !chosen.includes(wagesRule)) chosen[1] = wagesRule;

  const citations = chosen.map((rule) => rule.id);
  const ctx = { today: day, travel, onBreak, question: text, avr: citations.includes("avr"), ...trip };
  const parts = [];
  chosen.forEach((rule, i) => {
    parts.push(i === 0 && top.score < HIGH_SCORE ? `The closest official rule I have: ${rule.summary}` : rule.summary);
    const fact = factFor(rule.id, facts, ctx);
    if (fact && !parts.includes(fact)) parts.push(fact);
  });

  const related = relatedItems(Array.isArray(items) ? items : [], citations, day);
  if (related.length) {
    const next = related[0];
    const title = String(next.title || "").replace(/[.\s]+$/, "");
    parts.push(`${next.date < day ? "Overdue" : "Next related deadline"}: ${title}, ${fmtDate(next.date)}.`);
  }

  const verified = chosen.every((rule) => rule.source?.status === "verified");
  return {
    answer: trimWords(parts.join(" ")),
    citations,
    related: related.map((item) => item.id),
    confidence: top.score >= HIGH_SCORE && verified && !(onBreak && citations.includes("on-campus-20")) ? "high" : "check-with-DSO",
    engine: "offline",
  };
}

/** Clean a model (or network) result into the Ask Anchor shape. Unknown ids are dropped, never repaired. */
export function sanitizeAskResult(raw, rulesById, itemIds) {
  const source = raw && typeof raw === "object" ? raw : {};
  const rules = rulesById && typeof rulesById === "object" ? rulesById : {};
  const known = new Set(itemIds || []);
  const ids = (value, keep) => [...new Set((Array.isArray(value) ? value : []).filter((id) => typeof id === "string" && keep(id)))];

  const citations = ids(source.citations, (id) => Object.hasOwn(rules, id)).slice(0, 3);
  const related = ids(source.related, (id) => known.has(id)).slice(0, 3);
  const verified = citations.length > 0 && citations.every((id) => rules[id]?.source?.status === "verified");
  return {
    answer: trimWords(typeof source.answer === "string" ? source.answer : ""),
    citations,
    related,
    confidence: source.confidence === "high" && verified ? "high" : "check-with-DSO",
    engine: source.engine === "qoder" ? "qoder" : "offline",
  };
}
