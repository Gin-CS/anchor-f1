# Polish pass plan

Scope: `web/app.js`, `web/styles.css`, `web/palette.js`, `web/index.html`, `web/print.css` only.
Not touched: `web/features/*`, `web/engine/*`, `server/*`, `web/data/*`, tests, and in `app.js` the functions `featureCtx()`, `featureItems()`, `baseItems()`, the FEATURES wiring in `render()` and the `TODAY` line.

## Issues (one line each)

1. HIGH progress bars: rename the agent loading bar to `.run-progress` (CSS, `app.js` markup, reduced-motion rule, `print.css`) so `.progress` is only the data bar and shows its real width.
2. HIGH Inbox results below the fold: give the Results header an id and, when a run finishes with results, `scrollIntoView` it (smooth, or instant under `prefers-reduced-motion`); move focus there if focus was lost.
3. HIGH Inbox button hierarchy: "Add all to timeline" becomes `btn-primary`; per-row "Add to timeline" becomes the plain secondary `btn`.
4. HIGH toasts under the ⌘K chip: the chip stops floating (see 5), so nothing sits in the toast corner any more; toasts keep their own z-index above the mobile bar.
5. HIGH floating ⌘K chip covers content: `palette.js` mounts the chip into a `[data-palette-slot]` in the sidebar footer as a static full-width "Search commands ⌘K" button; hidden under `(hover: none)` and <=760px; `.main` gets extra bottom padding.
6. MED skip link: intercept the click, `preventDefault`, focus and scroll to `#main` so the hash router never sees `#main`.
7. MED What-if phone feedback: add a sticky one-line summary under 760px ("2 deadlines moved · OPT window Feb 13 – Jul 13") that updates and pulses on every edit and jumps to "What changed" when tapped.
8. MED CPT switch: make `.field label.switch` a real flex row (the `.field label` block rule was overriding it) so the text is vertically centred; give the off track a visible border in light mode.
9. MED Inbox phone: wrap the "/ to focus · ⌘ Enter to run" hint and hide it under `(hover: none)` and <=760px.
10. MED Today phone: compact Status Shield under 760px (96px ring beside the state and reasons, smaller type, one-line reasons) so "Next 3 moves" is above the fold.
11. MED copy: stat becomes "Deadlines · 13 open"; "Paste something" becomes "Add from email"; the nav "/" badge becomes a keycap-styled `<kbd>`; the "Demo data" source becomes a borderless quiet label.
12. MED consistency: a `humanDates()` helper rewrites raw ISO dates in engine/agent text (title, why, steps, trace) through `shortDate`; result cards show the risk of the matching timeline item (rule-engine `riskOf`) and say "On timeline" when the deadline already exists; Today's eyebrow date reads the demo clock instead of the real date.
13. LOW light-mode amber: light theme `--amber` becomes `#b45309`; add `--amber-text` / `--red-text` tokens and replace hard-coded `#fbbf24` / `#fb7185` text colours (CSS and inline styles) so text is at least 4.5:1.
14. LOW phone tap targets: `.done-toggle` min-height 44px with padding, the bare checkbox in "Next 3 moves" gets an enlarged hit area, filter and sample chips become 36px tall under 760px.
15. LOW `#timeline`: alias to Today in `route()` and scroll to the Timeline section header after render.
16. Quick win: clicking a sample chip marks it pressed, fills the textarea and runs the agent at once (palette "Run agent on" just clicks the chip); chips ignore clicks while a run is in flight.
17. Quick win: "Add all" (and single add) toasts carry a "View on Today" link; `state.fresh` now survives until Today renders, and the link scrolls to and flashes the new items.
18. Quick win: Money scholarship rows show the bar and "67% · Draft 2 of 3" on one line.
19. New nav: desktop sidebar grouped under "Your status", "Agent", "Plan", "About" labels; <=760px bottom bar shows Today, Docs, Inbox, Ask plus a "More" button that opens a keyboard-operable sheet (focus moves in, Tab is trapped, Esc and backdrop close, focus returns) with the other five routes.
20. Palette: add "Go to My Documents", "Go to Ask Anchor", "Go to Travel check" in sidebar order and an "Ask Anchor a question" action that opens `#ask` and focuses its first text field.
21. Demo clock: a "Demo clock · Tue, Dec 8, 2026" line under the "Demo data · fictional student" badge (sidebar footer and phone header), read from `TODAY`; shows "Live clock · <date>" with `?clock=live`.

## Supporting changes

- `render()` keeps keyboard focus on the same control after an in-place re-render (filter chips, Done checkboxes, sample chips), since the new flows re-render more often.
- Sidebar becomes scrollable on short viewports now that it holds nine routes, four labels and the command button.
- `print.css` hides the new chrome (`.run-progress`, More sheet, sticky summary).

## Verification

- `npm test` stays green.
- Headless Chrome at 1440x900 and 390x844, light and dark, every route, Inbox sample run, console checked for errors.
