// The exact request bodies the public site sends on its built-in demo paths (pinned demo clock, seed data, default
// documents, nothing marked done or added). It mirrors the item lists in web/app.js and reuses the app's own modules
// and body builders, so the keys match what the browser computes.
import { readFileSync } from "node:fs";

import { PERSONA, SEED_ITEMS, SAMPLES, DOCUMENTS, DEMO_TODAY } from "../web/data/persona.js";
import { WATCH_SEED } from "../web/data/rules.js";
import { deriveDeadlines, riskOf, daysBetween } from "../web/engine/rules-engine.js";
import { documentItems } from "../web/engine/documents.js";
import { scoreUpdate } from "../web/engine/watch-score.js";
import { buildProfile } from "../web/engine/ask-offline.js";
import { travelCheck, draftDsoEmail } from "../web/engine/travel.js";
import { moneyItems } from "../web/engine/money-review.js";
import { agentRequestBody, askRequestBody } from "../web/engine/agent.js";
import { SUGGESTIONS } from "../web/features/ask.js";

const TODAY = DEMO_TODAY;
const RISK_RANK = { overdue: 0, critical: 1, high: 2, medium: 3 };
const isISO = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const documents = () => structuredClone(DOCUMENTS);

// app.js baseProfile() with the default documents.
function baseProfile() {
  const d = documents();
  return {
    ...PERSONA,
    moveDate: "2026-12-02",
    programEnd: d.i20.programEnd,
    i20TravelSigned: d.i20.travelSigned,
    plannedTrip: d.trip.depart,
    plannedReturn: d.trip.return,
    onOPT: Boolean(d.ead),
  };
}

// app.js baseItems() / allItems(): seed + rule engine (+ My Documents items for allItems), deduped and sorted.
const baseItems = () => [...SEED_ITEMS, ...deriveDeadlines(baseProfile(), TODAY)].filter((i) => isISO(i.date));
function allItems() {
  const seen = new Set();
  const featureItems = documentItems(documents(), TODAY);
  return [...baseItems(), ...featureItems]
    .filter((i) => (seen.has(i.id) ? false : seen.add(i.id)))
    .filter((i) => isISO(i.date))
    .map((i) => ({ ...i, done: false }))
    .sort((a, b) => a.date.localeCompare(b.date) || (RISK_RANK[a.severity] ?? 9) - (RISK_RANK[b.severity] ?? 9));
}

// app.js aiItems(): open items from a week ago to two weeks out, at most 8.
const aiItems = () =>
  allItems()
    .filter((i) => !i.done)
    .filter((i) => daysBetween(TODAY, i.date) >= -7 && daysBetween(TODAY, i.date) <= 14)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 8)
    .map((i) => ({ id: String(i.id), title: i.title, date: i.date, severity: riskOf(i, TODAY), ...(i.amount ? { amount: i.amount } : {}) }));

// The static site loads the committed snapshot on boot and adds only updates it does not already have.
function snapshotItems() {
  const raw = JSON.parse(readFileSync(new URL("../web/data/watch-snapshot.json", import.meta.url), "utf8"));
  const items = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
  return items.map((item) => (item && item.tag ? item : { ...item, tag: "Snapshot" }));
}
const sameUpdate = (w, f) => (f.id && w.id === f.id) || (f.url && w.url === f.url);
function watchOnBoot() {
  const list = WATCH_SEED.map((w) => ({ ...w }));
  for (const f of snapshotItems()) if (f?.title && !list.some((w) => sameUpdate(w, f))) list.push(f);
  return list;
}
// After "Scan now", an update already on screen takes the snapshot's fields (Object.assign in app.js scan()).
function watchAfterScan() {
  const list = watchOnBoot();
  for (const f of snapshotItems()) {
    if (!f || !f.title) continue;
    const dup = list.find((w) => sameUpdate(w, f));
    if (dup) Object.assign(dup, f);
    else list.push(f);
  }
  return list;
}
const scored = (list) => list.map((w) => ({ ...w, ...scoreUpdate(w, baseProfile(), TODAY) })).sort((a, b) => b.relevance - a.relevance);
const watchKey = (w) => String(w.id || w.url || w.title).slice(0, 120);

function briefBody(list) {
  const updates = scored(list)
    .slice(0, 2)
    .map((w) => ({ title: w.title, tag: w.tag || "" }));
  return { today: TODAY, items: aiItems(), updates };
}

function watchExplainBody(w) {
  const p = baseProfile();
  return {
    today: TODAY,
    update: { id: w.id || "", title: w.title, body: w.body || "", tag: w.tag || "", date: w.date || "", why: w.why || "" },
    profile: { program: PERSONA.program, programEnd: p.programEnd, country: p.country, onOPT: Boolean(p.onOPT), tripDepart: p.plannedTrip, tripReturn: p.plannedReturn, visaExpires: documents().visa?.expires, i20TravelSigned: p.i20TravelSigned },
    items: aiItems(),
  };
}

// features/ask.js openItems(): base items (no My Documents items), sorted by date, at most 30.
const askItems = () =>
  baseItems()
    .filter((item) => item && typeof item.id === "string" && !item.done)
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))
    .slice(0, 30);

// features/travel.js openEmail() with the default trip and documents.
function dsoEmailBody() {
  const docs = documents();
  const t = docs.trip;
  const trip = { destination: String(t.destination || "Other"), depart: t.depart || "", return: t.return || "" };
  const r = travelCheck({ documents: docs, trip, today: TODAY, programEnd: docs.i20?.programEnd || PERSONA.programEnd });
  const draft = draftDsoEmail({ persona: PERSONA, documents: docs, trip, checks: r.checks, today: TODAY });
  return { subject: draft.subject, body: draft.body };
}

/** Every built-in demo request: { feature, label, path, body }. */
export function demoRequests() {
  const out = [];
  for (const s of SAMPLES) out.push({ feature: "Agent Inbox", label: s.label, path: "api/agent", body: agentRequestBody(s.text.trim(), TODAY) });
  const profile = buildProfile(PERSONA, documents());
  for (const q of SUGGESTIONS) out.push({ feature: "Ask Anchor", label: q, path: "api/ask", body: askRequestBody(q, TODAY, profile, askItems()) });
  out.push({ feature: "Money", label: "Review with Qoder", path: "api/money", body: { today: TODAY, items: moneyItems(allItems(), TODAY) } });
  out.push({ feature: "Watcher", label: "Morning brief", path: "api/ai/brief", body: briefBody(watchOnBoot()) });
  for (const w of scored(watchOnBoot())) out.push({ feature: "Watcher", label: `Explain: ${watchKey(w)}`, path: "api/ai/watch-explain", body: watchExplainBody(w) });
  // "Scan now" merges the snapshot into the opt-fees card, which changes its body and the brief's update list.
  const seen = new Set(out.map((r) => JSON.stringify([r.path, r.body])));
  const afterScan = [
    { feature: "Watcher", label: "Morning brief (after Scan now)", path: "api/ai/brief", body: briefBody(watchAfterScan()) },
    ...scored(watchAfterScan()).map((w) => ({ feature: "Watcher", label: `Explain: ${watchKey(w)} (after Scan now)`, path: "api/ai/watch-explain", body: watchExplainBody(w) })),
  ];
  for (const r of afterScan) if (!seen.has(JSON.stringify([r.path, r.body]))) out.push(r);
  out.push({ feature: "Travel check", label: "Polish DSO email", path: "api/ai/dso-email", body: dsoEmailBody() });
  return out;
}

export { TODAY };
