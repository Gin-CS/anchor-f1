import test from "node:test";
import assert from "node:assert/strict";

import { sourceSentence, splitSentences, findDatePhrase } from "../web/engine/provenance.js";
import { SAMPLES } from "../web/data/persona.js";
import { extractOffline } from "../web/engine/extract.js";

const sample = (id) => SAMPLES.find((s) => s.id === id).text;
const marked = (p) => (p ? p.sentence.slice(p.start, p.end) : null);

test("provenance: sentences split on line breaks and sentence ends, not inside U.S.", () => {
  const parts = splitSentences("Hi Mei,\n\nIf you travel outside the U.S. over break, sign up. Signatures last 12 months!\nBest");
  assert.deepEqual(parts, ["Hi Mei,", "If you travel outside the U.S. over break, sign up.", "Signatures last 12 months!", "Best"]);
});

test("provenance: a date is found in every written form", () => {
  const cases = [
    ["Your flight is on December 2.", "2026-12-02", "December 2"],
    ["Pay by Dec 2 please.", "2026-12-02", "Dec 2"],
    ["Pay by Dec. 2nd please.", "2026-12-02", "Dec. 2nd"],
    ["Due 12/2 at noon.", "2026-12-02", "12/2"],
    ["Due 12/02/2026 at noon.", "2026-12-02", "12/02/2026"],
    ["Interviews start January 15, 2027 in person.", "2027-01-15", "January 15, 2027"],
    ["Interviews start Jan 15.", "2027-01-15", "Jan 15"],
    ["Starts 2 December 2026.", "2026-12-02", "2 December 2026"],
    ["Logged 2026-12-02 by staff.", "2026-12-02", "2026-12-02"],
    ["Submit by Sept 4.", "2027-09-04", "Sept 4"],
  ];
  for (const [text, iso, want] of cases) {
    const hit = findDatePhrase(text, iso);
    assert.ok(hit, `${iso} in "${text}"`);
    assert.equal(text.slice(hit.start, hit.end), want, text);
  }
});

test("provenance: near-miss dates do not match", () => {
  assert.equal(findDatePhrase("A late fee applies after December 25, 2026.", "2026-12-02"), null);
  assert.equal(findDatePhrase("Pay 12/25 or 1/12/2026.", "2026-12-02"), null);
  assert.equal(findDatePhrase("Held December 2, 2027.", "2026-12-02"), null, "a different stated year is not this date");
  assert.equal(findDatePhrase("", "2026-12-02"), null);
  assert.equal(findDatePhrase("December 2", "not-a-date"), null);
});

test("provenance: the item's date picks its sentence and marks the date phrase", () => {
  const text = sample("dso");
  const p = sourceSentence(text, { title: "Report your move", date: "2026-12-02" });
  assert.equal(p.sentence, "Also, our records show you moved to a new apartment on December 2.");
  assert.equal(marked(p), "December 2");

  const tax = sourceSentence(sample("tax"), { title: "File Form 1040-NR", date: "2027-04-15" });
  assert.equal(tax.sentence, "If you received W-2 wages, file Form 1040-NR by April 15, 2027.");
  assert.equal(marked(tax), "April 15, 2027");
});

test("provenance: with no date in the text, the best title overlap wins above a threshold", () => {
  const p = sourceSentence(sample("dso"), { title: "Get a new I-20 travel signature before your trip", date: "2026-12-16" });
  assert.match(p.sentence, /^If you plan to travel outside the U\.S\./);
  assert.equal(p.start, -1, "nothing to mark when the date is not in the sentence");
  assert.equal(sourceSentence(sample("dso"), { title: "Pay the spring tuition", date: "2027-01-02" }), null);
  assert.equal(sourceSentence("", { title: "Anything", date: "2026-12-02" }), null);
  assert.equal(sourceSentence(sample("dso"), null), null);
});

test("provenance: a timeline-matched card still finds the email's own date first", () => {
  // The Inbox may show the timeline's date for a card; the email stated the found item's date.
  const p = sourceSentence(sample("loan"), { title: "Private student loan payment (cosigned)", date: "2026-12-15" }, { title: "Loan payment due", date: "2026-12-15" });
  assert.equal(marked(p), "December 15, 2026");
});

test("provenance: every offline result for every sample gets a sentence from its own email or none", () => {
  for (const s of SAMPLES) {
    const { items } = extractOffline(s.text, { today: "2026-12-08", programEnd: "2027-05-14" });
    for (const it of items) {
      const p = sourceSentence(s.text, it);
      if (!p) continue;
      assert.ok(s.text.replace(/\s+/g, " ").includes(p.sentence), `${s.id}: ${it.title}`);
      if (p.start >= 0) assert.ok(p.end > p.start);
    }
    // Every result whose date is written in the email gets that sentence.
    for (const it of items.filter((x) => x.stated)) assert.ok(sourceSentence(s.text, it)?.start >= 0, `${s.id}: ${it.title} (${it.date})`);
  }
});

test("provenance: live-shaped items (no evidence, no stated flag) match the same way", () => {
  const live = { title: "Scholarship application due", date: "2027-01-09", category: "scholarship", severity: "high", why: "x", steps: [] };
  const p = sourceSentence(sample("scholarship"), live);
  assert.equal(p.sentence, "Applications are due January 9, 2027 at 11:59 PM PT.");
  assert.equal(marked(p), "January 9, 2027");
});

test("provenance: the agent's evidence counts only when that sentence is really in the pasted text", () => {
  const text = sample("dso");
  const derived = { title: "Report new address to DSO", date: "2026-12-12", evidence: "Also, our records show you moved to a new apartment on December 2." };
  const p = sourceSentence(text, derived);
  assert.equal(p.sentence, derived.evidence);
  assert.equal(p.start, -1);
  // A paraphrase (as a live model might write) is not shown as if the email said it.
  assert.equal(sourceSentence(text, { ...derived, evidence: "The student moved recently and must report it." }), null);
});
