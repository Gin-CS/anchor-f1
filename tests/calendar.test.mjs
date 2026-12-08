import test from "node:test";
import assert from "node:assert/strict";

import {
  monthGrid,
  groupByDate,
  googleCalendarUrl,
  upcomingByWeek,
  defaultDay,
  nextAfter,
  shiftMonth,
  monthTitle,
  longDate,
  addDays,
  isISO,
} from "../web/engine/calendar.js";

const params = (url) => new URL(url).searchParams;

test("monthGrid: December 2026 is 6x7, Sunday first, with the right leading and trailing days", () => {
  const g = monthGrid("2026-12");
  assert.equal(g.length, 42);
  // Dec 1 2026 is a Tuesday: two leading days from November.
  assert.deepEqual(g.slice(0, 3).map((c) => [c.iso, c.inMonth]), [
    ["2026-11-29", false],
    ["2026-11-30", false],
    ["2026-12-01", true],
  ]);
  assert.equal(g.filter((c) => c.inMonth).length, 31);
  assert.equal(g[41].iso, "2027-01-09");
  assert.equal(g[41].inMonth, false);
  assert.ok(g.every((c, i) => c.weekday === i % 7));
  // Consecutive days with no gaps or repeats.
  for (let i = 1; i < 42; i++) assert.equal(g[i].iso, addDays(g[i - 1].iso, 1));
});

test("monthGrid: a month that starts on Sunday has no leading days", () => {
  const g = monthGrid("2026-11"); // Nov 1 2026 is a Sunday
  assert.equal(g[0].iso, "2026-11-01");
  assert.equal(g[0].inMonth, true);
  assert.equal(g[0].day, 1);
  assert.equal(g[29].iso, "2026-11-30");
  assert.equal(g.slice(30).every((c) => !c.inMonth), true);
  assert.equal(g[41].iso, "2026-12-12");
});

test("monthGrid: leap and non-leap Februarys", () => {
  const leap = monthGrid("2028-02"); // Feb 1 2028 is a Tuesday
  assert.equal(leap.filter((c) => c.inMonth).length, 29);
  assert.ok(leap.some((c) => c.iso === "2028-02-29" && c.inMonth));
  assert.equal(leap[0].iso, "2028-01-30");

  const plain = monthGrid("2027-02");
  assert.equal(plain.filter((c) => c.inMonth).length, 28);
  assert.ok(!plain.some((c) => c.iso === "2027-02-29"));
  assert.equal(plain[0].iso, "2027-01-31"); // Feb 1 2027 is a Monday

  // Feb 2026 starts on Sunday and fills exactly four rows; the grid still has six.
  const sun = monthGrid("2026-02");
  assert.equal(sun[0].iso, "2026-02-01");
  assert.equal(sun.length, 42);
  assert.equal(sun[28].iso, "2026-03-01");
});

test("shiftMonth, monthTitle and longDate cross year boundaries", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", -12), "2025-12");
  assert.equal(monthTitle("2026-12"), "December 2026");
  assert.equal(longDate("2026-12-08"), "Tuesday, December 8");
  assert.equal(longDate("2027-01-02", 2026), "Saturday, January 2, 2027");
  assert.equal(longDate("2026-12-08", 2026), "Tuesday, December 8");
});

test("isISO rejects impossible dates", () => {
  assert.equal(isISO("2026-12-08"), true);
  assert.equal(isISO("2027-02-29"), false);
  assert.equal(isISO("2026-13-01"), false);
  assert.equal(isISO("12/08/2026"), false);
  assert.equal(isISO(undefined), false);
});

test("groupByDate: buckets by date, open before done, then by severity; skips bad dates", () => {
  const items = [
    { id: "a", date: "2026-12-12", severity: "medium" },
    { id: "b", date: "2026-12-12", severity: "critical", done: true },
    { id: "c", date: "2026-12-12", severity: "high" },
    { id: "d", date: "2026-12-14", severity: "critical" },
    { id: "e", date: "", severity: "critical" },
    { id: "f", date: "2026-02-30", severity: "critical" },
  ];
  const m = groupByDate(items);
  assert.deepEqual([...m.keys()], ["2026-12-12", "2026-12-14"]);
  assert.deepEqual(m.get("2026-12-12").map((i) => i.id), ["c", "a", "b"]);
  assert.deepEqual(m.get("2026-12-14").map((i) => i.id), ["d"]);
  assert.equal(groupByDate([]).size, 0);
  assert.equal(groupByDate(undefined).size, 0);
});

test("googleCalendarUrl: all-day event with title, next-day end and details", () => {
  const url = googleCalendarUrl({
    title: "Report your new address to your DSO",
    date: "2026-12-12",
    why: "You moved on Dec 2. F-1 students must report a new address within 10 days.",
    source: { status: "verified", url: "https://studyinthestates.dhs.gov/sevis-help-hub", label: "SEVP" },
  });
  assert.ok(url.startsWith("https://calendar.google.com/calendar/render?action=TEMPLATE&"));
  const p = params(url);
  assert.equal(p.get("action"), "TEMPLATE");
  assert.equal(p.get("text"), "Report your new address to your DSO");
  assert.equal(p.get("dates"), "20261212/20261213");
  assert.equal(
    p.get("details"),
    "You moved on Dec 2. F-1 students must report a new address within 10 days.\n\nSource: https://studyinthestates.dhs.gov/sevis-help-hub\n\nFrom Anchor (demo data)",
  );
});

test("googleCalendarUrl: Dec 31 ends on Jan 1 of the next year, and leap day ends on Mar 1", () => {
  assert.equal(params(googleCalendarUrl({ title: "x", date: "2026-12-31" })).get("dates"), "20261231/20270101");
  assert.equal(params(googleCalendarUrl({ title: "x", date: "2028-02-29" })).get("dates"), "20280229/20280301");
  assert.equal(params(googleCalendarUrl({ title: "x", date: "2027-02-28" })).get("dates"), "20270228/20270301");
});

test("googleCalendarUrl: encodes special characters and skips missing or placeholder sources", () => {
  const url = googleCalendarUrl({ title: "Form 8843 + 1040-NR & state", date: "2027-04-15", why: "Tax day #1?", source: { url: "#" } });
  assert.ok(!/[ +&#?]/.test(url.split("&text=")[1].split("&")[0]), "title must be fully encoded");
  const p = params(url);
  assert.equal(p.get("text"), "Form 8843 + 1040-NR & state");
  assert.equal(p.get("details"), "Tax day #1?\n\nFrom Anchor (demo data)");
  assert.equal(params(googleCalendarUrl({ title: "No why", date: "2027-04-15" })).get("details"), "From Anchor (demo data)");
  assert.equal(googleCalendarUrl({ title: "Bad", date: "soon" }), "");
});

test("googleCalendarUrl: details stay under 1,500 characters and keep the source line", () => {
  const p = params(googleCalendarUrl({ title: "Long", date: "2027-01-15", why: "word ".repeat(600), source: { url: "https://example.gov/rule" } }));
  const d = p.get("details");
  assert.ok(d.length <= 1500, `details length ${d.length}`);
  assert.ok(d.endsWith("Source: https://example.gov/rule\n\nFrom Anchor (demo data)"));
  assert.ok(d.includes("…"));
});

test("upcomingByWeek: next 30 days grouped by Sunday weeks, overdue first", () => {
  const today = "2026-12-08"; // Tuesday; week starts Sun Dec 6
  const items = [
    { id: "late", date: "2026-12-01" },
    { id: "late-done", date: "2026-12-02", done: true },
    { id: "t", date: "2026-12-08" },
    { id: "sat", date: "2026-12-12" },
    { id: "sun", date: "2026-12-13" },
    { id: "jan2", date: "2027-01-02" },
    { id: "edge", date: "2027-01-07" },
    { id: "out", date: "2027-01-08" },
  ];
  const g = upcomingByWeek(items, today, 30);
  assert.deepEqual(
    g.map((x) => [x.label, x.items.map((i) => i.id)]),
    [
      ["Overdue", ["late"]],
      ["This week", ["t", "sat"]],
      ["Next week", ["sun"]],
      ["Week of Dec 27", ["jan2"]],
      ["Week of Jan 3", ["edge"]],
    ],
  );
  assert.deepEqual(upcomingByWeek([], today), []);
});

test("defaultDay and nextAfter pick sensible days", () => {
  const items = [
    { date: "2026-12-11" },
    { date: "2026-12-12", done: true },
    { date: "2026-12-14" },
  ];
  assert.equal(defaultDay(items, "2026-12-11"), "2026-12-11");
  assert.equal(defaultDay(items, "2026-12-08"), "2026-12-11");
  assert.equal(defaultDay(items, "2027-01-01"), "2027-01-01");
  assert.equal(nextAfter(items, "2026-12-11").date, "2026-12-14");
  assert.equal(nextAfter(items, "2026-12-14"), null);
});
