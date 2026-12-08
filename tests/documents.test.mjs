import test from "node:test";
import assert from "node:assert/strict";

import { documentStatus, documentItems, travelReadiness, countdown, longDate, isValidISO, passportReminders } from "../web/engine/documents.js";
import { addDays, addMonths } from "../web/engine/rules-engine.js";
import { travelCheck } from "../web/engine/travel.js";
import { DOCUMENTS, DEMO_TODAY } from "../web/data/persona.js";
import { RULE_BY_ID, SIX_MONTH_SOURCE } from "../web/data/rules.js";

const TODAY = "2026-12-08";

const docsWith = (patch) => ({ ...structuredClone(DOCUMENTS), ...patch });
const statusOf = (docs, key, today = TODAY) => documentStatus(docs, today).find((s) => s.key === key);

test("demo clock matches the date these tests are written for", () => {
  assert.equal(DEMO_TODAY, TODAY);
});

test("documentStatus always returns the five documents in order with the full shape", () => {
  const all = documentStatus(DOCUMENTS, TODAY);
  assert.deepEqual(all.map((s) => s.key), ["passport", "visa", "i20", "i94", "ead"]);
  for (const s of all) {
    assert.ok(["ok", "warn", "bad", "none"].includes(s.status), `${s.key} status`);
    assert.ok(s.title && s.headline && s.detail, `${s.key} has title, headline and detail`);
    assert.ok(s.pctLeft >= 0 && s.pctLeft <= 1, `${s.key} pctLeft is 0-1`);
    assert.ok(s.source?.label, `${s.key} cites a source`);
    assert.ok("daysLeft" in s && "ruleId" in s);
  }
});

test("demo documents: passport ok, visa blocks the Taiwan trip, I-20 needs a signature, I-94 ok, no EAD", () => {
  const byKey = Object.fromEntries(documentStatus(DOCUMENTS, TODAY).map((s) => [s.key, s]));
  assert.equal(byKey.passport.status, "ok");
  assert.equal(byKey.passport.daysLeft, 163);
  assert.equal(byKey.visa.status, "bad");
  assert.equal(byKey.visa.daysLeft, -8);
  assert.equal(byKey.visa.pctLeft, 0);
  assert.equal(byKey.i20.status, "warn");
  assert.equal(byKey.i94.status, "ok");
  assert.equal(byKey.ead.status, "none");
});

test("passport with 5 months left: exempt country (Taiwan) only needs validity through re-entry", () => {
  const expires = addMonths(TODAY, 5);
  const s = statusOf(docsWith({ trip: null, passport: { ...DOCUMENTS.passport, country: "Taiwan", expires } }), "passport");
  assert.equal(s.status, "ok");
  assert.match(s.detail, /only needs to be valid through the day you re-enter/);
  assert.equal(s.ruleId, "passport-validity");
  assert.deepEqual(s.source, SIX_MONTH_SOURCE);
});

test("passport with 5 months left: non-exempt country (Vietnam) is a warning under the six-month rule", () => {
  const expires = addMonths(TODAY, 5);
  const s = statusOf(docsWith({ trip: null, passport: { ...DOCUMENTS.passport, country: "Vietnam", expires } }), "passport");
  assert.equal(s.status, "warn");
  assert.match(s.detail, /six months/);
  assert.deepEqual(s.source, RULE_BY_ID["passport-validity"].source);
});

test("passport: six-month rule is measured from the trip's return, and expired is bad", () => {
  // Valid 7 months from today, but under 6 months after the Jan 12 return.
  const vietnam = (expires) => docsWith({ passport: { ...DOCUMENTS.passport, country: "Vietnam", expires } });
  assert.equal(statusOf(vietnam(addMonths(TODAY, 7)), "passport").status, "warn");
  assert.equal(statusOf(vietnam(addMonths(DOCUMENTS.trip.return, 6)), "passport").status, "ok");
  assert.equal(statusOf(vietnam(addDays(TODAY, -1)), "passport").status, "bad");
  // Exempt, but it runs out mid-trip.
  const taiwanMidTrip = docsWith({ passport: { ...DOCUMENTS.passport, expires: "2027-01-05" } });
  assert.equal(statusOf(taiwanMidTrip, "passport").status, "bad");
});

test("expired visa without a trip is a warning with the exact plain-English meaning", () => {
  const s = statusOf(docsWith({ trip: null }), "visa");
  assert.equal(s.status, "warn");
  assert.equal(s.detail, "Expired, and that's OK while you stay in the U.S. You need a new visa to come back from a trip home.");
  assert.equal(s.ruleId, "visa-stamp");
  assert.deepEqual(s.source, RULE_BY_ID["visa-stamp"].source);
});

test("expired visa with a trip home is bad and names the consulate", () => {
  const s = statusOf(DOCUMENTS, "visa");
  assert.equal(s.status, "bad");
  assert.equal(s.ruleId, "visa-stamp");
  assert.match(s.detail, /Taiwan/);
  assert.match(s.detail, /AIT Taipei/);
});

test("expired visa with a 10-day Mexico trip is covered by automatic revalidation", () => {
  const trip = { destination: "Mexico", depart: "2026-12-19", return: "2026-12-29" };
  const s = statusOf(docsWith({ trip }), "visa");
  assert.equal(s.status, "warn");
  assert.equal(s.ruleId, "avr");
  assert.match(s.detail, /10 days/);
  assert.equal(documentItems(docsWith({ trip }), TODAY).some((i) => i.id === "doc-visa-appointment"), false);
});

test("automatic revalidation does not cover 30 days or more, and a finished trip no longer counts", () => {
  const longMexico = { destination: "mexico", depart: "2026-12-19", return: "2027-01-18" };
  assert.equal(statusOf(docsWith({ trip: longMexico }), "visa").status, "bad");
  const pastTrip = { destination: "Taiwan", depart: "2026-11-01", return: "2026-11-20" };
  assert.equal(statusOf(docsWith({ trip: pastTrip }), "visa").status, "warn");
});

test("a visa that is valid today but expires before the return date is bad; a valid one is ok", () => {
  const soon = docsWith({ visa: { ...DOCUMENTS.visa, expires: "2027-01-02" } });
  assert.equal(statusOf(soon, "visa").status, "bad");
  const fine = docsWith({ visa: { ...DOCUMENTS.visa, expires: "2028-06-30" } });
  assert.equal(statusOf(fine, "visa").status, "ok");
});

test("I-20 travel signature that expires before the trip's return is a warning", () => {
  const s = statusOf(DOCUMENTS, "i20");
  assert.equal(s.expires, "2027-01-08");
  assert.equal(s.daysLeft, 31);
  assert.equal(s.status, "warn");
  assert.match(s.detail, /4 days after it expires/);
  assert.equal(s.ruleId, "i20-travel");
  assert.deepEqual(s.cites.map((c) => c.ruleId), ["i20-travel", "opt-window"]);
  assert.deepEqual(s.facts, [
    { label: "Program ends", date: "2027-05-14" },
    { label: "OPT filing window opens", date: "2027-02-13", ruleId: "opt-window" },
  ]);
});

test("I-20 signature: fresh is ok, within 60 days warns, expired is bad, and OPT cuts validity to 6 months", () => {
  const signed = (travelSigned, extra = {}) => docsWith({ trip: null, i20: { ...DOCUMENTS.i20, travelSigned }, ...extra });
  assert.equal(statusOf(signed("2026-11-01"), "i20").status, "ok");
  assert.equal(statusOf(signed("2026-01-08"), "i20").status, "warn");
  assert.equal(statusOf(signed("2025-12-01"), "i20").status, "bad");

  const ead = { category: "Post-completion OPT (c)(3)(B)", start: "2026-07-01", end: "2027-06-30", unemploymentDaysUsed: 0 };
  const onOpt = statusOf(signed("2026-09-01", { ead }), "i20");
  assert.equal(onOpt.expires, "2027-03-01");
  assert.match(onOpt.detail, /6 months/);
});

test("My Documents and Travel check agree: a trip back Jan 5 is covered by the signature that runs to Jan 8", () => {
  const docs = docsWith({ trip: { ...DOCUMENTS.trip, return: "2027-01-05" } });
  const check = travelCheck({ documents: docs, trip: docs.trip, today: TODAY, programEnd: docs.i20.programEnd });
  assert.equal(check.checks.find((c) => c.id === "i20").status, "pass");
  assert.deepEqual([check.summary.passed, check.summary.toFix], [5, 1]);

  const i20 = statusOf(docs, "i20");
  assert.equal(i20.status, "ok");
  assert.equal(i20.expires, "2027-01-08");
  assert.match(i20.detail, /covers your return on Jan 5, 2027/);
  const r = travelReadiness(documentStatus(docs, TODAY));
  assert.deepEqual([r.ready, r.total], [3, 4], "only the visa still blocks the trip, as in Travel check");
});

test("I-20: a trip longer than five months is flagged", () => {
  const trip = { destination: "Taiwan", depart: "2026-12-19", return: "2027-06-01" };
  const s = statusOf(docsWith({ trip, i20: { ...DOCUMENTS.i20, travelSigned: "2026-12-01" } }), "i20");
  assert.equal(s.status, "warn");
  assert.ok(s.cites.some((c) => c.ruleId === "five-month-absence"));
});

test("I-94 marked D/S is ok, explains the vacated rule and links to the Watcher", () => {
  const s = statusOf(DOCUMENTS, "i94");
  assert.equal(s.status, "ok");
  assert.equal(s.headline, "Duration of status");
  assert.match(s.detail, /vacated the fixed-date admission rule on Nov 16, 2026/);
  assert.match(s.detail, /appeal watch/);
  assert.equal(s.link.href, "#watch");
  assert.equal(s.daysLeft, null);
  assert.equal(s.pctLeft, 1);
});

test("I-94 with a real date counts down like the other documents", () => {
  const withDate = (admitUntil) => statusOf(docsWith({ i94: { ...DOCUMENTS.i94, admitUntil } }), "i94");
  assert.equal(withDate("2027-12-08").status, "ok");
  assert.equal(withDate("2027-12-08").daysLeft, 365);
  assert.equal(withDate("2027-01-15").status, "warn");
  assert.equal(withDate("2026-12-01").status, "bad");
});

test("no EAD: status none with the OPT filing window date", () => {
  const s = statusOf(DOCUMENTS, "ead");
  assert.equal(s.status, "none");
  assert.equal(s.detail, "No OPT card yet. Your OPT filing window opens Feb 13, 2027.");
  assert.equal(s.opens, "2027-02-13");
  assert.equal(s.ruleId, "opt-window");
});

test("EAD unemployment thresholds: ok below 60, warn at 60, bad at 90", () => {
  const ead = (unemploymentDaysUsed, extra = {}) =>
    statusOf(docsWith({ ead: { category: "Post-completion OPT (c)(3)(B)", start: "2026-07-01", end: "2027-06-30", unemploymentDaysUsed, ...extra } }), "ead");
  assert.equal(ead(59).status, "ok");
  assert.equal(ead(60).status, "warn");
  assert.equal(ead(89).status, "warn");
  assert.equal(ead(90).status, "bad");
  assert.equal(ead(0).ruleId, "opt-unemployment");
  assert.equal(ead(0).daysLeft, 204);
  assert.deepEqual(ead(60).unemployment, { used: 60, limit: 90, left: 30 });
  // STEM OPT gets 150 days under the same rule.
  assert.equal(ead(100, { category: "STEM OPT extension (c)(3)(C)" }).status, "ok");
  assert.equal(ead(150, { category: "STEM OPT extension (c)(3)(C)" }).status, "bad");
  // An expired card is bad regardless of unemployment.
  assert.equal(ead(0, { end: "2026-12-01" }).status, "bad");
});

test("documentItems for the demo documents: passport renewal and visa appointment only", () => {
  const items = documentItems(DOCUMENTS, TODAY);
  assert.deepEqual(items.map((i) => i.id), ["doc-passport-renew", "doc-visa-appointment"]);

  const [passport, visa] = items;
  assert.equal(passport.title, "Renew passport");
  assert.equal(passport.date, "2027-01-07", "six months ahead already passed, so a month out");
  assert.equal(passport.severity, "high");
  assert.equal(passport.ruleId, "passport-validity");

  assert.equal(visa.title, "Book a visa appointment before your trip");
  // A week before the Dec 19 departure, the same due date Travel check uses.
  assert.equal(visa.date, "2026-12-12");
  assert.equal(visa.severity, "critical");
  assert.equal(visa.ruleId, "visa-stamp");
  assert.ok(visa.steps.some((s) => s.includes("AIT Taipei")));

  for (const it of items) {
    assert.ok(it.id.startsWith("doc-"));
    assert.equal(it.category, "immigration");
    assert.equal(it.origin, "documents");
    assert.ok(isValidISO(it.date));
    assert.ok(it.why && it.steps.length && it.source?.label);
  }
  assert.equal(items.some((i) => /signature/i.test(i.title)), false, "I-20 signature item belongs to the rules engine");
});

test("documentItems: visa appointment is a week before departure", () => {
  const trip = { destination: "Taiwan", depart: "2027-03-20", return: "2027-04-02" };
  const visa = documentItems(docsWith({ trip }), TODAY).find((i) => i.id === "doc-visa-appointment");
  assert.equal(visa.date, "2027-03-13");
});

test("documentItems: passport renewal only appears within 2 years of expiry", () => {
  const far = docsWith({ passport: { ...DOCUMENTS.passport, expires: "2030-01-01" } });
  assert.equal(documentItems(far, TODAY).some((i) => i.id === "doc-passport-renew"), false);
});

test("documentItems: EAD end and unemployment limit when an EAD exists", () => {
  const ead = { category: "Post-completion OPT (c)(3)(B)", start: "2026-07-01", end: "2027-06-30", unemploymentDaysUsed: 70 };
  const items = documentItems(docsWith({ ead }), TODAY);
  const end = items.find((i) => i.id === "doc-ead-end");
  const limit = items.find((i) => i.id === "doc-ead-unemployment");
  assert.equal(end.date, "2027-06-30");
  assert.equal(limit.date, addDays(TODAY, 20));
  assert.equal(limit.title, "OPT unemployment limit: 20 days left");
  assert.equal(limit.ruleId, "opt-unemployment");
  assert.equal(limit.severity, "critical");
});

test("travelReadiness counts held documents and finds the next expiry", () => {
  const r = travelReadiness(documentStatus(DOCUMENTS, TODAY));
  assert.equal(r.ready, 2);
  assert.equal(r.total, 4);
  assert.deepEqual(r.notNeeded, ["ead"]);
  assert.equal(r.worst, "bad");
  assert.equal(r.nextExpiry.key, "i20");
  assert.equal(r.nextExpiry.date, "2027-01-08");
});

test("countdown and longDate read like a person wrote them", () => {
  assert.equal(countdown("2028-03-14", TODAY).text, "expires in 1 yr 3 mo");
  assert.equal(countdown("2026-11-30", TODAY).text, "expired 8 days ago");
  assert.equal(countdown("2027-01-08", TODAY).text, "expires in 31 days");
  assert.equal(countdown("2027-05-14", TODAY).text, "expires in 5 mo 6 days");
  assert.equal(countdown(TODAY, TODAY).text, "expires today");
  assert.equal(countdown("2030-03-08", TODAY).text, "expires in 3 yr 3 mo");
  assert.equal(countdown("not a date", TODAY), null);
  assert.equal(longDate("2028-03-14"), "Mar 14, 2028");
  assert.equal(isValidISO("2026-02-30"), false);
});

test("malformed stored documents never throw", () => {
  for (const docs of [null, {}, { passport: {}, visa: { expires: "soon" }, i20: null, i94: {}, ead: {}, trip: { depart: "x" } }]) {
    const all = documentStatus(docs, TODAY);
    assert.equal(all.length, 5);
    assert.ok(Array.isArray(documentItems(docs, TODAY)));
    assert.ok(travelReadiness(all).total >= 0);
  }
});

test("passport reminders: 12, 9 and 6 months before expiry, with passed ones marked", () => {
  const r = passportReminders(DOCUMENTS, TODAY);
  assert.deepEqual(r.reminders.map((x) => [x.months, x.date, x.passed]), [
    [12, "2026-05-20", true],
    [9, "2026-08-20", true],
    [6, "2026-11-20", true],
  ]);
  // All three passed, so the renew-by date is the one the timeline's "Renew passport" item uses.
  const renew = documentItems(DOCUMENTS, TODAY).find((i) => i.id === "doc-passport-renew");
  assert.equal(r.renewBy, renew.date);
  assert.equal(r.renewBy, "2027-01-07");

  const later = passportReminders(docsWith({ passport: { ...DOCUMENTS.passport, expires: "2028-03-01" } }), TODAY);
  assert.deepEqual(later.reminders.map((x) => x.passed), [false, false, false]);
  assert.equal(later.renewBy, "2027-09-01", "six months ahead is the renew-by date while it is still ahead");
  assert.equal(passportReminders(docsWith({ passport: { ...DOCUMENTS.passport, expires: "" } }), TODAY), null);
  assert.equal(passportReminders({}, TODAY), null);
});

test("passport reminders agree with the card: the six-month reminder has passed exactly when the card says renew soon", () => {
  for (const country of ["Taiwan", "Vietnam"]) {
    for (let i = 0; i < 400; i += 3) {
      const expires = addDays("2027-03-01", i);
      // No trip, so the card's status depends only on the expiry.
      const docs = { ...structuredClone(DOCUMENTS), trip: null, passport: { ...DOCUMENTS.passport, country, expires } };
      const s = statusOf(docs, "passport");
      const soon = country === "Taiwan" ? /start the renewal soon/.test(s.detail) : s.status === "warn";
      const six = passportReminders(docs, TODAY).reminders.find((x) => x.months === 6);
      assert.equal(six.passed, soon, `${country} ${expires}: six-month reminder passed=${six.passed}, card soon=${soon}`);
    }
  }
});
