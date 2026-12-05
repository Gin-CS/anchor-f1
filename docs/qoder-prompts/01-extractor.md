You are building part of "Anchor", a personal AI agent that keeps F-1 international students in status. Read SPEC.md, web/data/rules.js, web/data/persona.js and web/engine/rules-engine.js first. Do not modify those files.

Task: create web/engine/extract.js, the offline (no network) version of the agent pipeline. It runs in the browser as an ES module.

Export `extractOffline(text, { today })` returning `{ items, trace }`:
- Extract: find every date in the text (formats like "December 19", "Dec 19, 2026", "January 9, 2027 at 11:59 PM", "2027-01-15", "12/18/2026", "the week of February 1, 2027"). If no year is given, pick the next occurrence on or after `today`. Keep the sentence each date came from as `evidence`.
- Classify each sentence into immigration | tax | money | scholarship | academic | employment using keywords, and match the best rule in RULES by its `keywords` (attach `ruleId` and the rule's `source`).
- Reason: apply derived rules. If the text says the student moved / has a new address on date D, the deadline is D + 10 days (sevis-address). If it mentions an internship or offer with a start date and CPT, add a "Get CPT authorized" item 30 days before the start. If it mentions travel and an I-20 signature date, compute the expiry (12 months) and flag it critical when the trip return could fall after it. Use addDays/addMonths-style helpers (you may import from rules-engine.js).
- Money: pull dollar amounts ("$4,000") into `amount` when the sentence is about an award, payment or stipend.
- Plan: write 2-3 concrete `steps` per item and a one-sentence `why` that explains the consequence of missing it.
- Item shape: `{ id, title, date:'YYYY-MM-DD', category, severity:'critical'|'high'|'medium', amount?, ruleId?, source?, why, steps, origin:'agent', evidence }`. Titles must be short and specific ("Report new address to DSO", "Pacific Rim scholarship due"). Deduplicate items with the same title and date. Sort by date.
- `trace` is an array of 5 strings, one per step (Extract, Classify, Ground, Reason, Plan), each describing what happened, e.g. "Found 6 dates in 4 sentences".

Then create tests/extract.test.mjs using node:test that runs extractOffline on each of the 3 SAMPLES with today = '2026-12-04' and asserts: the DSO email yields an address item due 2026-12-12 with ruleId 'sevis-address'; the scholarship sample yields an item dated 2027-01-09 with amount 4000; the offer sample yields a CPT item and a 2026-12-18 offer-signing item. Run `node --test tests/` and fix until all tests pass. Report the test output.
