// Calendar (#calendar): every timeline deadline on a month grid, a day panel with what to do, and a 30-day agenda.
// It only shows items other parts of the app already made; it adds none of its own.
import {
  WEEKDAYS,
  addDays,
  weekday,
  monthOf,
  shiftMonth,
  monthTitle,
  longDate,
  daysInMonth,
  monthGrid,
  groupByDate,
  defaultDay,
  nextAfter,
  upcomingByWeek,
  googleCalendarUrl,
} from "../engine/calendar.js";

export const meta = { id: "calendar", label: "Calendar" };

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LEVEL_WORD = { overdue: "Overdue", critical: "Critical", high: "High", medium: "Medium", low: "Low" };

// Survive rerenders: the month on screen, the selected day, and where focus should land after the next render.
let viewMonth = null;
let selected = null;
let focusNext = null; // "day" | "panel" | null

const level = (ctx, it) => (ctx.h.risk ? ctx.h.risk(it) : null) || it.severity || "medium";
const tone = (lvl) => (lvl === "overdue" || lvl === "critical" ? "red" : lvl === "high" ? "amber" : "accent");
const humanDates = (ctx, s) => String(s ?? "").replace(/\b\d{4}-\d{2}-\d{2}\b/g, (m) => (ctx.h.isISO(m) ? ctx.h.shortDate(m) : m));
const dayLabel = (iso) => `${MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8))}`;
// Narrow calendar cells break "I-20" after the hyphen; a non-breaking hyphen (U+2011) keeps form names whole.
const nbHyphen = (s) => String(s ?? "").replace(/(\w)-(\w)/g, "$1\u2011$2");
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sameDayIn = (ym, iso) => {
  const [y, m] = ym.split("-").map(Number);
  return `${ym}-${String(Math.min(Number(iso.slice(8)), daysInMonth(y, m - 1))).padStart(2, "0")}`;
};

function ensureState(ctx, items) {
  if (!selected || !ctx.h.isISO(selected)) selected = defaultDay(items, ctx.today);
  if (!viewMonth) viewMonth = monthOf(selected);
}

/* ---------- month grid ---------- */
function cellHTML(ctx, cell, list) {
  const { esc } = ctx.h;
  const isToday = cell.iso === ctx.today;
  const isSel = cell.iso === selected;
  const done = list.filter((i) => i.done).length;
  const aria = `${longDate(cell.iso)}${isToday ? ", today" : ""}, ${list.length ? count(list.length, "deadline", "deadlines") : "no deadlines"}${
    done ? `, ${done} done` : ""
  }`;
  const shown = list.slice(0, 2);
  const more = list.length - shown.length;
  const cls = ["cal-cell", cell.inMonth ? "" : "is-out", isToday ? "is-today" : "", isSel ? "is-sel" : "", list.length ? "has-items" : ""]
    .filter(Boolean)
    .join(" ");
  const evs = list.length
    ? `<span class="cal-evs" aria-hidden="true">${shown
        .map(
          (it) =>
            `<span class="cal-ev t-${tone(level(ctx, it))}${it.done ? " is-done" : ""}"><i class="cal-dot"></i><span class="cal-ev-t">${esc(nbHyphen(it.title))}</span></span>`,
        )
        .join("")}${more > 0 ? `<span class="cal-more">+${more} more</span>` : ""}</span>
      <span class="cal-dots" aria-hidden="true">${list
        .slice(0, 3)
        .map((it) => `<i class="cal-dot t-${tone(level(ctx, it))}${it.done ? " is-done" : ""}"></i>`)
        .join("")}</span>`
    : "";
  return `<div class="cal-td" role="gridcell"${isSel ? ' aria-selected="true"' : ""}><button type="button" class="${cls}" id="cal-d-${cell.iso}" data-cal-day="${
    cell.iso
  }"${isToday ? ' aria-current="date"' : ""} aria-label="${esc(aria)}" tabindex="${isSel ? 0 : -1}"><span class="cal-num tnum" aria-hidden="true">${
    cell.day
  }</span>${evs}</button></div>`;
}

function gridHTML(ctx, byDate) {
  const { icon } = ctx.h;
  const cells = monthGrid(viewMonth);
  const rows = [];
  for (let r = 0; r < 6; r++)
    rows.push(`<div class="cal-row" role="row">${cells.slice(r * 7, r * 7 + 7).map((c) => cellHTML(ctx, c, byDate.get(c.iso) || [])).join("")}</div>`);
  return `
  <section class="card cal-card" aria-labelledby="calMonthTitle">
    <div class="cal-head">
      <h2 id="calMonthTitle" class="cal-title tnum" aria-live="polite">${monthTitle(viewMonth)}</h2>
      <div class="cal-nav">
        <button type="button" class="btn btn-sm" id="cal-today" data-cal="today">Today</button>
        <button type="button" class="icon-btn cal-arrow cal-prev" id="cal-prev" data-cal="prev" aria-label="Previous month">${icon("chevron", 16)}</button>
        <button type="button" class="icon-btn cal-arrow" id="cal-next" data-cal="next" aria-label="Next month">${icon("chevron", 16)}</button>
      </div>
    </div>
    <div class="cal-grid" role="grid" aria-labelledby="calMonthTitle" data-cal-grid>
      <div class="cal-row cal-wk" role="row">${WEEKDAYS.map((d) => `<span role="columnheader" class="cal-wd">${d}</span>`).join("")}</div>
      ${rows.join("")}
    </div>
  </section>`;
}

/* ---------- day panel ---------- */
function deadlineHTML(ctx, it) {
  const { esc, icon, riskPill, sourceChip } = ctx.h;
  const why = humanDates(ctx, it.why);
  const gcal = googleCalendarUrl({ ...it, why });
  return `
    <li class="cal-item${it.done ? " is-done" : ""}">
      <div class="cal-item-top">
        ${it.done ? `<span class="pill plain cal-done-word">${icon("check", 13)}Done</span>` : riskPill(level(ctx, it))}
        ${sourceChip(it.source, it)}
      </div>
      <h3 class="cal-item-title">${esc(it.title)}</h3>
      ${why ? `<p class="cal-why">${esc(why)}</p>` : ""}
      <div class="cal-actions">
        ${
          gcal
            ? `<a class="btn btn-sm" href="${esc(gcal)}" target="_blank" rel="noopener">${icon("calendar", 14)}Add to Google Calendar<span class="sr-only"> (opens in a new tab)</span></a>`
            : ""
        }
        <button type="button" class="cal-open" data-cal="open-today">Open in Today${icon("arrow", 14)}</button>
      </div>
    </li>`;
}

function panelHTML(ctx, byDate, items) {
  const { esc, relDays } = ctx.h;
  const list = byDate.get(selected) || [];
  const rel = relDays(selected);
  let body;
  if (list.length) {
    body = `<ul class="cal-items">${list.map((it) => deadlineHTML(ctx, it)).join("")}</ul>`;
  } else {
    const next = nextAfter(items, selected);
    body = `
      <div class="cal-empty">
        <p>Nothing is due this day.</p>
        ${
          next
            ? `<p class="cal-empty-next">Next deadline: <button type="button" class="cal-link" data-cal-day="${next.date}" data-cal-jump><span class="tnum">${esc(
                dayLabel(next.date),
              )}</span>, ${esc(next.title)}</button></p>`
            : `<p class="cal-empty-next">No later deadlines on your timeline.</p>`
        }
      </div>`;
  }
  return `
  <aside class="card cal-panel" aria-labelledby="calPanelTitle" data-cal-panel>
    <div class="cal-panel-head">
      <h2 id="calPanelTitle" tabindex="-1">${esc(longDate(selected, Number(ctx.today.slice(0, 4))))}</h2>
      <p class="cal-panel-sub tnum">${esc(rel ? rel[0].toUpperCase() + rel.slice(1) : "")}${list.length ? ` · ${count(list.length, "deadline", "deadlines")}` : ""}</p>
    </div>
    ${body}
  </aside>`;
}

/* ---------- upcoming agenda ---------- */
function agendaHTML(ctx, items) {
  const { esc, riskPill } = ctx.h;
  const groups = upcomingByWeek(items, ctx.today, 30);
  const row = (it) => {
    const lvl = level(ctx, it);
    return `
          <li><button type="button" class="cal-ag-row${it.date === selected ? " is-sel" : ""}${it.done ? " is-done" : ""}" data-cal-day="${it.date}" data-cal-jump>
            <span class="cal-ag-date tnum"><span class="cal-ag-wd">${WEEKDAYS[weekday(it.date)]}</span>${esc(dayLabel(it.date))}</span>
            <span class="cal-ag-title">${esc(it.title)}</span>
            <span class="cal-ag-risk">${it.done ? '<span class="pill plain cal-done-word">Done</span>' : riskPill(lvl)}</span>
          </button></li>`;
  };
  const body = groups.length
    ? `<ol class="cal-ag">${groups
        .map((g) => `<li class="cal-ag-group"><h3 class="cal-ag-label">${esc(g.label)}</h3><ul class="cal-ag-list">${g.items.map(row).join("")}</ul></li>`)
        .join("")}</ol>`
    : `<p class="cal-ag-empty">Nothing is due in the next 30 days.</p>`;
  return `
  <section class="card cal-agenda" aria-labelledby="calAgendaTitle">
    <div class="card-head"><h2 id="calAgendaTitle">Upcoming</h2><span class="hint tnum">Next 30 days, through ${esc(dayLabel(addDays(ctx.today, 30)))}</span></div>
    ${body}
  </section>`;
}

/* ---------- page ---------- */
export function view(ctx) {
  const { icon } = ctx.h;
  const items = ctx.allItems();
  ensureState(ctx, items);
  const byDate = groupByDate(items);
  return `
  <div class="cal" data-cal-root>
    <header class="page-head">
      <div>
        <h1>Calendar</h1>
        <p class="sub">Every deadline in one place. Pick a day to see what to do.</p>
      </div>
    </header>

    <div class="cal-toolbar">
      <ul class="cal-legend" aria-label="Dot colors">
        <li><i class="cal-dot t-red"></i>Critical or overdue</li>
        <li><i class="cal-dot t-amber"></i>High</li>
        <li><i class="cal-dot t-accent"></i>Medium or low</li>
      </ul>
      <div class="cal-export">
        <p class="cal-export-help" id="calIcsHelp">Downloads one file. In Google Calendar, choose Settings, then Import.</p>
        <button type="button" class="btn" data-act="ics" aria-describedby="calIcsHelp">${icon("download", 16)}Add all to Google Calendar</button>
      </div>
    </div>

    <div class="cal-layout">
      <div class="cal-main">${gridHTML(ctx, byDate)}</div>
      <div class="cal-side">${panelHTML(ctx, byDate, items)}</div>
      <div class="cal-below">${agendaHTML(ctx, items)}</div>
    </div>
  </div>`;
}

function select(ctx, iso, focus = null) {
  selected = iso;
  viewMonth = monthOf(iso);
  focusNext = focus;
  ctx.rerender();
}

export function mount(root, ctx) {
  const el = root.querySelector("[data-cal-root]");
  if (!el) return;
  const smooth = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

  // Land focus where the last action asked for (runs after the app's own focus restore).
  if (focusNext === "day") el.querySelector(`#cal-d-${selected}`)?.focus();
  else if (focusNext === "panel") {
    const panel = el.querySelector("[data-cal-panel]");
    if (panel) {
      const r = panel.getBoundingClientRect();
      // Side by side (sticky) the panel is usually already visible; stacked, it sits below the grid.
      if (r.top < 0 || r.top > window.innerHeight - 120) panel.scrollIntoView({ behavior: smooth, block: "start" });
      el.querySelector("#calPanelTitle")?.focus({ preventScroll: true });
    }
  }
  focusNext = null;

  el.addEventListener("click", (e) => {
    const act = e.target.closest("[data-cal]")?.dataset.cal;
    if (act === "prev" || act === "next") {
      // Keep the selection inside the visible month so the panel always matches the grid.
      viewMonth = shiftMonth(viewMonth, act === "prev" ? -1 : 1);
      selected = sameDayIn(viewMonth, selected);
      ctx.rerender();
      return;
    }
    if (act === "today") return select(ctx, ctx.today, "day");
    if (act === "open-today") return ctx.go("today");
    const day = e.target.closest("[data-cal-day]");
    if (day) select(ctx, day.dataset.calDay, day.hasAttribute("data-cal-jump") ? "panel" : null);
  });

  // Arrow keys move the selection inside the grid, so the month is one tab stop.
  el.querySelector("[data-cal-grid]")?.addEventListener("keydown", (e) => {
    const cell = e.target.closest(".cal-cell");
    if (!cell) return;
    const iso = cell.dataset.calDay;
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday(iso), End: 6 - weekday(iso) };
    let next = null;
    if (e.key in moves) next = addDays(iso, moves[e.key]);
    else if (e.key === "PageUp" || e.key === "PageDown") next = sameDayIn(shiftMonth(monthOf(iso), e.key === "PageUp" ? -1 : 1), iso);
    if (!next) return;
    e.preventDefault();
    select(ctx, next, "day");
  });
}
