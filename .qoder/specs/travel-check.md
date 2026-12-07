# Travel check (route `#travel`)

A student enters a trip and gets a go / no-go verdict. Every check cites a rule from `web/data/rules.js`,
every failure comes with a dated fix, and the page drafts (never sends) an email to the DSO.

## Files (the only ones this task touches)

| File | Role |
| --- | --- |
| `web/engine/travel.js` | Pure functions, no DOM: `travelCheck`, `draftDsoEmail`, `addBusinessDays` |
| `web/features/travel.js` | Feature module: `meta`, `view(ctx)`, `mount(root, ctx)`, `items(ctx)` |
| `web/features/travel.css` | Page styles, built on the tokens in `web/styles.css` |
| `tests/travel.test.mjs` | `node:test` suite for the engine |

## Engine

`travelCheck({ documents, trip: { destination, depart, return }, today, programEnd })` returns
`{ verdict, headline, checks, fixPlan, summary, error }`.

Checks, in display order:

| id | Rule cited | Pass when | Otherwise |
| --- | --- | --- | --- |
| `passport` | `passport-validity` | Expiry is at least 6 months after the return date. If `passport.country` is in `SIX_MONTH_EXEMPT`, expiry only has to reach the return date (cites `SIX_MONTH_SOURCE`). The detail says which of the two rules applied. | fail, fix "Renew your passport" due 30 days before departure |
| `visa` | `visa-stamp`, or `avr` when revalidation is in play | Visa is valid on the return date, or automatic revalidation applies: destination in `AVR_DESTINATIONS`, trip under 30 days, and a valid I-20 signature. | fail, fix "Book a visa appointment" (names `visa.issuedAt` when the destination is the passport country) due 7 days before departure. If only the signature blocks revalidation, the fix points at the signature instead. |
| `i20` | `i20-travel` | Signature date + 12 months (6 if `documents.ead` exists) reaches the return date. | fail, fix "Request a new travel signature" due 10 business days before departure |
| `absence` | `five-month-absence` | Return is within 5 calendar months of departure. | fail, fix "Shorten the trip or get a new I-20 plan from your DSO" |
| `program-end` | `opt-window` | Return is on or before the program end date. | warn: re-entry after the program ends needs OPT and an EAD |
| `i94` | `avr` (ICE asks for an unexpired I-94) or 8 CFR 214.2(f)(5) | `admitUntil` is `D/S`, with a note. | warn when it is a fixed date before the return, or missing |

Rules of thumb:

- Verdict: any fail is `no-go`, else any warn is `caution`, else `go`.
- Headline: "Fix 2 things before you fly", "Check 1 thing before you fly", "Ready to travel".
- A missing or malformed document date is a `warn` that asks the student to fill it in under My Documents. It never throws.
- Missing or reversed trip dates return `error` with no checks, so the page can ask for dates instead of showing a false verdict.
- Fix due dates are clamped to today, so a date that has already passed reads "today" and the detail says to ask for expedited handling.
- Country matching ignores case and surrounding spaces.

`fixPlan` holds one timeline item per fix plus a "Pack your re-entry documents" item the day before departure,
sorted by date. Shape matches rules-engine items: `id` (`trip-<key>-<date>`), `title`, `date`, `category: "immigration"`,
`severity`, `ruleId`, `source`, `why`, `steps`, `origin: "travel"`. The due date is part of the id so that a changed
trip produces new items instead of being silently dropped by `ctx.addItems` (it dedupes on id).

`draftDsoEmail({ persona, documents, trip, checks })` returns `{ subject, body }`: plain professional English,
trip dates, the signature request (or a confirmation request when the signature is fine), a short list of other
open issues, and `[your SEVIS ID]` when the stored ID is masked or absent.

## Page

1. Page head with eyebrow, title and one-line explanation.
2. Trip form: destination select (Taiwan, China, India, Vietnam, Korea, Japan, Mexico, Canada, Bahamas, United Kingdom, Other),
   depart date, return date. Prefilled from `ctx.documents.trip`. Any change saves through `ctx.saveDocuments` and
   re-renders only the results region, so the field being edited keeps focus.
3. Verdict banner: red no-go, amber caution, green go. Headline, "N checks passed, M to fix", days until departure and trip length.
4. Trip strip: a small track from today to the return date showing the trip span and where each document expiry falls.
5. Checklist: status icon with a text label, check label, one-line detail, source chip, and the fix with its due date.
6. Fix plan card: items in date order, "Add fix plan to timeline" calls `ctx.addItems(fixPlan)`, shows a toast,
   and switches to a disabled "Added" state. The state is derived from `ctx.baseItems()`, so it survives a reload.
7. "Draft email to DSO": a native `<dialog>` opened with `showModal()`, labelled subject and body fields that can be edited,
   "Copy" (Clipboard API, falling back to `execCommand`) and "Close". Nothing is ever sent.
8. Hint: "Try it: change the passport country in My Documents", linking to `#docs`.

`items(ctx)` returns `[]`. `mount` attaches listeners to the page's own wrapper element, which is recreated on every
render, so nothing accumulates on `#main` or `document`.

## Acceptance criteria

Engine (covered by `tests/travel.test.mjs`):

- [x] Demo `DOCUMENTS`, today 2026-12-08, Taiwan Dec 19 to Jan 12: `no-go`, exactly `visa` and `i20` fail, `passport` passes under the exemption rule, headline "Fix 2 things before you fly".
- [x] Same trip, passport country Vietnam, expiry 2027-05-01: `passport` fails under the six-month rule.
- [x] 10-day Mexico trip with an expired visa and a valid signature: `visa` passes and cites `avr`.
- [x] Mexico trip with an expired visa and an expired signature: `visa` fails, and the plan has no visa appointment item.
- [x] 6-month trip: `absence` fails.
- [x] Return after program end: `program-end` warns and cites `opt-window`; verdict is `caution` when nothing fails.
- [x] All documents valid: `go`, headline "Ready to travel", no failing checks.
- [x] `fixPlan` dates are ISO, not before today, not after departure, sorted ascending; ids start with `trip-`; every item has `origin: "travel"` and a source.
- [x] The signature fix is due 10 business days before departure when that date is still ahead.
- [x] Missing trip dates or a return before departure give `error` and no checks.
- [x] `draftDsoEmail` includes both trip dates, the SEVIS placeholder, the signature request, and the visa issue.
- [x] `npm test` passes.

Page (checked in the browser at `http://localhost:5173/#travel`):

- [x] Renders with no console errors.
- [x] Changing destination or a date updates the verdict without a submit button and without losing focus; the trip is still there after a reload.
- [x] "Add fix plan to timeline" adds the items to Today, shows a toast, and the button reads "Added".
- [x] The email dialog opens, traps focus, closes on Esc and on "Close", and "Copy" puts subject and body on the clipboard.
- [x] Readable in light and dark themes, usable at 390px wide, every control has a visible label and focus ring.
- [x] Status is never conveyed by colour alone.
