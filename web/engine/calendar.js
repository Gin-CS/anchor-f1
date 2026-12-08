// Calendar helpers: pure date math and grouping for the Calendar page. No DOM, so node:test can cover them.
// Dates are ISO strings (YYYY-MM-DD) handled in UTC, matching the rule engine.

export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const pad = (n) => String(n).padStart(2, "0");
export const isISO = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s).getTime());

function toUTC(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  // Reject rollovers such as 2026-02-30.
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt : new Date(NaN);
}
const fromUTC = (dt) => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;

export function addDays(iso, n) {
  const dt = toUTC(iso);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fromUTC(dt);
}
export const weekday = (iso) => toUTC(iso).getUTCDay();
export const daysInMonth = (year, month0) => new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();

/** "2026-12" style key for the month that contains iso. */
export const monthOf = (iso) => iso.slice(0, 7);

/** Move a "YYYY-MM" key by delta months. */
export function shiftMonth(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}`;
}

/** "December 2026" */
export function monthTitle(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS_LONG[m - 1]} ${y}`;
}

/** "Tuesday, December 8" (year added when it differs from refYear). */
export function longDate(iso, refYear) {
  const dt = toUTC(iso);
  const y = dt.getUTCFullYear();
  return `${WEEKDAYS_LONG[dt.getUTCDay()]}, ${MONTHS_LONG[dt.getUTCMonth()]} ${dt.getUTCDate()}${refYear && refYear !== y ? `, ${y}` : ""}`;
}

/**
 * Six weeks of seven days, Sunday first, covering the month (US layout).
 * Returns 42 cells: { iso, day, inMonth, weekday }.
 */
export function monthGrid(ym) {
  const [y, m] = ym.split("-").map(Number);
  const first = `${y}-${pad(m)}-01`;
  const start = addDays(first, -weekday(first));
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const iso = addDays(start, i);
    cells.push({ iso, day: Number(iso.slice(8)), inMonth: iso.startsWith(`${y}-${pad(m)}-`), weekday: i % 7 });
  }
  return cells;
}

const SEV_RANK = { overdue: 0, critical: 1, high: 2, medium: 3, low: 4 };

/** Map of ISO date -> items on that date. Open items first, then by severity; input order breaks ties. */
export function groupByDate(items) {
  const map = new Map();
  for (const it of items || []) {
    if (!it || !isISO(it.date)) continue;
    if (!map.has(it.date)) map.set(it.date, []);
    map.get(it.date).push(it);
  }
  for (const list of map.values())
    list.sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || (SEV_RANK[a.severity] ?? 9) - (SEV_RANK[b.severity] ?? 9));
  return map;
}

/** The day the side panel opens on: today if anything is due, else the next day with an open deadline, else today. */
export function defaultDay(items, today) {
  const dates = (items || []).filter((i) => isISO(i?.date)).map((i) => i.date);
  if (dates.includes(today)) return today;
  const next = (items || [])
    .filter((i) => isISO(i?.date) && !i.done && i.date > today)
    .map((i) => i.date)
    .sort()[0];
  return next || today;
}

/** First open item strictly after iso (falls back to any item after it). */
export function nextAfter(items, iso) {
  const later = (items || []).filter((i) => isISO(i?.date) && i.date > iso).sort((a, b) => a.date.localeCompare(b.date));
  return later.find((i) => !i.done) || later[0] || null;
}

/** Sunday that starts the week containing iso. */
export const weekStart = (iso) => addDays(iso, -weekday(iso));

/**
 * Agenda for the next `days` days from today (inclusive), grouped by Sunday-first week.
 * Open items that are already late come first in an "Overdue" group.
 * Returns [{ key, label, items }].
 */
export function upcomingByWeek(items, today, days = 30) {
  const end = addDays(today, days);
  const valid = (items || []).filter((i) => isISO(i?.date)).sort((a, b) => a.date.localeCompare(b.date));
  const groups = [];
  const late = valid.filter((i) => i.date < today && !i.done);
  if (late.length) groups.push({ key: "overdue", label: "Overdue", items: late });
  const thisWeek = weekStart(today);
  const byWeek = new Map();
  for (const it of valid) {
    if (it.date < today || it.date > end) continue;
    const ws = weekStart(it.date);
    if (!byWeek.has(ws)) byWeek.set(ws, []);
    byWeek.get(ws).push(it);
  }
  for (const [ws, list] of byWeek) {
    const label =
      ws === thisWeek ? "This week" : ws === addDays(thisWeek, 7) ? "Next week" : `Week of ${MONTHS_LONG[Number(ws.slice(5, 7)) - 1].slice(0, 3)} ${Number(ws.slice(8))}`;
    groups.push({ key: ws, label, items: list });
  }
  return groups;
}

const DETAILS_MAX = 1500;
const usableUrl = (u) => typeof u === "string" && /^https?:\/\//i.test(u);

/**
 * Google Calendar "create event" link for an all-day event on item.date.
 * details = why + "Source: <url>" (when there is one) + "From Anchor (demo data)", kept under 1,500 characters.
 */
export function googleCalendarUrl(item) {
  if (!item || !isISO(item.date)) return "";
  const start = item.date.replace(/-/g, "");
  const end = addDays(item.date, 1).replace(/-/g, "");
  const src = item.source && usableUrl(item.source.url) ? `Source: ${item.source.url}` : "";
  const tail = [src, "From Anchor (demo data)"].filter(Boolean).join("\n\n");
  const room = DETAILS_MAX - tail.length - 2;
  let why = String(item.why || "").trim();
  if (why.length > room) why = why.slice(0, Math.max(0, room - 1)).trimEnd() + "…";
  const details = [why, tail].filter(Boolean).join("\n\n");
  return (
    "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    `&text=${encodeURIComponent(String(item.title || "Deadline"))}` +
    `&dates=${start}/${end}` +
    `&details=${encodeURIComponent(details)}`
  );
}
