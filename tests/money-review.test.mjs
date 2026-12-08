import test from "node:test";
import assert from "node:assert/strict";

import { SEED_ITEMS } from "../web/data/persona.js";
import { moneyItems, reviewOffline, sanitizeMoneyResult, buildMoneyPrompt, moneySplit } from "../web/engine/money-review.js";

const TODAY = "2026-12-08";

test("moneyItems keeps only open money and scholarship items, soonest first", () => {
  const list = moneyItems(SEED_ITEMS, TODAY);
  assert.ok(list.length >= 5);
  assert.ok(list.every((it) => it.category === "money" || it.category === "scholarship"));
  assert.deepEqual(list.map((it) => it.date), [...list.map((it) => it.date)].sort());
});

test("offline plan puts the loan with autopay off first and names real items", () => {
  const plan = reviewOffline(SEED_ITEMS, TODAY);
  assert.equal(plan.actions[0].itemId, "seed-loan");
  assert.match(plan.actions[0].action, /autopay/i);
  const ids = new Set(moneyItems(SEED_ITEMS, TODAY).map((it) => it.id));
  assert.ok(plan.actions.length > 0 && plan.actions.length <= 4);
  assert.ok(plan.actions.every((a) => ids.has(a.itemId)));
  assert.match(plan.summary, /\$8,062 in payments/); // $412 loan + $7,650 tuition, both within 30 days
});

test("offline plan says so when there is nothing to review", () => {
  assert.deepEqual(reviewOffline([], TODAY).actions, []);
});

test("sanitize drops unknown items, duplicates and invented dollar figures", () => {
  const items = moneyItems(SEED_ITEMS, TODAY);
  const clean = sanitizeMoneyResult(
    {
      summary: "You owe $8,062 soon.",
      actions: [
        { itemId: "seed-loan", action: "Pay $412 by Dec 15", why: "Autopay is off." },
        { itemId: "seed-loan", action: "Duplicate", why: "" },
        { itemId: "made-up", action: "Apply for a $9,999 grant", why: "" },
        { itemId: "seed-tuition", action: "Wire $9,999 now", why: "" },
      ],
    },
    items,
  );
  assert.equal(clean.summary, "You owe $8,062 soon.");
  assert.deepEqual(clean.actions.map((a) => a.itemId), ["seed-loan"]);
  assert.equal(sanitizeMoneyResult({ summary: "You owe $123,456.", actions: [] }, items).summary, "");
});

test("the live prompt lists every item id and asks for strict JSON", () => {
  const items = moneyItems(SEED_ITEMS, TODAY);
  const prompt = buildMoneyPrompt(items, TODAY);
  for (const it of items) assert.ok(prompt.includes(it.id));
  assert.match(prompt, /STRICT JSON/);
});

test("an action that reads 'Autopay off' as on is replaced with the rule-based one", () => {
  const items = moneyItems(SEED_ITEMS, TODAY);
  const clean = sanitizeMoneyResult(
    {
      summary: "Confirm your $412 loan autopay fires Dec 15.",
      actions: [{ itemId: "seed-loan", action: "Confirm autopay is active and will send the $412 payment", why: "If autopay fails, late fees follow." }],
    },
    items,
    TODAY,
  );
  assert.equal(clean.summary, "");
  assert.equal(clean.actions[0].itemId, "seed-loan");
  assert.match(clean.actions[0].action, /Turn on autopay or pay \$412 by Dec 15/);
  const ok = sanitizeMoneyResult({ summary: "Turn on autopay.", actions: [{ itemId: "seed-loan", action: "Turn on autopay now", why: "It is off." }] }, items, TODAY);
  assert.equal(ok.actions[0].action, "Turn on autopay now");
});

test("review round 1: every 'autopay is fine' wording on an Autopay-off loan is replaced, and invented dates are dropped", () => {
  const items = moneyItems(SEED_ITEMS, TODAY);
  for (const action of ["Autopay is set up, no action needed", "Autopay is on, no need to pay manually", "Your auto-pay covers it; nothing to do", "Relax, the automatic payment handles it"]) {
    const r = sanitizeMoneyResult({ summary: "", actions: [{ itemId: "seed-loan", action, why: "" }] }, items, TODAY);
    assert.match(r.actions[0].action, /Turn on autopay or pay \$412 by Dec 15/, action);
    assert.equal(r.corrections, 1);
  }
  const ok = sanitizeMoneyResult({ summary: "", actions: [{ itemId: "seed-loan", action: "Make a manual payment of $412 by Dec 15", why: "" }] }, items, TODAY);
  assert.equal(ok.actions[0].action, "Make a manual payment of $412 by Dec 15");
  const late = sanitizeMoneyResult({ summary: "Pay by Mar 3.", actions: [{ itemId: "seed-loan", action: "Pay $412 by Jan 30", why: "" }] }, items, TODAY);
  assert.equal(late.actions.length, 0);
  assert.equal(late.summary, "");
  assert.equal(late.corrections, 2);
});

test("review round 2: 'autopay will pay it' and 'you are set' on an Autopay-off loan are replaced", () => {
  const items = moneyItems(SEED_ITEMS, TODAY);
  for (const action of ["Autopay will pay $412 by Dec 15", "Automatic payments will cover the $412 by Dec 15"]) {
    const r = sanitizeMoneyResult({ summary: "", actions: [{ itemId: "seed-loan", action, why: "" }] }, items, TODAY);
    assert.match(r.actions[0].action, /Turn on autopay or pay \$412 by Dec 15/, action);
  }
  const s = sanitizeMoneyResult({ summary: "Your loan is handled, so you are set.", actions: [] }, items, TODAY);
  assert.equal(s.summary, "");
});

test("review round 2: an honest amount past the twelfth item is still accepted", () => {
  const many = Array.from({ length: 14 }, (_, i) => ({ id: `b${i}`, title: `Bill ${i}`, date: "2026-12-20", category: "money", amount: 100 + i }));
  const r = sanitizeMoneyResult({ summary: "", actions: [{ itemId: "b13", action: "Pay $113 by Dec 20", why: "" }] }, many, TODAY);
  assert.equal(r.actions.length, 1);
});

test("money check: 'do nothing' about an autopay-off loan is caught, 'autopay is not on' is a correct fix", () => {
  const items = moneyItems(SEED_ITEMS, TODAY);
  const loan = items.find((it) => /autopay off/i.test(it.status || ""));
  assert.ok(loan, "demo loan with autopay off");
  const bad = sanitizeMoneyResult({ summary: "", actions: [{ itemId: loan.id, action: "Do nothing about the $412 now.", why: "The lender takes it Dec 15." }] }, items, TODAY);
  assert.notEqual(bad.actions[0]?.action, "Do nothing about the $412 now.", "replaced");
  const good = sanitizeMoneyResult({ summary: "", actions: [{ itemId: loan.id, action: "Make sure the $412 gets paid by Dec 15.", why: "Autopay is not on." }] }, items, TODAY);
  assert.equal(good.actions[0]?.action, "Make sure the $412 gets paid by Dec 15.", "kept");
  assert.equal(good.corrections, 0);
});

test("moneySplit keeps what you owe apart from scholarships you could win", () => {
  const split = moneySplit(SEED_ITEMS, TODAY);
  // Loan $412 (Dec 15) and tuition $7,650 (Jan 2) are due within 30 days; scholarships never count as owed.
  assert.equal(split.owe.total, 412 + 7650);
  assert.deepEqual(split.owe.items.map((i) => i.id), ["seed-loan", "seed-tuition"]);
  // Every open scholarship that has not closed yet: $5,000 + $2,500 + $1,200.
  assert.equal(split.win.total, 5000 + 2500 + 1200);
  assert.ok(split.win.items.every((i) => i.category === "scholarship"));
  assert.equal(split.win.soon, 5000, "the Golden Bear essay closes within 30 days");
});

test("moneySplit skips done, paid, past, far-off and non-money items", () => {
  const items = [
    { id: "a", category: "money", amount: 100, date: "2026-12-10" },
    { id: "b", category: "money", amount: 200, date: "2026-12-10", done: true },
    { id: "c", category: "money", amount: 300, date: "2026-12-10", status: "Paid in full" },
    { id: "d", category: "money", amount: 400, date: "2026-12-01" },
    { id: "e", category: "money", amount: 500, date: "2027-01-08" },
    { id: "f", category: "money", amount: 600, date: "2027-01-07" },
    { id: "g", category: "employment", amount: 2000, date: "2026-12-18" },
    { id: "h", category: "scholarship", amount: 900, date: "2026-12-01" },
    { id: "i", category: "scholarship", amount: 700, date: "2027-03-01", status: "Awarded" },
    { id: "j", category: "scholarship", date: "2027-03-01" },
  ];
  const split = moneySplit(items, TODAY);
  assert.deepEqual(split.owe.items.map((i) => i.id), ["a", "f"]);
  assert.equal(split.owe.total, 700);
  assert.deepEqual(split.win.items.map((i) => i.id), ["j"]);
  assert.equal(split.win.total, 0);
  assert.deepEqual(moneySplit(null, TODAY), { owe: { total: 0, items: [] }, win: { total: 0, items: [], soon: 0 } });
});
