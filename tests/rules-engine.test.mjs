import test from "node:test";
import assert from "node:assert/strict";

import {
  addMonths,
  deriveDeadlines,
  statusShield,
  tripAfterProgramEnd,
} from "../web/engine/rules-engine.js";
import { PERSONA } from "../web/data/persona.js";

const TODAY = "2026-12-04";
const PROFILE = { ...PERSONA, moveDate: "2026-12-02", plannedReturn: "2027-01-12" };

const derived = deriveDeadlines(PROFILE, TODAY);
const findItem = (id) => derived.find((item) => item.id === id);

test("OPT window opens 90 days before and closes 60 days after program end", () => {
  assert.equal(PROFILE.programEnd, "2027-05-14");
  assert.equal(findItem("rule-opt-open")?.date, "2027-02-13");
  assert.equal(findItem("rule-opt-close")?.date, "2027-07-13");
});

test("address update is due 10 days after the move", () => {
  assert.equal(findItem("rule-address")?.date, "2026-12-12");
});

test("I-20 travel signature item turns critical when the return is after the signature expiry", () => {
  // Signature signed 2026-01-08 is valid for 12 months (not on OPT) -> expires 2027-01-08.
  assert.equal(addMonths(PERSONA.i20TravelSigned, 12), "2027-01-08");
  assert.ok(PROFILE.plannedReturn > "2027-01-08", "return date is after expiry");

  const item = findItem("rule-travel-sig");
  assert.ok(item, "travel signature item should be derived");
  assert.equal(item.severity, "critical");
  assert.match(item.title, /new I-20 travel signature/i);

  // Control: a return before expiry keeps the default non-critical severity.
  const early = deriveDeadlines({ ...PROFILE, plannedReturn: "2027-01-07" }, TODAY);
  assert.notEqual(early.find((i) => i.id === "rule-travel-sig")?.severity, "critical");
});

test("the demo profile has no internship until the offer email arrives", () => {
  assert.equal(PROFILE.internshipStart, undefined);
  assert.equal(findItem("rule-internship-opt"), undefined, "the OPT-not-CPT card comes from the offer email, not the profile");
  assert.equal(findItem("rule-cpt"), undefined);
});

test("an internship that starts after the program ends needs OPT, not CPT", () => {
  const withOffer = deriveDeadlines({ ...PROFILE, internshipStart: "2027-05-26" }, TODAY);
  const findOffer = (id) => withOffer.find((item) => item.id === id);
  assert.ok("2027-05-26" > PROFILE.programEnd);
  assert.equal(findOffer("rule-cpt"), undefined, "no CPT item for a job after graduation");
  const opt = findOffer("rule-internship-opt");
  assert.equal(opt?.ruleId, "cpt-timing");
  assert.equal(opt?.date, "2027-02-13", "file when the OPT window opens, 90 days before the program end");
  assert.match(opt.title, /OPT, not CPT/);
});

test("CPT authorization is due 30 days before an internship during the program", () => {
  const during = deriveDeadlines({ ...PROFILE, internshipStart: "2027-03-01" }, TODAY);
  assert.equal(during.find((i) => i.id === "rule-cpt")?.date, "2027-01-30");
  assert.equal(during.find((i) => i.id === "rule-internship-opt"), undefined);
});

test("on-campus hours above 20 create a critical item", () => {
  const over = deriveDeadlines({ ...PROFILE, onCampusHours: 25 }, TODAY);
  const hours = over.find((i) => i.id === "rule-hours");
  assert.ok(hours, "hours item should be derived above 20h");
  assert.equal(hours.severity, "critical");

  // Exactly 20 is allowed, so no item should be produced.
  const atLimit = deriveDeadlines({ ...PROFILE, onCampusHours: 20 }, TODAY);
  assert.equal(atLimit.some((i) => i.id === "rule-hours"), false);
});

test("addMonths clamps to the last day of the target month", () => {
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
});

test("statusShield scores 0-100 and drops when an overdue critical item is added", () => {
  const base = statusShield(derived, TODAY);
  assert.ok(
    base.score >= 0 && base.score <= 100,
    `base score ${base.score} should be within 0..100`
  );

  const overdue = {
    id: "test-overdue",
    title: "Overdue critical item",
    date: "2026-12-01",
    severity: "critical",
  };
  const lowered = statusShield([...derived, overdue], TODAY);
  assert.ok(
    lowered.score < base.score,
    `score should drop: ${lowered.score} < ${base.score}`
  );
  assert.ok(lowered.score >= 0 && lowered.score <= 100);
});

test("Form 8843: April 15 with U.S. wages, June 15 without, each rolling to next year once it passes", () => {
  const tax = (hasUSWages, today) => deriveDeadlines({ ...PROFILE, hasUSWages }, today).find((i) => i.id === "rule-8843");
  assert.equal(PERSONA.hasUSWages, true, "Mei works on campus, so the demo uses the April date");
  assert.equal(tax(true, TODAY).date, "2027-04-15");
  assert.equal(tax(true, TODAY).title, "Form 8843 + 1040-NR (tax year 2026)");
  assert.equal(tax(true, "2027-04-15").date, "2027-04-15");
  assert.equal(tax(true, "2027-04-16").date, "2028-04-15");
  assert.equal(tax(true, "2027-04-16").title, "Form 8843 + 1040-NR (tax year 2027)");

  const none = tax(false, TODAY);
  assert.equal(none.date, "2027-06-15");
  assert.equal(none.title, "Form 8843 (tax year 2026)");
  assert.match(none.why, /June 15/);
  assert.equal(tax(false, "2027-04-16").date, "2027-06-15", "no wages: still due this June after April 15");
  assert.equal(tax(false, "2027-06-16").date, "2028-06-15");
  // Unknown wages keep the earlier April date.
  assert.equal(tax(undefined, TODAY).date, "2027-04-15");
});

test("tripAfterProgramEnd: warns only when the trip comes back after the program ends", () => {
  assert.equal(tripAfterProgramEnd({ programEnd: "2027-05-14", tripReturn: "2027-01-12" }), false);
  assert.equal(tripAfterProgramEnd({ programEnd: "2027-01-12", tripReturn: "2027-01-12" }), false, "same day is not after");
  assert.equal(tripAfterProgramEnd({ programEnd: "2027-01-11", tripReturn: "2027-01-12" }), true);
  assert.equal(tripAfterProgramEnd({ programEnd: "2026-12-01", tripReturn: "2027-01-12" }), true);
  assert.equal(tripAfterProgramEnd({ programEnd: "", tripReturn: "2027-01-12" }), false);
  assert.equal(tripAfterProgramEnd({ programEnd: "2027-01-11" }), false);
  assert.equal(tripAfterProgramEnd({}), false);
});
