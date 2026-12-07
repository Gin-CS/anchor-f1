Build the "My Documents" page for Anchor (route #docs): an F-1 student's immigration documents dashboard that turns document dates into countdowns, plain-English warnings and timeline deadlines. This is a hackathon finalist judged by Qoder's engineers: make it the most polished, trustworthy screen in the app.

FIRST: write your plan and acceptance criteria to .qoder/specs/my-documents.md, then implement it.

Read first: web/features/index.js (module contract), the featureCtx() function in web/app.js (what ctx gives you: today, documents, saveDocuments, resetDocuments, h.* helpers incl. sourceChip/esc/icon/shortDate/relDays, rules, toast, rerender, go), web/data/persona.js (DOCUMENTS, DEMO_TODAY), web/data/rules.js (rules passport-validity, visa-stamp, avr, five-month-absence, i20-travel, opt-window, opt-unemployment, SIX_MONTH_EXEMPT, SIX_MONTH_SOURCE, AVR_DESTINATIONS), web/engine/rules-engine.js (date helpers, item shape from fromRule), and web/styles.css (design tokens and existing classes like .card, .btn, .pill, .page-head; reuse them).

YOU OWN ONLY these files (do not edit any other file; other agents are editing app.js, styles.css, index.html and server code in parallel):
- web/features/docs.js (replace the placeholder; keep the exports meta, view, mount, items)
- web/features/docs.css
- web/engine/documents.js (new, pure functions, no DOM)
- tests/documents.test.mjs (new)

Engine (web/engine/documents.js):
1. documentStatus(docs, today) -> array of { key, title, status: "ok"|"warn"|"bad"|"none", headline, detail, daysLeft, pctLeft (0-1 validity remaining), ruleId, source }:
   - passport: expired = bad; under 6 months left = warn, but if docs.passport.country is in SIX_MONTH_EXEMPT say it only needs to be valid through re-entry (cite SIX_MONTH_SOURCE); else ok.
   - visa stamp: expired = warn (not bad) with the exact meaning "Expired, and that's OK while you stay in the U.S. You need a new visa to come back from a trip home." It becomes bad if docs.trip exists, the destination is not in AVR_DESTINATIONS, and the visa is expired on the trip's return date. Cite visa-stamp.
   - I-20: travel signature valid 12 months from i20.travelSigned (6 months if docs.ead exists, i.e. on OPT); warn within 60 days of expiry or if it expires before docs.trip.return; bad if expired. Also show program end and "OPT filing window opens <programEnd - 90 days>". Cite i20-travel and opt-window.
   - I-94: admitUntil "D/S" = ok, headline "Duration of status", detail notes that a federal court vacated the fixed-date admission rule on Nov 16, 2026 and it is on appeal watch (link to #watch). A real date = countdown like others.
   - EAD: null = "none" with "No OPT card yet. Your OPT filing window opens <date>." If present ({category, start, end, unemploymentDaysUsed}): countdown to end, and unemployment days used of 90 (warn at 60+, bad at 90). Cite opt-unemployment.
2. documentItems(docs, today) -> timeline items in the same shape as rules-engine items (id prefixed "doc-", title, date, category "immigration", severity, ruleId, source, why, steps, origin "documents"): "Renew passport" (6 months before expiry, only if within 2 years), "Book a visa appointment before your trip" (when the visa rule above is bad; date = 30 days before trip.depart, or today if that passed; severity critical; steps include the consulate in visa.issuedAt), EAD end and unemployment limit when an EAD exists. Do NOT create the I-20 travel-signature item (rules-engine already does).

UI (web/features/docs.js + docs.css):
- Header "My Documents" + one-line subtitle. A summary strip: "3 of 5 documents ready for travel", the next expiry, and a status-colored readiness meter.
- A responsive grid of 5 premium "ID card" style cards (passport, visa stamp, I-20, I-94, EAD): icon, title, masked number, key dates, a big countdown ("expires in 3 yr 3 mo" / "expired 8 days ago"), a thin validity bar using pctLeft, status pill, the plain-English meaning, and the rule source chip via ctx.h.sourceChip(rule.source). Status colors must match the app (look at .risk-* and existing tokens).
- Inline edit per card: an "Edit" button swaps the card into a small form (date inputs; passport country as a select containing at least Taiwan, China, India, Vietnam, Korea, Japan, Mexico, Brazil, Nigeria, Canada; masked number text). Save validates (ISO dates, expiry after issue), calls ctx.saveDocuments(newDocs) then ctx.rerender(), and shows a toast. "Reset to demo data" calls ctx.resetDocuments() + rerender. Never ask for full document numbers: placeholder text says to type only the last 4.
- A small privacy note: stored only in this browser.
- A "Plan a trip" link to #travel.
- items(ctx) returns documentItems(ctx.documents, ctx.today) so the warnings flow into Today and the Status Shield.
- mount(root, ctx) binds the edit/save/reset clicks inside root only (use event delegation on root, data-doc-* attributes; do not add document-level listeners that pile up on every render).
- Accessible: real <button>s, labels for inputs, focus states, aria-live for save confirmation. Works in light and dark theme ([data-theme] on <html>) and at 390px wide.

Tests (tests/documents.test.mjs, node:test, ES modules like the existing tests): passport exempt vs non-exempt (Taiwan vs Vietnam) at 5 months left, visa expired with and without a home trip and with a 10-day Mexico trip (AVR), I-20 signature expiring before trip return, D/S I-94, EAD unemployment thresholds, and documentItems ids/dates for the demo DOCUMENTS at today 2026-12-08.

Done when: `npm test` passes (run it), the #docs page renders with no console errors at http://localhost:5173/#docs (the server is already running), and you reply with the list of files you changed and the test output.
