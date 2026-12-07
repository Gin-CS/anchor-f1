# My Documents (`#docs`)

An F-1 student's immigration documents on one screen: every date becomes a countdown, every status gets a
plain-English meaning with its official source, and anything that needs action flows into the Today timeline and
the Status Shield.

## Scope

Files owned by this task (nothing else is edited):

| File | Role |
| --- | --- |
| `web/engine/documents.js` | Pure functions, no DOM. Turns `documents` + `today` into statuses and timeline items. |
| `web/features/docs.js` | Feature module: `meta`, `view(ctx)`, `mount(root, ctx)`, `items(ctx)`. |
| `web/features/docs.css` | Page styles, built on the tokens in `web/styles.css`. Already linked from `index.html`. |
| `tests/documents.test.mjs` | `node:test` coverage of the engine. |

Inputs: `ctx.documents` (`{ passport, visa, i20, i94, ead, trip }`, see `DOCUMENTS` in `web/data/persona.js`),
`ctx.today`, the rule library in `web/data/rules.js`, and the date helpers in `web/engine/rules-engine.js`.

## Engine

### `documentStatus(docs, today)`

Returns five entries, always in this order: `passport`, `visa`, `i20`, `i94`, `ead`. Each entry:

```
{ key, title, status: "ok" | "warn" | "bad" | "none", headline, detail,
  daysLeft, pctLeft, ruleId, source,
  expires,            // ISO date the countdown points at, or null
  countdownLabel,     // what that date is: "Passport", "Travel signature", ...
  facts,              // [{ label, date }] extra dated facts (I-20: program end, OPT window)
  cites,              // [{ ruleId, source }] every rule behind the status, primary first
  link }              // optional { href, label } (I-94 -> #watch)
```

`daysLeft` is negative once expired and `null` when there is no date. `pctLeft` is the share of the validity
period still remaining, clamped to 0-1.

A trip only counts while it is still relevant: valid ISO dates and a return date on or after `today`.

| Document | Rule |
| --- | --- |
| Passport | Expired: `bad`. Country in `SIX_MONTH_EXEMPT`: `ok` and the text says it only has to be valid through re-entry, citing `SIX_MONTH_SOURCE`; `bad` if it expires before the trip's return. Otherwise under 6 months left (measured from the trip's return if there is one, else from today): `warn`. Else `ok`. Rule `passport-validity`. |
| Visa stamp | Not expired and valid on the trip's return: `ok`. Expired with no trip: `warn`, with the exact meaning "Expired, and that's OK while you stay in the U.S. You need a new visa to come back from a trip home." Expired on the trip's return date and automatic revalidation does not apply: `bad`. Automatic revalidation applies when the destination is in `AVR_DESTINATIONS` and the trip is under 30 days: `warn`, citing `avr`. Otherwise cites `visa-stamp`. |
| I-20 | Travel signature valid 12 months from `i20.travelSigned`, 6 months when `docs.ead` exists. Expired: `bad`. Within 60 days of expiry, or expiring before `trip.return`, or a trip longer than five months (`five-month-absence`): `warn`. Facts: program end and "OPT filing window opens" (`programEnd` - 90 days). Cites `i20-travel` and `opt-window`. |
| I-94 | `admitUntil` of `"D/S"`: `ok`, headline "Duration of status", detail notes the federal court vacated the fixed-date admission rule on Nov 16, 2026 and that it is on appeal watch, link to `#watch`. A real date: countdown, `warn` within 60 days, `bad` once passed. |
| EAD | `null`: `none`, "No OPT card yet. Your OPT filing window opens <date>." (cites `opt-window`). Present: countdown to `end`, `bad` once expired, `warn` within 60 days. Unemployment days used out of 90 (150 for a STEM category, per the same rule): `warn` from 30 days before the limit (60 of 90), `bad` at the limit. Cites `opt-unemployment`. |

Malformed or missing data (the store is `localStorage`) never throws: a document with no usable date reports
`warn` with "Add your dates".

### `travelReadiness(statuses)`

Summary for the header strip: `{ ready, total, notNeeded, nextExpiry, worst }`. `ready` counts `ok` documents,
`total` counts documents the student actually holds (a missing EAD is "not needed yet", not "not ready"),
`nextExpiry` is the soonest date still in the future, `worst` is the worst status present.

### `documentItems(docs, today)`

Timeline items in the rules-engine shape: `{ id, title, date, category: "immigration", severity, ruleId, source,
why, steps, origin: "documents" }`.

| id | When | Date | Severity |
| --- | --- | --- | --- |
| `doc-passport-renew` | Passport expires within 2 years | 6 months before expiry | `high`; `critical` if the passport status is `bad` |
| `doc-visa-appointment` | Visa status is `bad` | 30 days before `trip.depart`, or `today` if that has passed | `critical`; steps name the post in `visa.issuedAt` |
| `doc-ead-end` | An EAD exists | `ead.end` | `critical` |
| `doc-ead-unemployment` | An EAD exists, is not expired, and the limit can be reached before it ends | The day the limit is hit if unemployed every day from now | `critical` |

The I-20 travel-signature deadline is deliberately not produced here: `deriveDeadlines` in the rules engine
already owns it (`rule-travel-sig`).

### Small helpers (exported, pure)

`countdown(iso, today)` -> `{ lead, span, tail, text }` for "expires in 1 yr 3 mo" / "expired 8 days ago" /
"expires today", using calendar years and months. `longDate(iso)` -> "Mar 14, 2028" (documents always show the
year). `isValidISO(s)`.

## UI

1. Page head: "My Documents" plus a one-line subtitle.
2. Summary strip (one card, three cells):
   - Readiness: "N of M documents ready for travel", a five-segment meter colored by each document's status
     with a text alternative, and a "not needed yet" note when the EAD is absent.
   - Next expiry: document name, date and relative time.
   - Trip on file (destination and dates, or "No trip on file") with a "Plan a trip" link to `#travel`.
3. Responsive grid of five ID-style cards. Each card: icon, document type, holder line with masked number,
   status pill, big countdown, thin validity bar driven by `pctLeft`, key dates, the plain-English headline and
   detail, the rule behind it (expandable official quote) and `ctx.h.sourceChip(source)`.
4. Inline edit: "Edit" swaps the card into a form. Date inputs; passport country as a select (Taiwan, China,
   India, Vietnam, Korea, Japan, Mexico, Brazil, Nigeria, Canada and more); masked numbers accept the last 4
   characters only and say so in the placeholder. I-94 has a "Duration of status (D/S)" toggle. The EAD card
   offers "Add OPT card" when empty and "Remove card" when present.
5. Save validates (real ISO dates, expiry after issue, program end after start, last-4 only), shows errors next
   to the fields, then calls `ctx.saveDocuments(newDocs)`, `ctx.rerender()` and `ctx.toast(...)`. Unknown keys
   in the stored object (for example a trip written by Travel check) are preserved.
6. Footer: privacy note ("stored only in this browser") and "Reset to demo data" (`ctx.resetDocuments()` +
   rerender + toast).

Status colors follow the app: `ok` = `--accent`, `warn` = `--amber` (same treatment as `.risk-high`),
`bad` = `--red` (same as `.risk-critical`), `none` = `--faint`. `.card`, `.btn`, `.pill`, `.risk-*`, `.src`,
`.page-head`, `.sub`, `.eyebrow` and `.field` are reused rather than restyled.

### Events and state

`mount(root, ctx)` delegates `click`, `submit`, `input` and `change` on the page's own container inside
`root`. `#main` survives every render while that container is replaced, so listeners never accumulate; nothing
is bound on `document`. Elements are addressed with `data-doc-*` attributes. Which card is being edited, its
draft values and its errors live in module state, so a rerender triggered elsewhere does not lose typing.

### Accessibility

- Real `<button>`s and `<a>`s; every input has a `<label>`; errors are tied to fields with `aria-describedby`
  and `aria-invalid`, and summarized in a `role="alert"` block.
- Focus moves into the form when it opens and back to the card's Edit button after Save or Cancel.
- Save and reset confirmations go through `ctx.toast`, which renders into the app's `#toasts`
  `role="status" aria-live="polite"` region.
- Status is never color alone: each pill and meter segment carries text.
- Works in `[data-theme="dark"]` and `[data-theme="light"]`, at 390px wide, and honors
  `prefers-reduced-motion`.

## Acceptance criteria

- [x] `npm test` passes, including `tests/documents.test.mjs`.
- [x] Passport with 5 months left: Taiwan is `ok` and cites `SIX_MONTH_SOURCE`; Vietnam is `warn`.
- [x] Expired visa: `warn` with the exact sentence above when there is no trip; `bad` with a trip to Taiwan;
      `warn` citing `avr` for a 10-day trip to Mexico.
- [x] I-20 signature that expires before the trip's return is `warn`; 6-month validity when an EAD exists.
- [x] `D/S` I-94 is `ok` with headline "Duration of status" and a `#watch` link.
- [x] EAD unemployment: 59 days `ok`, 60 `warn`, 90 `bad`; no EAD is `none`.
- [x] Demo `DOCUMENTS` at `2026-12-08` produce exactly `doc-passport-renew` (2027-09-14) and
      `doc-visa-appointment` (2026-12-08, critical, steps mention "AIT Taipei"), and no I-20 signature item.
- [x] `http://localhost:5173/#docs` renders the strip and five cards with no console errors.
- [x] Edit -> Save updates the countdowns, persists across reload, and shows a toast; invalid input is blocked
      with a message; Reset restores the demo data.
- [x] The visa warning appears on Today and lowers the Status Shield.
- [x] Repeated renders do not multiply event handlers (one save per click).
- [x] Light theme, dark theme and a 390px viewport all lay out without overflow.

## Verification (2026-12-07)

- `npm test`: 71 pass, 0 fail (25 of them in `tests/documents.test.mjs`).
- Headless Chrome driven with real mouse and keyboard input against `http://localhost:5173/#docs`: render,
  edit, validation errors, save (exactly one `anchor.documents` write per click after repeated rerenders),
  add/remove OPT card, D/S toggle, reset, Escape, focus return, light and dark themes, 390px with no
  horizontal overflow. No console errors, warnings or exceptions.
- Checked by reading `web/app.js` rather than by clicking: saved documents reload from `anchor.documents`
  on startup, and the Status Shield is computed from the same item list the document items feed.

## Known gap outside this page's files

`rule-travel-sig` and the OPT deadlines in `web/engine/rules-engine.js` read `PERSONA`, not the stored
documents. Editing the I-20 dates here updates this page and Travel check, but not those Today items.
