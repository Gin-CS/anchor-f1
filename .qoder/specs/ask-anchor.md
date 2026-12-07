# Ask Anchor (route `#ask`)

A chat where an F-1 student asks a question in plain words and gets a short answer grounded only in
Anchor's official rule library (`web/data/rules.js`) and their own deadlines, with a citation on every
substantive answer. Live answers come from the Qoder CLI through the Node server. The static site
(GitHub Pages) and every failure path use an offline retrieval engine that returns the same shape.

## Principles

- **No citation, no answer.** If nothing in the library matches, Anchor says so and points to the DSO.
  It never invents a rule. The server enforces this on model output too.
- **Code owns ids and dates.** Citations and related deadlines are ids validated against the library and
  the student's items. Dates shown in the UI come from the items, never from model text.
- **Honest confidence.** "high" needs at least one citation and only `verified` sources. Anything else is
  "check-with-DSO".
- **Honest engine badge.** Each answer says which engine produced it and how long it took. A fallback
  shows its reason.

## Result shape (both engines)

```js
{ answer: string,                 // <= ~120 words, plain English
  citations: [ruleId],            // only ids in the rule library
  related: [itemId],              // only ids of the student's items
  confidence: "high" | "check-with-DSO",
  engine: "qoder" | "offline",
  ms?: number, reason?: string }  // server/client extras
```

## Files (the only ones this task touches)

| File | Change |
| --- | --- |
| `web/engine/ask-offline.js` | New. Pure, no DOM. `answerOffline`, `sanitizeAskResult`, `buildProfile`, `NO_MATCH_ANSWER`. Imported by browser and server. |
| `server/server.mjs` | Add `POST /api/ask` route + `handleAsk` + `buildAskPrompt`. `/api/agent` untouched. |
| `web/engine/agent.js` | Add exported `askAnchor(question, context)`. Existing exports untouched. |
| `web/features/ask.js` | Replace placeholder. Exports `meta`, `view`, `mount`, `items`. |
| `web/features/ask.css` | Styles, scoped under `.ask-*`. |
| `tests/ask.test.mjs` | New `node:test` suite. |

## 1. Offline engine (`web/engine/ask-offline.js`)

`answerOffline(question, { rules, items, documents, today, profile? })`

1. Normalize: lowercase, join form ids (`I-20` -> `i20`, `1040-NR` -> `1040nr`), strip punctuation,
   plural stemming, synonym groups (work/job, hours/hrs, travel/trip/fly/home, expire/expired, move/moved,
   apply/file, graduate/completion, tax/taxes ...), stopwords.
2. Score each rule: full keyword match 4 (multi-word phrase 6), title word 2, summary word 1. Quotes are
   not scored. Small intent boosts: "no income" -> `form-8843`.
3. Personal-fact boosts for travel questions: visa stamp expired or expiring before return -> `visa-stamp`,
   I-20 signature lapsing before return -> `i20-travel`.
4. Select the top rule plus at most one more scoring >= 50% of the top. Below the minimum score: no match.
5. Answer = rule summaries + matching personal facts (visa expiry, I-20 signature date, planned trip,
   campus hours, program end, internship/CPT, wages) + the next related deadline with its date.
6. `related` = up to 3 of the student's items whose `ruleId` is cited, upcoming first.
7. Confidence "high" only if the top score is strong and every cited source is `verified`.

`sanitizeAskResult(raw, rulesById, itemIds)` trims the answer to ~120 words (ending on a sentence when
possible), drops citations not in `rulesById` and related ids not in `itemIds`, dedupes, and defaults
confidence to "check-with-DSO" (also downgrades "high" with no citation or an unverified source).

`buildProfile(persona, documents)` returns the small flat fact object sent to the server.

## 2. Server (`POST /api/ask`)

- Body: `{ question (1-500 chars), today? (YYYY-MM-DD), profile? (object), items? (<= 30 of {id,title,date,ruleId}) }`.
  Bad input -> 400 with `{ error }`. Oversized body -> 413 (existing `readJsonBody`).
- Prompt: rule library (id, title, summary, quote, source status), the student's facts and deadlines, and
  the question fenced as untrusted data. Instructs: answer only from these, <= 120 words, strict JSON
  `{ answer, citations, related, confidence }`, decline when the library does not cover it.
- CLI call identical to the agent route: `runCli(["qodercli","-p",prompt,"--tools","","-o","json","--no-session-persistence"], 60 s)`.
- Parse with `extractCliText` + `parseModelJson`, clean with `sanitizeAskResult`. No valid citation ->
  the fixed no-match text. Respond `{ ...clean, engine: "qoder", ms }`.
- Any failure (CLI missing, timeout, bad JSON, empty answer) -> HTTP 200 with the offline answer,
  `engine: "offline"`, a short `reason`, and `ms`. A fresh failed health probe skips the CLI entirely.

## 3. Client (`askAnchor` in `web/engine/agent.js`)

POST `api/ask` with an `AbortController` timeout of 70 s. Network error, non-200, non-JSON or an empty
answer -> `answerOffline` with the same context. A 404/405/501 marks the endpoint absent for the session
so the static site answers instantly afterwards. The response is re-sanitized in the browser.

## 4. UI (`web/features/ask.js`, `web/features/ask.css`)

- Header with engine badge and a Clear button (shown once there is a conversation).
- Empty state: short intro + the 5 suggested question chips; a click asks the question.
- Thread: user bubbles and Anchor answers. An answer shows text, citation rows (rule title +
  `ctx.h.sourceChip(rule.source)`), an expandable "official wording" with the rule quotes, related
  deadlines (date, relative days, link to `#today`), a confidence tag ("Grounded in N official rules" /
  "Check with your DSO") and an engine badge ("Qoder · live · 18s" / "Offline engine").
- Waiting: typing dots + "Thinking with Qoder…" + elapsed seconds when live; offline answers are instant.
- Input disabled while a question runs. Enter sends, Shift+Enter adds a newline. 500 character limit.
- Conversation, draft and pending state live in module-level variables, so they survive re-renders and
  route changes. If the answer lands while the student is on another page, a toast says so.
- After an answer only the thread is repainted and the new answer is scrolled into view.
- Footer: "Answers come only from the cited official rules. Not legal advice."
- Accessibility: labelled textarea and buttons, thread is `role="log"` with `aria-live="polite"`, timer is
  hidden from screen readers, focus returns to the input, reduced motion respected.
- Uses `ctx.agent?.askAnchor` when present, else `answerOffline` directly. Sends open `ctx.baseItems()`
  (max 30) and `buildProfile(ctx.persona, ctx.documents)`.
- Event delegation on `root` inside `mount`, rebound safely on every render. Uses `data-ask*` attributes
  so it never collides with the global `data-act` handler in `app.js`.

## Acceptance criteria

1. `npm test` passes, including `tests/ask.test.mjs`.
2. Offline top citation: work hours -> `on-campus-20`; travel home with an expired visa -> `visa-stamp`;
   OPT -> `opt-window`; address -> `sevis-address`; taxes with no income -> `form-8843`;
   passport -> `passport-validity`.
3. An unrelated question returns the honest no-match answer with no citations and "check-with-DSO".
4. `sanitizeAskResult` drops unknown rule and item ids and trims long answers to ~120 words.
5. `curl -X POST localhost:5173/api/ask` with `{"question":"Can I work 25 hours on campus?","today":"2026-12-08","items":[]}`
   returns 200 with a non-empty answer, valid citations and an `engine` field.
6. Bad input (missing question, 501+ chars, 31+ items, bad date, non-object profile) returns 400.
7. `/api/agent` behaves exactly as before.
8. `#ask` renders in light and dark themes and at 390px width, with no console errors.
9. Each of the 5 chips produces an answer with at least one citation chip.
10. The conversation survives navigating to another route and back; Clear empties it.
11. With no server (static hosting) every question is answered by the offline engine and labelled so.
