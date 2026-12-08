import test from "node:test";
import assert from "node:assert/strict";

import { travelCheck, draftDsoEmail, addBusinessDays } from "../web/engine/travel.js";
import { DOCUMENTS, PERSONA } from "../web/data/persona.js";
import { SIX_MONTH_SOURCE } from "../web/data/rules.js";

const TODAY = "2026-12-08";
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const docs = (patch = {}) => {
  const d = structuredClone(DOCUMENTS);
  for (const [k, v] of Object.entries(patch)) d[k] = v && typeof v === "object" ? { ...d[k], ...v } : v;
  return d;
};
const run = (documents, trip = documents.trip, today = TODAY) => travelCheck({ documents, trip, today, programEnd: PERSONA.programEnd });
const byId = (result, id) => result.checks.find((c) => c.id === id);
const failing = (result) => result.checks.filter((c) => c.status === "fail").map((c) => c.id).sort();
const VALID_SIG = { i20: { travelSigned: "2026-11-02" } };
const VALID = { visa: { expires: "2028-06-30" }, i20: { travelSigned: "2026-11-02" } };

test("demo trip to Taiwan is a no-go with exactly the visa and I-20 signature failures", () => {
  const r = run(docs());
  assert.equal(r.verdict, "no-go");
  assert.deepEqual(failing(r), ["i20", "visa"]);
  assert.equal(r.checks.filter((c) => c.status === "warn").length, 0);
  assert.equal(r.headline, "Fix 2 things before you fly");
  assert.deepEqual(r.summary, { passed: 4, failed: 2, warned: 0, toFix: 2 });
  assert.deepEqual(r.checks.map((c) => c.id), ["passport", "visa", "i20", "absence", "program-end", "i94"]);
});

test("Taiwan passport passes under the six-month exemption and cites the exemption list", () => {
  const passport = byId(run(docs()), "passport");
  assert.equal(passport.status, "pass");
  assert.equal(passport.ruleId, "passport-validity");
  assert.equal(passport.source, SIX_MONTH_SOURCE);
  assert.match(passport.detail, /exemption list/);
  assert.equal(passport.fix, null);
});

test("demo failures carry the right fixes", () => {
  const r = run(docs());
  const visa = byId(r, "visa");
  assert.equal(visa.ruleId, "visa-stamp");
  assert.equal(visa.fix.title, "Book a visa appointment at AIT Taipei");
  const i20 = byId(r, "i20");
  assert.equal(i20.ruleId, "i20-travel");
  assert.equal(i20.fix.title, "Request a new travel signature");
  assert.match(i20.detail, /Jan 8, 2027: 4 days before you return/);
  // Ten business days before a Dec 19 flight is Dec 7, already past on Dec 8, so the fix is due today.
  assert.equal(addBusinessDays("2026-12-19", -10), "2026-12-07");
  assert.equal(i20.fix.by, TODAY);
});

test("a Vietnam passport expiring 2027-05-01 fails the six-month rule", () => {
  const r = run(docs({ passport: { country: "Vietnam", expires: "2027-05-01" } }));
  const passport = byId(r, "passport");
  assert.equal(passport.status, "fail");
  assert.notEqual(passport.source, SIX_MONTH_SOURCE);
  assert.equal(passport.source.status, "verified");
  assert.match(passport.detail, /six-month rule applies/);
  assert.match(passport.detail, /Jul 12, 2027/);
  assert.equal(passport.fix.title, "Renew your passport");
  assert.deepEqual(failing(r), ["i20", "passport", "visa"]);
  assert.equal(r.headline, "Fix 3 things before you fly");
  // The same passport would pass for an exempt country, which only needs it valid through the return date.
  assert.equal(byId(run(docs({ passport: { expires: "2027-05-01" } })), "passport").status, "pass");
});

test("country matching ignores case, spacing and common aliases", () => {
  assert.equal(byId(run(docs({ passport: { country: "  taiwan ", expires: "2027-05-01" } })), "passport").status, "pass");
  assert.equal(byId(run(docs({ passport: { country: "South Korea", expires: "2027-05-01" } })), "passport").status, "pass");
});

test("a 10-day Mexico trip with an expired visa passes through automatic visa revalidation", () => {
  const trip = { destination: "Mexico", depart: "2026-12-19", return: "2026-12-29" };
  const r = run(docs(), trip);
  const visa = byId(r, "visa");
  assert.equal(visa.status, "pass");
  assert.equal(visa.ruleId, "avr");
  assert.match(visa.detail, /automatic visa revalidation/);
  assert.equal(r.verdict, "go");
  assert.equal(byId(r, "i94").ruleId, "avr");
});

test("revalidation needs a valid I-20 signature and a trip under 30 days", () => {
  // Signature expires Jan 8, 2027; returning Jan 10 from Mexico breaks revalidation, and the fix is the signature.
  const late = run(docs(), { destination: "Mexico", depart: "2026-12-19", return: "2027-01-10" });
  assert.deepEqual(failing(late), ["i20", "visa"]);
  assert.match(byId(late, "visa").fix.title, /travel signature/);
  assert.equal(late.fixPlan.some((p) => /visa appointment/i.test(p.title)), false);

  // 30 days is not "under 30 days".
  const long = run(docs(VALID_SIG), { destination: "Canada", depart: "2026-12-19", return: "2027-01-18" });
  assert.equal(byId(long, "visa").status, "fail");
  assert.match(byId(long, "visa").fix.title, /^Book a visa appointment at a U\.S\. embassy or consulate$/);
  const short = run(docs(VALID_SIG), { destination: "Canada", depart: "2026-12-19", return: "2027-01-17" });
  assert.equal(byId(short, "visa").status, "pass");
});

test("the I-20 signature is valid 6 months instead of 12 when an EAD exists", () => {
  const trip = { destination: "Taiwan", depart: "2026-12-19", return: "2027-01-05" };
  const base = docs({ visa: { expires: "2028-06-30" }, i20: { travelSigned: "2026-06-20" } });
  assert.equal(byId(run(base, trip), "i20").status, "pass");
  const onOpt = { ...base, ead: { expires: "2027-12-01" } };
  assert.equal(byId(run(onOpt, trip), "i20").status, "fail");
});

test("a 6-month trip fails the five-month absence rule", () => {
  const r = run(docs(VALID), { destination: "Taiwan", depart: "2026-12-19", return: "2027-06-19" });
  const absence = byId(r, "absence");
  assert.equal(absence.status, "fail");
  assert.equal(absence.ruleId, "five-month-absence");
  assert.ok(absence.fix?.title);
  assert.equal(r.verdict, "no-go");
  // Exactly five calendar months is still allowed.
  const edge = run(docs({ ...VALID, i20: { travelSigned: "2026-11-02", programEnd: "2027-12-17" } }), { destination: "Taiwan", depart: "2026-12-19", return: "2027-05-19" });
  assert.equal(byId(edge, "absence").status, "pass");
});

test("returning after the program end date is a warning that cites the OPT rule", () => {
  const r = run(docs(VALID), { destination: "Taiwan", depart: "2027-05-01", return: "2027-05-20" }, "2027-04-01");
  const end = byId(r, "program-end");
  assert.equal(end.status, "warn");
  assert.equal(end.ruleId, "opt-window");
  assert.match(end.detail, /OPT/);
  assert.equal(r.verdict, "caution");
  assert.equal(r.headline, "Check 1 thing before you fly");
});

test("an all-valid trip is a go", () => {
  const r = run(docs(VALID));
  assert.equal(r.verdict, "go");
  assert.equal(r.headline, "Ready to travel");
  assert.ok(r.checks.every((c) => c.status === "pass"));
  assert.ok(r.checks.every((c) => c.fix === null));
  assert.equal(byId(r, "i94").status, "pass");
  assert.match(byId(r, "i94").detail, /D\/S/);
  assert.deepEqual(r.fixPlan.map((p) => p.title), ["Pack your re-entry documents"]);
});

test("every check has a label, a detail and a source", () => {
  for (const c of run(docs()).checks) {
    assert.ok(c.label && c.detail, `${c.id} has text`);
    assert.ok(c.source?.label && c.source?.url, `${c.id} has a source`);
    assert.ok(["pass", "warn", "fail"].includes(c.status));
  }
});

test("fix plan items are dated sensibly and shaped like timeline items", () => {
  const r = run(docs());
  assert.deepEqual(r.fixPlan.map((p) => [p.title, p.date]), [
    ["Request a new I-20 travel signature", "2026-12-08"],
    ["Book a visa appointment at AIT Taipei", "2026-12-12"],
    ["Pack your re-entry documents", "2026-12-18"],
  ]);
  const dates = r.fixPlan.map((p) => p.date);
  assert.deepEqual(dates, [...dates].sort());
  for (const p of r.fixPlan) {
    assert.match(p.date, ISO);
    assert.ok(p.date >= TODAY, `${p.id} is not in the past`);
    assert.ok(p.date <= "2026-12-19", `${p.id} is due before departure`);
    assert.ok(p.id.startsWith("trip-"));
    assert.equal(p.category, "immigration");
    assert.equal(p.origin, "travel");
    assert.ok(["critical", "high", "medium"].includes(p.severity));
    assert.ok(p.ruleId && p.source?.url && p.why);
    assert.ok(Array.isArray(p.steps) && p.steps.length > 0);
  }
  assert.equal(new Set(r.fixPlan.map((p) => p.id)).size, r.fixPlan.length);
  for (const c of r.checks.filter((c) => c.fix)) assert.ok(r.fixPlan.some((p) => p.date === c.fix.by), `${c.id} fix is in the plan`);
});

test("with enough notice the signature fix is due 10 business days before departure", () => {
  const r = run(docs(), { destination: "Taiwan", depart: "2026-12-19", return: "2027-01-12" }, "2026-11-20");
  assert.equal(byId(r, "i20").fix.by, "2026-12-07");
  assert.equal(addBusinessDays("2026-12-07", 10), "2026-12-21");
});

test("missing or reversed trip dates return an error instead of a verdict", () => {
  const noDates = run(docs(), { destination: "Taiwan", depart: "", return: "" });
  assert.ok(noDates.error);
  assert.deepEqual(noDates.checks, []);
  assert.deepEqual(noDates.fixPlan, []);
  const reversed = run(docs(), { destination: "Taiwan", depart: "2027-01-12", return: "2026-12-19" });
  assert.match(reversed.error, /before your departure/);
});

test("missing document dates warn instead of throwing", () => {
  const r = run({ trip: DOCUMENTS.trip });
  assert.equal(r.error, null);
  assert.equal(failing(r).length, 0);
  assert.equal(r.verdict, "caution");
  assert.ok(["passport", "visa", "i20", "i94"].every((id) => byId(r, id).status === "warn"));
});

test("the DSO email asks for the signature, gives the trip dates and never leaks a masked SEVIS ID", () => {
  const documents = docs();
  const { checks } = run(documents);
  const { subject, body } = draftDsoEmail({ persona: PERSONA, documents, trip: documents.trip, checks });
  assert.match(subject, /travel signature/i);
  assert.match(subject, /Dec 19, 2026 to Jan 12, 2027/);
  assert.match(body, /December 19, 2026/);
  assert.match(body, /January 12, 2027/);
  assert.match(body, /\[your SEVIS ID\]/);
  assert.equal(body.includes("•"), false);
  assert.match(body, /sign my I-20 for travel/);
  assert.match(body, /expire on January 8, 2027/);
  assert.match(body, /AIT Taipei/);
  assert.match(body, /Mei Lin/);
  assert.ok(body.length < 1400, "email stays short");
});

test("the DSO email uses a real SEVIS ID and asks for confirmation when nothing is wrong", () => {
  const documents = docs({ ...VALID, i20: { travelSigned: "2026-11-02", sevisId: "N0012345678" } });
  const { checks } = run(documents);
  const { subject, body } = draftDsoEmail({ persona: PERSONA, documents, trip: documents.trip, checks });
  assert.match(body, /N0012345678/);
  assert.match(body, /confirm that I do not need a new one/);
  assert.doesNotMatch(body, /I also wanted to mention/);
  assert.doesNotMatch(subject, /signature request/);
});

test("automatic revalidation needs an unexpired I-94 and excludes state-sponsor nationals", () => {
  const mexico = { destination: "Mexico", depart: "2026-12-19", return: "2026-12-29" };
  const base = structuredClone(DOCUMENTS);
  base.i20.travelSigned = "2026-12-01";
  const check = (docs) => travelCheck({ documents: docs, trip: mexico, today: "2026-12-08", programEnd: "2027-05-14" }).checks.find((c) => c.id === "visa");
  assert.equal(check(base).status, "pass", "AVR covers a 10-day Mexico trip");
  const syria = structuredClone(base);
  syria.passport.country = "Syria";
  assert.equal(check(syria).status, "fail", "AVR is not available to Syrian nationals");
  const oldI94 = structuredClone(base);
  oldI94.i94.admitUntil = "2026-12-01";
  assert.equal(check(oldI94).status, "fail", "AVR needs an unexpired I-94");
});
