import test from "node:test";
import assert from "node:assert/strict";

import { answerOffline, sanitizeAskResult, buildProfile, NO_MATCH_ANSWER } from "../web/engine/ask-offline.js";
import { RULES, RULE_BY_ID } from "../web/data/rules.js";
import { PERSONA, DOCUMENTS, SEED_ITEMS } from "../web/data/persona.js";
import { deriveDeadlines } from "../web/engine/rules-engine.js";

const TODAY = "2026-12-08";
const ITEMS = [...SEED_ITEMS, ...deriveDeadlines({ ...PERSONA, moveDate: "2026-12-02", plannedReturn: "2027-01-12" }, TODAY)];
const ask = (question, extra = {}) =>
  answerOffline(question, { rules: RULES, items: ITEMS, documents: DOCUMENTS, today: TODAY, profile: PERSONA, ...extra });
const words = (text) => text.split(/\s+/).filter(Boolean).length;

const TOP_CITATION = [
  ["How many hours can I work on campus?", "on-campus-20"],
  ["Can I travel home if my visa is expired?", "visa-stamp"],
  ["When can I apply for OPT?", "opt-window"],
  ["I moved to a new apartment. Do I have to report my address?", "sevis-address"],
  ["Do I have to file taxes with no income?", "form-8843"],
  ["Does my passport need to be valid for six months?", "passport-validity"],
  ["My visa stamp expired. Am I out of status?", "visa-stamp"],
  ["Can I start my internship before CPT is approved?", "cpt-auth"],
];

for (const [question, ruleId] of TOP_CITATION) {
  test(`offline: "${question}" cites ${ruleId} first`, () => {
    const result = ask(question);
    assert.equal(result.citations[0], ruleId);
    assert.equal(result.engine, "offline");
    assert.ok(result.answer.length > 20, "answer has text");
    assert.ok(words(result.answer) <= 121, "answer stays near 120 words");
    assert.ok(result.citations.every((id) => RULE_BY_ID[id]), "every citation is a real rule");
    assert.ok(result.related.every((id) => ITEMS.some((item) => item.id === id)), "every related id is a real item");
  });
}

test("offline: the winter-break question uses her own documents and next deadline", () => {
  const result = ask("Can I fly home to Taiwan for winter break?");
  assert.deepEqual(result.citations, ["i20-travel", "visa-stamp"]);
  assert.match(result.answer, /visa stamp expired Nov 30, 2026/);
  assert.match(result.answer, /dated Jan 8, 2026/);
  assert.match(result.answer, /Dec 8, 2026|today/);
  assert.deepEqual(result.related, ["rule-travel-sig"]);
  assert.equal(result.confidence, "check-with-DSO", "an unverified source never yields high confidence");
});

test("offline: applies the 20-hour limit to the number in the question", () => {
  const result = ask("Can I work 25 hours on campus?");
  assert.equal(result.citations[0], "on-campus-20");
  assert.match(result.answer, /25 hours a week would be over that limit/);
  assert.equal(result.confidence, "high");
});

test("offline: accepts the rule library as an id map and works with a flat profile only", () => {
  const result = answerOffline("Can I travel home if my visa is expired?", {
    rules: RULE_BY_ID,
    items: [],
    today: TODAY,
    profile: buildProfile(PERSONA, DOCUMENTS),
  });
  assert.equal(result.citations[0], "visa-stamp");
  assert.match(result.answer, /expired Nov 30, 2026/);
});

test("offline: an unknown question gets an honest no-match answer with no citations", () => {
  for (const question of ["What is the best pizza near campus?", "Who won the game last night?", ""]) {
    const result = ask(question);
    assert.equal(result.answer, NO_MATCH_ANSWER, question);
    assert.deepEqual(result.citations, []);
    assert.deepEqual(result.related, []);
    assert.equal(result.confidence, "check-with-DSO");
    assert.match(result.answer, /DSO/);
  }
});

const OFF_TOPIC = [
  ["Can I get a California driver's license?", /California DMV/, "https://www.dmv.ca.gov"],
  ["How do I get a Social Security number?", /job offer letter/, "https://www.ssa.gov"],
  ["Do I need health insurance?", /UC SHIP/, "https://uhs.berkeley.edu"],
];

for (const [question, authority, link] of OFF_TOPIC) {
  test(`offline: "${question}" points to the right office instead of a bare no-match`, () => {
    const result = ask(question);
    assert.notEqual(result.answer, NO_MATCH_ANSWER);
    assert.match(result.answer, /^This isn't an F-1 rule/);
    assert.match(result.answer, authority);
    assert.ok(result.answer.includes(link), result.answer);
    assert.ok((result.answer.match(/[.!?](\s|$)/g) || []).length <= 2, "one or two sentences");
    assert.deepEqual(result.citations, []);
    assert.deepEqual(result.related, []);
    assert.equal(result.confidence, "check-with-DSO");
  });
}

test("sanitizeAskResult drops unknown ids and dedupes", () => {
  const clean = sanitizeAskResult(
    {
      answer: "  You may work up to 20 hours.  ",
      citations: ["on-campus-20", "made-up-rule", "on-campus-20", 42, "__proto__"],
      related: ["rule-opt-open", "ghost-item", "rule-opt-open"],
      confidence: "high",
      engine: "qoder",
      extra: "ignored",
    },
    RULE_BY_ID,
    ITEMS.map((item) => item.id),
  );
  assert.deepEqual(clean, {
    answer: "You may work up to 20 hours.",
    citations: ["on-campus-20"],
    related: ["rule-opt-open"],
    confidence: "high",
    engine: "qoder",
  });
});

test("sanitizeAskResult trims long answers to about 120 words", () => {
  const sentence = "This sentence has exactly seven words total.";
  const clean = sanitizeAskResult({ answer: Array(40).fill(sentence).join(" "), citations: ["opt-window"] }, RULE_BY_ID, []);
  assert.ok(words(clean.answer) <= 120);
  assert.ok(words(clean.answer) >= 100);
  assert.match(clean.answer, /\.$/, "ends on a full sentence");

  const unbroken = sanitizeAskResult({ answer: Array(300).fill("word").join(" ") }, RULE_BY_ID, []);
  assert.equal(words(unbroken.answer), 120);
  assert.match(unbroken.answer, /…$/);
});

test("sanitizeAskResult defaults confidence to check-with-DSO", () => {
  const ids = ITEMS.map((item) => item.id);
  assert.equal(sanitizeAskResult({ answer: "x", citations: ["opt-window"] }, RULE_BY_ID, ids).confidence, "check-with-DSO");
  assert.equal(sanitizeAskResult({ answer: "x", citations: [], confidence: "high" }, RULE_BY_ID, ids).confidence, "check-with-DSO");
  assert.equal(
    sanitizeAskResult({ answer: "x", citations: ["i20-travel"], confidence: "high" }, RULE_BY_ID, ids).confidence,
    "check-with-DSO",
    "a source marked check cannot be high confidence",
  );
  assert.deepEqual(sanitizeAskResult(null, RULE_BY_ID, ids), {
    answer: "",
    citations: [],
    related: [],
    confidence: "check-with-DSO",
    engine: "offline",
  });
});

test("offline: work and self-employment questions cite the unauthorized-work rule", () => {
  for (const question of ["Can I work off campus?", "Can I earn money selling my art on Etsy?", "Can I freelance as a web developer?"]) {
    const result = ask(question);
    assert.ok(result.citations.includes("unauthorized-work"), question);
  }
});

test("offline: a work-hours question over winter break answers the hours rule, not the trip", async () => {
  const { tripLead } = await import("../web/features/ask.js");
  const question = "How many hours can I work on campus during winter break?";
  const result = ask(question);
  assert.deepEqual(result.citations, ["on-campus-20"]);
  assert.match(result.answer, /20 hours a week while school is in session/);
  assert.match(result.answer, /term time/);
  assert.match(result.answer, /DSO/);
  assert.doesNotMatch(result.answer, /travel signature|visa/i);
  assert.equal(result.confidence, "check-with-DSO", "break hours are outside the library, so the DSO confirms them");
  assert.equal(tripLead(question, result, { documents: DOCUMENTS, today: TODAY, persona: PERSONA }), "");
  for (const variant of ["How many hours can I work over winter break?", "寒假我可以在校内工作多少小时？"]) {
    assert.equal(ask(variant).citations[0], "on-campus-20", variant);
    assert.ok(!ask(variant).citations.includes("i20-travel"), variant);
  }
});

test("offline: the winter-break trip question still leads with the travel verdict", async () => {
  const { tripLead } = await import("../web/features/ask.js");
  const question = "Can I fly home to Taiwan for winter break?";
  const lead = tripLead(question, ask(question), { documents: DOCUMENTS, today: TODAY, persona: PERSONA });
  assert.match(lead, /^Not yet: your trip to Taiwan fails \d re-entry checks?/);
});
