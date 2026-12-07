Polish pass on Anchor's existing screens before the final judging. An independent UI review found the issues below. Fix all of them carefully, keeping the current visual language (dark-first teal design, Inter font). This is a hackathon finalist judged by Qoder's engineers.

FIRST: write your plan to .qoder/specs/polish-pass.md (one line per issue with the intended fix), then implement it.

YOU OWN ONLY: web/app.js, web/styles.css, web/palette.js, web/index.html, web/print.css. Do NOT edit web/features/*, web/engine/*, server/*, web/data/* or tests (other agents are working there in parallel). In web/app.js do not change featureCtx(), featureItems(), baseItems(), the FEATURES wiring in render(), or the TODAY/demo-clock line.

Issues (severity, route, fix):
1. HIGH Money + Watcher: `.progress` is defined twice in styles.css; the agent loading bar rules (~line 1954) override the scholarship/relevance bars (~line 1455), so bars slide over text forever. Rename the loading bar to `.run-progress` (CSS + app.js markup) so data bars show their real percent again.
2. HIGH Inbox desktop: after Run finishes, results start below the fold. Smoothly scroll the Results header into view when results render (respect prefers-reduced-motion).
3. HIGH Inbox: "Add all to timeline" is a weak ghost button while per-row "Add to timeline" buttons are solid. Make "Add all" the primary button and the per-row buttons secondary/ghost.
4. HIGH all routes: toasts render under the floating ⌘K chip (.toasts styles.css ~1692, .ak-hint in palette.js). Move toasts above it (e.g. bottom: 64px) or hide the chip while a toast shows.
5. HIGH Today/Money/About desktop: the floating ⌘K chip covers content (a Done checkbox on Today, the Tuition Status value on Money). Move the chip into the sidebar footer (static, not floating) on desktop and hide it on touch devices; add bottom padding to .main as a safety net.
6. MED: "Skip to content" (href="#main") triggers the hash router and lands on Today. preventDefault and focus #main (tabindex=-1).
7. MED What-if phone: edits give no visible feedback because "What changed" is ~2 screens below. Under 760px add a compact sticky summary (e.g. "2 deadlines moved · OPT window Feb 13 – Jul 13") or put the results first.
8. MED What-if: CPT switch label "Not yet" sits ~8px below the switch; align with flex. In light mode the off switch track is nearly invisible; give it a visible border.
9. MED Inbox phone: hide desktop keyboard hints ("/ to focus · ⌘ Enter to run") under @media (hover:none).
10. MED Today phone: the Status Shield ring card fills the first screen; make it compact (ring + score list side by side, smaller) so "Next 3 moves" is visible above the fold.
11. MED copy: "Open deadlines 13 of 13" -> "13 open"; "Paste something" -> "Add from email"; the nav "/" key badge looks like a count (style it as a keyboard hint <kbd> or drop it); the "Demo data" source chip on timeline cards looks like a button (make it a quiet label).
12. MED consistency: format all visible dates with the shortDate/when helpers (no raw ISO like 2026-12-12 in body text of result cards), and show the rule-engine risk (riskOf) for an agent result once it is added so the same deadline never shows two different risk levels.
13. LOW light mode: amber text is low contrast on white ("Autopay off", "4 DAYS"); set the light-theme amber to about #b45309 or darker so text is at least 4.5:1.
14. LOW phone: Done checkboxes are 20px; make the whole Done label the tap target (min-height 44px). Filter chips at least 36px tall.
15. LOW: #timeline should alias to Today and scroll to the timeline section instead of silently showing Today's top.
Quick wins:
16. Clicking a sample chip in the Inbox highlights it and runs the agent immediately.
17. After "Add all", the toast includes a "View on Today" link; Today scrolls to and briefly highlights the newly added items (state.fresh already exists).
18. Money cards: percent and bar on one line ("67% · Draft 2 of 3").
New for this round:
19. The nav now has 9 routes (Today, My Documents, Agent Inbox, Ask Anchor, Travel check, What-if, Money, Watcher, How it's built). Group them in the desktop sidebar with small section labels ("Your status": Today, My Documents, Travel check; "Agent": Agent Inbox, Ask Anchor, Watcher; "Plan": What-if, Money; "About": How it's built). On phones (<=760px) keep a bottom bar with the 4 most used (Today, Docs, Inbox, Ask) plus a "More" button that opens a sheet with the rest. Every route must stay reachable by keyboard.
20. Command palette (palette.js): make sure it lists the new routes (My Documents, Travel check, Ask Anchor) and an action "Ask Anchor a question" that opens #ask.
21. The sidebar brand area should show a small "Demo clock · Tue, Dec 8, 2026" line under "Demo data · fictional student" (read the date from the TODAY constant; when ?clock=live is used, show "Live clock").

Check your work: run `npm test` (must stay green), open http://localhost:5173 (server already running) at 1440x900 and 390x844 in light and dark, visit every route, run the Inbox sample, and confirm no console errors. Reply with the list of issues fixed (by number), anything you could not fix and why, and the files changed.
