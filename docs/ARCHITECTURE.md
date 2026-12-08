# Anchor — Architecture

Anchor is a buildless static site (`web/index.html` + ES modules) with an optional Node server
(`server/server.mjs`). The browser pipeline is identical in both modes; only *who* performs
Extract / Classify / Plan changes: the Qoder CLI on the server, or the deterministic extractor
in the browser. Grounding and every legal deadline computation are always local code.

## 1. The pipeline

```mermaid
flowchart TD
    IN["Input - pasted DSO email, offer letter, loan notice, scholarship page"] --> EX
    EX["Extract - dated obligations, amounts, actors"] --> CL
    CL["Classify - immigration / tax / money / scholarship / academic / employment"] --> GR
    GR["Ground - rules.js: 20 official rules, each with a primary source"] --> RS
    RS["Reason - rules-engine.js: federal date math, conflicts, risk"] --> PL
    PL["Plan - 2-3 concrete next steps per item"] --> TL["Timeline + Status Shield + .ics export"]

    subgraph LIVE["Engine A - live, npm start"]
        direction LR
        L1["agent.js: POST /api/agent"] --> L2["server.mjs: buildPrompt() with rule summaries"]
        L2 --> L3["spawn qodercli -p -> strict JSON"]
        L3 --> L4["parseModelJson -> normalizeItems: re-ground ruleId, validate date"]
    end

    subgraph OFFLINE["Engine B - offline, static site"]
        direction LR
        O1["agent.js: runOffline()"] --> O2["extract.js: regex dates, keyword classify, matchRule()"]
        O2 --> O3["derivedItems(): +10d SEVIS, -30d CPT, +12mo signature"]
    end

    EX -. "model reads messy text" .-> L1
    EX -. "deterministic fallback" .-> O1
    GR -. "local source reattached in both" .-> L4
    RS -. "full math runs offline" .-> O3
```

Both engines return the same item schema — `title, date, category, severity, ruleId?, source?,
why, steps[], amount?, evidence` — so `web/app.js` renders, persists (localStorage) and exports
`.ics` without knowing which engine answered.

## 2. One Agent Inbox run, with the server

```mermaid
sequenceDiagram
    autonumber
    actor U as Mei (demo)
    participant W as app.js
    participant A as engine/agent.js
    participant S as server/server.mjs
    participant Q as qodercli -p

    U->>W: paste text, click Run
    W->>A: runAgent(text, today)
    A->>S: GET /api/health
    S->>Q: probe, 30s cap, cached 5 min
    Q-->>S: OK
    S-->>A: {engine}
    alt engine = qoder
        A->>S: POST /api/agent {text, today}
        S->>S: loadRules() -> buildPrompt()
        S->>Q: spawn qodercli -p ... -o json (90s cap)
        Q-->>S: items + trace as JSON
        S->>S: parseModelJson -> normalizeItems -> sort, dedupe
        S-->>A: 200 {engine, items, trace}
    else probe failed, POST error or timeout
        A->>A: extractOffline(text) - same schema
    end
    loop 5 steps: Extract, Classify, Ground, Reason, Plan
        A-->>W: onStep(status, detail)
    end
    W->>U: result cards, Add to timeline -> Status Shield
```

The browser animates the five trace steps while the request is in flight (`web/engine/agent.js:93`),
then replaces each line with the engine's own trace text. Offline mode produces its trace from the
extractor's real counts (`web/engine/extract.js:676`).

## 3. The Federal Register watcher

- Route `GET /api/watch` (`server/server.mjs:716`) → `getWatch()` (`:515`): 10-minute cache, single
  in-flight fetch.
- Two keyless Federal Register queries (`:432`) — `"Optional Practical Training"` and `"F-1" student`
  — `order=newest`, `per_page=5`, each with a 10 s `AbortSignal` (`:475`).
- `Promise.allSettled`: one dead feed still yields results; if both fail it logs and returns `[]`
  (HTTP 200, no negative caching).
- `mapDocument` (`:440`) scores each hit: base 10 plus weights for `duration of status` 24,
  `practical training` 20, `OPT` 18, `SEVIS` 16, `F-1` 14, `students` 6, clamped 0–100. Matched
  labels generate the "why this matters to you" sentence. Results are deduped by document number,
  sorted by relevance then date, and filtered at 40 (`:512`) because the F-1 query also returns
  unrelated agency notices.
- The client (`web/app.js:117`) seeds the feed with `WATCH_SEED` (`web/data/rules.js:174`): the
  Nov 16, 2026 court vacatur of the duration-of-status rule ("Appeal watch") and the Oct 8, 2026 OPT
  fee notice. Live results merge at boot and on Scan (`web/app.js:903`), deduped by id or URL.
- On the static site `/api/watch` does not exist, so the watcher is seed-only (`fetchWatch()` returns
  `[]`); the "proactive" scan is server-only.

## 4. Rule library (20 rules)

| # | Rule id | Category | Severity | Primary source (status) |
| - | ------- | -------- | -------- | ----------------------- |
| 1 | `opt-window` | employment | critical | Study in the States (DHS) (verified) |
| 2 | `opt-30day-dso` | employment | critical | Study in the States (DHS) (verified) |
| 3 | `opt-unemployment` | employment | critical | Study in the States (DHS) (verified) |
| 4 | `stem-opt` | employment | critical | Study in the States (DHS) (verified) |
| 5 | `grace-60` | immigration | critical | 8 CFR 214.2(f)(5) (check) |
| 6 | `sevis-address` | immigration | critical | Study in the States (DHS) (verified) |
| 7 | `i20-travel` | immigration | high | Study in the States (DHS) (check) |
| 8 | `full-time` | academic | critical | 8 CFR 214.2(f)(6) (verified) |
| 9 | `cpt-auth` | employment | critical | Study in the States (DHS) (verified) |
| 10 | `cpt-timing` | employment | high | Study in the States (DHS) (verified) |
| 11 | `unauthorized-work` | employment | critical | 8 CFR 214.1(e) (check) |
| 12 | `on-campus-20` | employment | critical | 8 CFR 214.2(f)(9)(i) (verified) |
| 13 | `form-8843` | tax | high | IRS Form 8843 (check) |
| 14 | `1040nr` | tax | high | IRS 1040-NR instructions (verified) |
| 15 | `fafsa` | money | medium | Federal Student Aid (check) |
| 16 | `h1b` | employment | high | USCIS bulletin (verified) |
| 17 | `passport-validity` | immigration | critical | ICE SEVP: Travel (verified) |
| 18 | `visa-stamp` | immigration | critical | ICE SEVP: Travel (verified) |
| 19 | `avr` | immigration | high | ICE SEVP: Travel (verified) |
| 20 | `five-month-absence` | immigration | high | ICE SEVP: Travel (verified) |

`verified` = rule text read on the official page; `check` = widely published, confirm with the DSO.
`deriveDeadlines()` uses 8 of these directly; the rest are grounded by matching in both engines.

## 5. Design decision: the model reads messy text, code does federal date math

Inputs are unstructured prose: emails that say "your flight is on December 19", offers with a bare
start date, statements with two amounts. Extraction, classification and step planning are language
tasks, so a model is the right tool. Deadlines are arithmetic with legal consequences, so a model is
the wrong tool.

- **Model (live engine):** `buildPrompt()` (`server/server.mjs:192`) passes the rule id, title,
  category and summary, wraps the message as untrusted data (`:208`), and demands strict JSON. The
  model proposes the obligation, category, steps and a `ruleId`.
- **Code:** `web/engine/rules-engine.js` owns calendar math — UTC `addDays`/`addMonths` with month-end
  clamping (`:19`), −90/+60-day OPT window, +10-day SEVIS address, 12/6-month travel signature,
  −30-day CPT, the 90-day unemployment clock and April 15 (`deriveDeadlines`, `:63`) — plus
  `statusShield()` (`:185`) and `riskOf()` (`:205`), all pure and unit-tested.
- **Source integrity:** the model never supplies a citation. The server maps its `ruleId` back
  through the local library (`normalizeItems`, `server/server.mjs:344`) and drops unknown ids; the
  offline `matchRule()` (`web/engine/extract.js:162`) picks from the same array.
- **Why:** a fabricated citation or an off-by-one legal date is catastrophic and unauditable; code is
  testable (215 tests), reproducible offline, and identical on the static link, so the demo cannot
  give a different answer because the venue Wi-Fi died.
- **Honest boundary:** in live mode the model still proposes each item's *date*; the server validates
  that it is a real calendar date but does not run `rules-engine` on it. The hard "code does the
  math" guarantee is exact for the offline engine and for every derived rule — see risk 5 in §7.

## 6. Testing

| File | Covers |
| ---- | ------ |
| `tests/rules-engine.test.mjs` (7) | OPT window −90/+60; SEVIS address +10; travel signature flips to critical when the return is after expiry (plus a before-expiry control); CPT −30; >20 h critical while 20 h is allowed; `addMonths` month-end clamp; `statusShield` stays 0–100 and drops for an overdue critical item |
| `tests/extract.test.mjs` (6) | End-to-end on the five persona samples: DSO → address 2026-12-12; scholarship → 2027-01-09 with $4,000 and "Pacific Rim"; offer → CPT 2027-04-26 and signing 2026-12-18; tax → 2027-04-15 grounded to `1040nr`/`form-8843`; loan → $412 on 12-15 and $25 on 12-25. The shared helper also asserts a 5-line trace, `origin: "agent"`, 2–3 steps per item, and date sorting + dedupe |
| `tests/index.js` | Re-exports both suites so `node --test tests/` runs everything |

Run: `npm test` — 215 tests total (rule engine, extractor, server gateway, documents, travel, ask, calendar, 中文).

## 7. Demo-readiness review

Read against the current tree; line numbers may drift while teammates edit.

| # | Risk | Where | Suggested fix |
| - | ---- | ----- | ------------- |
| 1 | Cold start: the browser gives the health check 10 s, but the server's first probe can take 30 s and the route waits 20 s, so the first run after `npm start` silently shows "Offline agent" | `web/engine/agent.js:55`, `server/server.mjs:657` | Return the cached engine immediately and kick the probe in the background (or wait at least 35 s on the client) |
| 2 | The client only POSTs when the probe says `qoder`; one failed probe keeps the demo offline for 5 minutes | `web/engine/agent.js:72`, `server/server.mjs:14` | Try `POST /api/agent` first and use the extractor only on failure |
| 3 | A live failure silently downgrades to the offline extractor; the badge flips to "Offline agent" mid-run with no explanation | `web/engine/agent.js:101`, `web/app.js:887` | Return a fallback reason and toast "live agent failed — used offline" |
| 4 | Worst case is ~90 s of blank wait after 3 s of animation if `qodercli` hangs | `server/server.mjs:16`, `web/engine/agent.js:81` | Cap the CLI at ~35 s so the fallback still lands inside the demo beat |
| 5 | Live items' dates come from the model; the server validates only that they are real calendar dates (it never calls `rules-engine`), while the UI claims code does the math | `server/server.mjs:696`, `web/app.js:713` | Verify or replace returned dates with `deriveDeadlines()` before responding, or soften the copy |
| 6 | `npm test` exits 1 while the README tells judges to run `node --test tests/` | `package.json:8` | Set `"test": "node --test tests/"` |
| 7 | qodercli floats at `^1.1.106` and the JSON-envelope parser is heuristic; a newer CLI can change the output shape → 502 → offline | `package.json:15`, `server/server.mjs:243` | Pin the exact CLI version and keep `-o json` covered by a smoke check |
| 8 | On the static link the watcher always returns `[]`, so Scan reports "no new updates" and only seeded items ever appear | `web/engine/agent.js:148` | Label the watcher as server-only, or ship a static snapshot of the feed |
| 9 | The server binds every interface, exposing a credential-backed agent API on demo Wi-Fi | `server/server.mjs:767` | `server.listen(PORT, "127.0.0.1")` |
| 10 | When the request omits `today`, the server falls back to the UTC date — after 4 pm PT that is tomorrow, so curl runs drift a day from the UI | `server/server.mjs:676`, `web/engine/agent.js:31` | Fall back to a local ISO date (same logic as `todayISO()`) |
