import test from "node:test";
import assert from "node:assert/strict";

import { TASKS, TASK_NAMES, AI_SETTINGS, datesOk, dollarsOk } from "../web/engine/ai-tasks.js";

const TODAY = "2026-12-08";
const items = [
  { id: "a", title: "Get a new I-20 travel signature", date: "2026-12-08", severity: "critical" },
  { id: "b", title: "Golden Bear scholarship essay", date: "2026-12-11", severity: "high", amount: 5000 },
  { id: "c", title: "Private loan payment", date: "2026-12-15", severity: "high", amount: 412 },
];

test("datesOk accepts listed dates in any common form and rejects others", () => {
  assert.ok(datesOk("Due Dec 11 and December 15, then 2026-12-08.", ["2026-12-11", "2026-12-15", "2026-12-08"]));
  assert.ok(!datesOk("Due Dec 12.", ["2026-12-11"]));
  assert.ok(!datesOk("Due 2026-12-12.", ["2026-12-11"]));
  assert.ok(datesOk("No dates here.", []));
});

test("dollarsOk allows item amounts and their sums only", () => {
  assert.ok(dollarsOk("$5,000 and $412, $5,412 total", [5000, 412]));
  assert.ok(!dollarsOk("$9,999", [5000, 412]));
});

test("every task's offline answer passes its own validator", () => {
  const bodies = {
    brief: { today: TODAY, items, updates: [{ title: "Duration-of-status rule vacated", tag: "Appeal watch" }] },
    "watch-explain": { today: TODAY, update: { title: "Rule vacated", body: "A court vacated it.", why: "Your grace period depends on it.", date: "2026-11-16" }, profile: {}, items },
    "dso-email": { subject: "I-20 travel signature request", body: "Dear Advisor,\n\nMy SEVIS ID is [your SEVIS ID]. I travel Dec 19, 2026.\n\nThank you,\nMei" },
    whatif: { changes: [{ label: "Program end", from: "2027-05-14", to: "2027-08-14" }], rows: [{ kind: "moved", title: "OPT filing window opens", date: "2027-05-16", from: "2027-02-13" }], hours: 24 },
  };
  for (const name of TASK_NAMES) {
    const input = TASKS[name].parse(bodies[name]);
    assert.ok(input, `${name} parses`);
    const offline = TASKS[name].offline(input);
    const { value } = TASKS[name].sanitize(offline, input);
    assert.ok(value, `${name} offline answer passes its checks`);
  }
});

test("brief rejects an invented date or amount and unknown focus ids", () => {
  const input = TASKS.brief.parse({ today: TODAY, items, updates: [] });
  assert.ok(TASKS.brief.sanitize({ brief: "Finish the essay by Dec 11, then pay $412 by Dec 15.", focus: ["b", "c"] }, input).value);
  assert.equal(TASKS.brief.sanitize({ brief: "Finish the essay by Dec 20.", focus: ["b"] }, input).value, null);
  assert.equal(TASKS.brief.sanitize({ brief: "Pay $999 now.", focus: ["c"] }, input).value, null);
  assert.equal(TASKS.brief.sanitize({ brief: "Finish the essay by Dec 11.", focus: ["zzz"] }, input).value, null);
});

test("dso-email polish must keep every placeholder and date", () => {
  const input = TASKS["dso-email"].parse({ subject: "Signature request", body: "Hi,\n\nMy SEVIS ID is [your SEVIS ID]. I leave Dec 19, 2026 and return Jan 12, 2027.\n\nMei" });
  const good = { subject: "I-20 signature request", body: "Dear Advisor,\n\nMy SEVIS ID is [your SEVIS ID]. I will travel from Dec 19, 2026 to Jan 12, 2027.\n\nBest,\nMei" };
  assert.ok(TASKS["dso-email"].sanitize(good, input).value);
  assert.equal(TASKS["dso-email"].sanitize({ ...good, body: good.body.replace("[your SEVIS ID]", "N0012345678") }, input).value, null);
  assert.equal(TASKS["dso-email"].sanitize({ ...good, body: good.body.replace("Jan 12", "Jan 15") }, input).value, null);
});

test("what-if explanation may not invent hour limits", () => {
  const input = TASKS.whatif.parse({ changes: [], rows: [{ kind: "moved", title: "OPT window", date: "2027-05-16", from: "2027-02-13" }], hours: 24 });
  assert.ok(TASKS.whatif.sanitize({ explanation: "24 hours breaks the 20-hour limit. The OPT window moves from Feb 13 to May 16." }, input).value);
  assert.equal(TASKS.whatif.sanitize({ explanation: "You may work 40 hours a week." }, input).value, null);
});

test("parse rejects missing input instead of calling the model", () => {
  assert.equal(TASKS.brief.parse({ today: TODAY, items: [] }), null);
  assert.equal(TASKS["dso-email"].parse({ subject: "", body: "" }), null);
  assert.equal(TASKS.whatif.parse({}), null);
});

test("every AI feature has an effort level and an output cap", () => {
  assert.ok(AI_SETTINGS.length >= 7);
  for (const s of AI_SETTINGS) {
    assert.ok(["low", "medium", "high"].includes(s.effort), s.task);
    assert.ok(s.maxTokens >= 300 && s.timeoutMs >= 30_000, s.task);
  }
});

test("review round 1: date, dollar and hour formats the first validators missed are caught", async () => {
  const { hoursIn } = await import("../web/engine/ai-tasks.js");
  const allowed = ["2026-12-07", "2026-12-12"];
  for (const bad of ["12/20", "the 20th", "20 December", "Dec 12, 2027", "Dec. 20th", "December 20, 2026"]) assert.equal(datesOk(bad, allowed), false, bad);
  for (const good of ["Dec 12", "December 12th, 2026", "12 December", "12/12", "the 7th", "2026-12-07"]) assert.equal(datesOk(good, allowed), true, good);
  for (const bad of ["USD 9,999", "9,999 dollars", "US$9,999", "$9.9k"]) assert.equal(dollarsOk(bad, [412, 7650]), false, bad);
  assert.deepEqual(hoursIn("over the 30-hour limit, work 40 hrs, the forty hours rule"), [30, 40, 40]);
});

test("review round 1: the DSO polish accepts a faithful rewrite of a draft with ISO dates", () => {
  const draft = { subject: "Signature request", body: "Hi,\n\nI leave 2026-12-19 and return 2027-01-12. My SEVIS ID is [your SEVIS ID].\n\nMei" };
  const input = TASKS["dso-email"].parse(draft);
  assert.ok(TASKS["dso-email"].sanitize({ subject: "I-20 signature request", body: "Dear Advisor,\n\nI leave Dec 19, 2026 and return Jan 12, 2027. My SEVIS ID is [your SEVIS ID].\n\nMei" }, input).value);
  assert.equal(TASKS["dso-email"].sanitize({ subject: "x", body: draft.body.replace("2027-01-12", "2027-01-15") }, input).value, null);
});

test("review round 1: a polish that drops F-1 or a date is rejected", () => {
  const draft = { subject: "I-20 travel signature", body: "Hi,\n\nI am an F-1 student at UC Berkeley. I leave Dec 19 and return Jan 12.\n\nMei" };
  const input = TASKS["dso-email"].parse(draft);
  assert.equal(TASKS["dso-email"].sanitize({ subject: "Travel signature", body: "Dear Advisor,\n\nI am a senior Data Science student. I leave Dec 19 and return Jan 12.\n\nMei" }, input).value, null, "F-1 dropped");
  assert.equal(TASKS["dso-email"].sanitize({ subject: "I-20 travel signature", body: "Dear Advisor,\n\nI am an F-1 student at UC Berkeley leaving Dec 19.\n\nMei" }, input).value, null, "return date dropped");
  assert.ok(TASKS["dso-email"].sanitize({ subject: "I-20 travel signature request", body: "Dear Advisor,\n\nI'm an F-1 student at UC Berkeley. I fly out Dec 19 and return Jan 12.\n\nMei" }, input).value);
});

test("review round 2: a polish that changes a name, a country or the SEVIS ID is rejected", () => {
  const draft = { subject: "I-20 travel signature", body: "Hi,\n\nI am Mei Lin, an F-1 student from Taiwan at UC Berkeley. My SEVIS ID is N0012345678. I leave Dec 19 and return Jan 12.\n\nMei Lin" };
  const input = TASKS["dso-email"].parse(draft);
  const keep = (body) => TASKS["dso-email"].sanitize({ subject: "I-20 travel signature request", body }, input).value;
  assert.equal(keep(draft.body.replace("Taiwan", "China")), null);
  assert.equal(keep(draft.body.replace(/Mei Lin/g, "Jane Doe")), null);
  assert.equal(keep(draft.body.replace("N0012345678", "N0012345679")), null);
  assert.ok(keep("Dear Advisor,\n\nMy name is Mei Lin, an F-1 student from Taiwan at UC Berkeley (SEVIS ID N0012345678). I fly out Dec 19 and return Jan 12.\n\nBest,\nMei Lin"));
});

test("review round 3: What-if must not call a later date earlier; watch explain keeps OPT timing and proposal status", () => {
  const wi = TASKS.whatif.parse({ changes: [{ label: "Program end", from: "2027-05-14", to: "2027-12-18" }], rows: [{ kind: "moved", title: "OPT filing window opens", date: "2027-09-19", from: "2027-02-13" }], hours: 15 });
  assert.equal(TASKS.whatif.sanitize({ explanation: "Your OPT window moves earlier, from Feb 13, 2027 to Sep 19, 2027." }, wi).value, null);
  assert.ok(TASKS.whatif.sanitize({ explanation: "Your OPT window moves later, from Feb 13, 2027 to Sep 19, 2027." }, wi).value);
  assert.match(TASKS.whatif.prompt(wi), /Sep 19, 2027/);
  const we = TASKS["watch-explain"].parse({
    today: "2026-12-08",
    update: { title: "Optional Practical Training Fees", body: "DHS proposed new OPT fees: $70,000 for initial OPT and $30,000 for any later OPT. It is a proposal, not in effect.", tag: "Proposed rule", date: "2026-10-08" },
    profile: { programEnd: "2027-05-14" },
    items: [{ id: "opt", title: "OPT filing window opens", date: "2027-02-13" }],
  });
  assert.ok(we, "watch-explain input parses");
  const say = (explanation) => TASKS["watch-explain"].sanitize({ explanation, impact: "watch" }, we).value;
  assert.equal(say("When you file your I-765 after graduation, the fee would be $70,000."), null);
  assert.equal(say("The $70,000 fee is now in effect for your OPT."), null);
  assert.equal(say("If it takes effect before you file for OPT after your program ends May 14, that fee would apply."), null);
  assert.ok(say("If finalized, initial OPT would cost $70,000. You can file from Feb 13."));
});

test("review round 3b: the brief can't invent a legal status, watch explain catches 'file after May 14' and allows the update's own dates", () => {
  const b = TASKS.brief.parse({ today: "2026-12-08", items: [{ id: "a", title: "Report address", date: "2026-12-12", severity: "critical" }], updates: [{ title: "Duration-of-status rule vacated by federal court", tag: "Appeal watch" }] });
  assert.equal(TASKS.brief.sanitize({ brief: "Report your address by Dec 12. The D/S rule was vacated and is now on appeal.", focus: ["a"] }, b).value, null);
  assert.ok(TASKS.brief.sanitize({ brief: "Report your address by Dec 12. The Watcher is tracking the vacated D/S rule.", focus: ["a"] }, b).value);
  const we = TASKS["watch-explain"].parse({
    today: "2026-12-08",
    update: { title: "OPT Fees", body: "DHS proposed new OPT fees: $70,000 for initial OPT. The comment period closed Nov 9, 2026.", tag: "Proposed rule", date: "2026-10-08" },
    profile: { programEnd: "2027-05-14" },
    items: [{ id: "opt", title: "OPT filing window opens", date: "2027-02-13" }],
  });
  const say = (explanation) => TASKS["watch-explain"].sanitize({ explanation, impact: "watch" }, we).value;
  assert.equal(say("If finalized before you file Form I-765 after May 14, that fee would apply."), null);
  assert.ok(say("Comments closed Nov 9. If finalized, initial OPT would cost $70,000; you can file from Feb 13."));
});

test("watch-explain accepts the OPT window dates the prompt tells the model to use", () => {
  const input = TASKS["watch-explain"].parse({
    today: "2026-12-08",
    update: {
      title: "Federal Register: Optional Practical Training Fees",
      tag: "Proposed rule",
      body: "DHS proposed new OPT fees: $70,000 for initial OPT and $30,000 for any later OPT. It is a proposal, not in effect. The comment period closed Nov 9, 2026.",
      date: "2026-10-08",
    },
    profile: { programEnd: "2027-05-14" },
    items: [],
  });
  // The live reply MiniMax-M4 gave on Dec 7: correct, and it was wrongly rejected because Jul 13 was not allowed.
  const raw = {
    explanation:
      "The proposed OPT fee is not in effect today. If finalized before you apply for OPT (Feb 13-July 13), you would pay $70,000 for initial OPT. The comment period closed Nov 9, so DHS could finalize it anytime.",
    impact: "watch",
    related: [],
  };
  assert.ok(TASKS["watch-explain"].sanitize(raw, input).value, "window dates are allowed");
  const invented = { ...raw, explanation: raw.explanation.replace("July 13", "Aug 30") };
  assert.equal(TASKS["watch-explain"].sanitize(invented, input).value, null, "other dates are still rejected");
});

test("watch-explain timing check: window start is fine, filing after graduation is not", () => {
  const input = TASKS["watch-explain"].parse({
    today: "2026-12-08",
    update: { title: "Federal Register: Optional Practical Training Fees", tag: "Proposed rule", body: "DHS proposed new OPT fees: $70,000 for initial OPT. It is a proposal, not in effect.", date: "2026-10-08" },
    profile: { programEnd: "2027-05-14" },
    items: [],
  });
  const ok = (explanation) => Boolean(TASKS["watch-explain"].sanitize({ explanation, impact: "watch", related: [] }, input).value);
  assert.ok(ok("You can apply after Feb 13 and before graduation; it would cost $70,000 if finalized."), "after the window opens");
  assert.ok(ok("You can file from Feb 13 until Jul 13, 2027, so file early."), "quoting the window end is fine");
  assert.ok(!ok("File on Jul 13, 2027."), "a filing date after graduation");
  assert.ok(!ok("Wait and file Jul 13."), "waiting to file after graduation");
  assert.ok(!ok("File once you have graduated."), "once you graduate");
  assert.ok(!ok("File in June, once you graduate."), "a month after graduation");
});

test("datesIn does not read a form number like I-20 as a day", () => {
  assert.ok(datesOk("Your I-20 May 14 end date", ["2027-05-14"]), "I-20 is not May 20");
});

test("watch-explain offline: a personal answer, not the card's own line", () => {
  const T = TASKS["watch-explain"];
  const items = [{ id: "opt-window", title: "OPT filing window opens", date: "2027-02-13" }];
  const profile = { programEnd: "2027-05-14" };
  const fees = T.offline({ update: { title: "Optional Practical Training Fees", body: "DHS proposed new OPT fees", tag: "Proposed rule", why: "card line" }, profile, items });
  assert.notEqual(fees.explanation, "card line");
  assert.match(fees.explanation, /not in effect/);
  assert.match(fees.explanation, /Feb 13 to Jul 13/);
  assert.deepEqual(fees.related, ["opt-window"]);
  const ds = T.offline({ update: { title: "Duration-of-status rule vacated by federal court", body: "", tag: "Appeal watch", why: "card line" }, profile, items });
  assert.notEqual(ds.explanation, "card line");
  assert.match(ds.explanation, /May 14/);
  // An update Anchor has no rule for keeps the card's explanation.
  assert.equal(T.offline({ update: { title: "Other", body: "", tag: "", why: "card line" }, profile, items }).explanation, "card line");
});
