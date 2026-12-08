# Changelog

The version judged at the Berkeley AI Builders Hackathon (Dec 4, 2026) is tagged
[`hackathon-final`](https://github.com/Gin-CS/anchor-f1/tree/hackathon-final). Everything below was added after
Anchor was named a top-10 finalist, as allowed for the final review ("minor improvements, fix bugs, or polish").
The core product is unchanged: paste text, the agent turns it into rule-grounded deadlines, the timeline and
Status Shield keep the student in status. The new pages plug into the same rule library and rule engine.

## Finalist round (Dec 7-8, 2026)

### Built by Qoder agents (Qoder desktop, Cantus High)

Four Qoder agent tasks ran in parallel in the Anchor workspace. Each wrote its plan and acceptance criteria to
`.qoder/specs/` before writing code, and each owned its own files through a plug-in slot per feature. The prompts
are in `docs/qoder-prompts/07` to `10`.

- **My Documents** (`web/features/docs.js`, `web/engine/documents.js`): passport, visa stamp, I-20, I-94 and EAD
  as ID-style cards with countdowns, plain-English meaning, the official source, inline editing, and deadlines that
  flow into Today and the Status Shield.
- **Travel check** (`web/features/travel.js`, `web/engine/travel.js`): a trip in, a go / no-go verdict out. Checks
  the six-month passport rule (with ICE's exemption list), the visa stamp versus automatic visa revalidation, the I-20
  travel signature, the five-month absence limit, the program end date and the I-94. Gives a dated fix plan and drafts
  the email to the DSO.
- **Ask Anchor** (`web/features/ask.js`, `web/engine/ask-offline.js`, `/api/ask`): questions in plain words, answers
  only from the rule library and the student's own dates, a citation on every answer. Live answers come from the
  Qoder CLI; the public site and any failure use an offline retrieval engine with the same output.
- **Polish pass**: 15 issues from an independent UI review fixed (progress bars over text, results below the fold,
  toasts under the command chip, skip link, contrast, tap targets), grouped navigation for nine pages, a phone
  "More" sheet and a demo-clock line.

### After the Qoder credits ran out

The 3,500 Qoder credits (300 plan + 3,200 add-on) were used up at about 3:50 PM on Dec 7, partway through the
polish task's final check. The rest was finished outside Qoder:

- **Review fixes** from an independent code and UI review: honest "Offline engine" status when live AI is
  unavailable (no raw error text), one due date per task across pages, no duplicate items when a fix plan is added,
  a Status Shield where risks compound instead of dropping to zero, automatic-revalidation limits (unexpired I-94,
  excluded nationalities), the timeline follows edited documents, and the public site no longer calls a server it
  does not have.
- **中文 / English toggle** for the whole interface. Official terms (F-1, OPT, I-20, SEVIS, DSO...) stay in
  English, and model answers are not machine-translated.
- **Four ICE travel rules** added to the library (18 rules now), each quoted from https://www.ice.gov/sevis/travel.
- **Demo clock**: the fictional story is pinned to Tue, Dec 8, 2026, so judges see the same situation whenever they
  open the app (`?clock=live` uses the real date).

- **Calmer interface** after a design review: a light paper look by default (dark mode stays one click away),
  plain page titles that match the sidebar, status shown as colored text instead of badges, one timeline list
  instead of separate boxes, no gradients or glows, and wording made consistent across pages.
- **Calendar page**: every deadline on a month view, a day panel with the reason and official source, the next
  30 days, and one-click **Add to Google Calendar** for any deadline (no sign-in), plus **Add all** as a file.
- **Email your DSO** from Today: the most urgent task opens Travel check's drafted email to the advisor.
- **Plain-English terms**: the first DSO, I-20, OPT, SEVIS, D/S, EAD or AIT on a page explains itself on hover.
- **Fixes**: the Status Shield's listed deductions now add up to the score, "Overdue" is readable in the light
  theme, and the countdown colors match the status labels.

### Tests

13 at the hackathon, 100 after this round, all passing (`npm test`).
