// Inbox provenance: the sentence of the pasted text that a result came from, with the date phrase located so the
// card can highlight it. Pure and client-side, so it works the same for offline and live results.

const MONTH_NAMES = [
  ["january", "jan"], ["february", "feb"], ["march", "mar"], ["april", "apr"], ["may"], ["june", "jun"],
  ["july", "jul"], ["august", "aug"], ["september", "sept", "sep"], ["october", "oct"], ["november", "nov"],
  ["december", "dec"],
];
const STOP = new Set(
  "the and for your you with from before after this that these those are was were will can our has have not but into onto about over due by on at in of to a an or is be it its we us any all new get".split(" "),
);
const MIN_OVERLAP = 2;
const MIN_SHARE = 0.4;

const isISO = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Split pasted text into trimmed sentences: one per line break, then at ". " before a capital or digit ("U.S." is not an end). */
export function splitSentences(text) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .flatMap((line) => line.replace(/\s+/g, " ").split(/(?<=[A-Za-z0-9)\]"”%][.!?])(?<!\b[A-Z]\.[A-Z]\.)\s+(?=[A-Z0-9"“(])/))
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Where `iso` is written in `text` ("December 2", "Dec. 2nd", "12/2", "2 December 2026", "2026-12-02"), or null. */
export function findDatePhrase(text, iso) {
  if (!isISO(iso) || !text) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const names = MONTH_NAMES[m - 1].join("|");
  const day = `0?${d}`;
  const yearOk = (yy) => yy == null || (yy.length === 2 ? 2000 + Number(yy) : Number(yy)) === y;
  const forms = [
    // Month first: "December 2", "Dec. 2nd, 2026"
    [new RegExp(`\\b(?:${names})\\.?\\s+${day}(?:st|nd|rd|th)?(?!\\d)(?:,?\\s+(\\d{4})\\b)?`, "gi"), 1],
    // Day first: "2 December 2026"
    [new RegExp(`(?<![\\d/])${day}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${names})\\b\\.?(?:,?\\s+(\\d{4})\\b)?`, "gi"), 1],
    // U.S. numeric: "12/2", "12/02/2026", "12/2/26"
    [new RegExp(`(?<![\\d/])0?${m}/${day}(?:/(\\d{4}|\\d{2}))?(?![\\d/])`, "g"), 1],
    [new RegExp(`\\b${iso}\\b`, "g"), null],
  ];
  let best = null;
  for (const [re, yearGroup] of forms) {
    for (const hit of String(text).matchAll(re)) {
      if (yearGroup && !yearOk(hit[yearGroup])) continue;
      if (!best || hit.index < best.start) best = { start: hit.index, end: hit.index + hit[0].length };
      break;
    }
  }
  return best;
}

const stem = (w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const words = (s) =>
  new Set(
    (String(s || "").toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || [])
      .filter((w) => w.length >= 3 && !STOP.has(w))
      .map(stem),
  );
const overlap = (titleWords, sentence) => {
  const have = words(sentence);
  let n = 0;
  for (const w of titleWords) if (have.has(w)) n += 1;
  return n;
};

/**
 * The sentence `found` came from. `shown` is the card as rendered (it may carry the timeline's title and date).
 * Order: a sentence that writes the item's date; else the best title-word overlap above a threshold; else the item's
 * evidence quote when that sentence appears verbatim in the text. Returns { sentence, start, end } with the date
 * phrase at [start, end) (start = -1 when there is no date to mark), or null when nothing clears the bar.
 */
export function sourceSentence(text, found, shown = found) {
  if (!found || !text) return null;
  const sentences = splitSentences(text);
  if (!sentences.length) return null;
  const titleWords = new Set([...words(found.title), ...words(shown?.title)]);
  const dates = [...new Set([found.date, shown?.date].filter(isISO))];

  for (const iso of dates) {
    let pick = null;
    for (const sentence of sentences) {
      const hit = findDatePhrase(sentence, iso);
      if (!hit) continue;
      const score = overlap(titleWords, sentence);
      if (!pick || score > pick.score) pick = { sentence, ...hit, score };
    }
    if (pick) return { sentence: pick.sentence, start: pick.start, end: pick.end };
  }

  let pick = null;
  for (const sentence of titleWords.size ? sentences : []) {
    const score = overlap(titleWords, sentence);
    if (score >= MIN_OVERLAP && score / titleWords.size >= MIN_SHARE && (!pick || score > pick.score)) pick = { sentence, score };
  }
  if (pick) return { sentence: pick.sentence, start: -1, end: -1 };

  // Last, the agent's own evidence quote, but only a sentence that really is in the pasted text.
  const norm = (x) => x.replace(/\s+/g, " ").trim().toLowerCase();
  const quoted = new Set(splitSentences(found.evidence || shown?.evidence).map(norm));
  const own = sentences.find((sentence) => quoted.has(norm(sentence)));
  return own ? { sentence: own, start: -1, end: -1 } : null;
}
