Build the "Travel check" page for Anchor (route #travel): a student enters a trip and gets a go / no-go verdict with every check grounded in an official rule, a dated fix plan, and a drafted email to their DSO. This is a hackathon finalist judged by Qoder's engineers: make it the most demo-able screen in the app.

FIRST: write your plan and acceptance criteria to .qoder/specs/travel-check.md, then implement it.

Read first: web/features/index.js (module contract), the featureCtx() function in web/app.js (ctx: today, documents (incl. documents.trip), saveDocuments, h.* helpers incl. sourceChip/esc/icon/shortDate/relDays, rules, toast, rerender, go, addItems), web/data/persona.js (DOCUMENTS, PERSONA.programEnd), web/data/rules.js (passport-validity, visa-stamp, avr, five-month-absence, i20-travel, SIX_MONTH_EXEMPT, SIX_MONTH_SOURCE, AVR_DESTINATIONS), web/engine/rules-engine.js (addDays, addMonths, daysBetween), web/styles.css (reuse tokens and classes like .card, .btn, .pill, .page-head).

YOU OWN ONLY these files (do not edit any other file; other agents are editing app.js, styles.css, index.html, documents.js and server code in parallel):
- web/features/travel.js (replace the placeholder; keep exports meta, view, mount, items)
- web/features/travel.css
- web/engine/travel.js (new, pure functions, no DOM)
- tests/travel.test.mjs (new)

Engine (web/engine/travel.js): travelCheck({ documents, trip: { destination, depart, return }, today, programEnd }) -> { verdict: "go"|"caution"|"no-go", headline, checks: [{ id, label, status: "pass"|"warn"|"fail", detail, ruleId, source, fix: { title, by } | null }], fixPlan: [timeline items] }:
- passport: valid at least 6 months after the return date, unless documents.passport.country is in SIX_MONTH_EXEMPT (then valid through the return date). Say which rule applied and cite it.
- visa stamp: valid on the return date, OR automatic visa revalidation applies (destination in AVR_DESTINATIONS and trip under 30 days; also requires a valid I-20 signature). Fail otherwise, with fix "Book a visa appointment" (consulate from documents.visa.issuedAt when the destination is the passport country).
- I-20 travel signature: valid on the return date (12 months from documents.i20.travelSigned; 6 months if documents.ead exists). Fail with fix "Request a new travel signature" due 10 business days before depart (DSOs take 5-10 business days).
- trip length 5 months or less (five-month-absence).
- return before program end, else warn that re-entry after the program ends needs OPT/EAD; cite opt-window.
- I-94 D/S pass with a note.
- verdict: any fail = "no-go", any warn = "caution", else "go". headline like "Fix 2 things before you fly" / "Ready to travel".
- fixPlan: timeline items (id prefixed "trip-", same shape as rules-engine items: title, date, category "immigration", severity, ruleId, source, why, steps, origin "travel").
Also export draftDsoEmail({ persona, documents, trip, checks }) -> { subject, body }: a short, polite email to the DSO asking for the travel signature (and noting any other issue), in plain professional English, with the trip dates and SEVIS ID placeholder.

UI (web/features/travel.js + travel.css):
- Trip form at the top: destination select (Taiwan, China, India, Vietnam, Korea, Japan, Mexico, Canada, Bahamas, United Kingdom, Other), depart and return dates, prefilled from ctx.documents.trip. Changing a field re-runs the check instantly (no submit button needed) and persists via ctx.saveDocuments({ ...ctx.documents, trip }).
- A big verdict banner (red no-go / amber caution / green go) with the headline and "N checks passed, M to fix".
- A checklist: pass/warn/fail icon, label, one-line detail, source chip (ctx.h.sourceChip), and the fix with its due date.
- A "Fix plan" card listing the fixPlan in date order, with "Add fix plan to timeline" -> ctx.addItems(fixPlan), toast, and the button switches to "Added" state.
- "Draft email to DSO" opens an accessible <dialog> showing editable subject/body from draftDsoEmail, with "Copy" (navigator.clipboard, with a fallback) and "Close". Never send anything.
- A hint line: "Try it: change the passport country in My Documents" linking to #docs (the six-month rule flips for countries not on the exemption list).
- items(ctx) returns [] (the fix plan is only added when the user clicks).
- mount(root, ctx) binds events inside root with delegation (no document-level listeners that pile up across renders). Light and dark theme ([data-theme] on <html>), 390px phone width, real labels and focus states.

Tests (tests/travel.test.mjs, node:test): demo DOCUMENTS at today 2026-12-08 with the Taiwan trip Dec 19 -> Jan 12 gives no-go with exactly the visa-stamp and I-20 signature failures and a passing passport (Taiwan exempt); same trip with country Vietnam and a passport expiring 2027-05-01 fails passport; a 10-day Mexico trip with an expired visa passes via AVR; a 6-month trip fails five-month-absence; an all-valid case returns go; fixPlan dates are sensible.

Done when: `npm test` passes (run it), the #travel page renders with no console errors at http://localhost:5173/#travel (server already running), and you reply with the list of files you changed and the test output.
