# Anchor ⚓

**A personal AI agent that keeps international students in status.**
Built at the Berkeley AI Builders Hackathon (Qoder x BCSSA), December 4, 2026. Top-10 finalist.

**Live demo:** https://gin-cs.github.io/anchor-f1/ · **Video (1:39):** https://gin-cs.github.io/anchor-f1/anchor-demo.mp4 · **What changed since the hackathon:** [CHANGELOG.md](CHANGELOG.md) ([what was built at the hackathon vs after](CHANGELOG.md#scope-what-was-built-at-the-hackathon-vs-after))

F-1 students juggle deadlines from five systems that never talk to each other: immigration (OPT window, the 10-day
SEVIS address rule, I-20 travel signatures, the 90-day unemployment clock), taxes (Form 8843, 1040-NR), money
(scholarships, loans, tuition), school (full-time enrollment) and jobs (CPT, H-1B). The dangerous ones are rarely
written as deadlines. They hide inside paragraphs of emails and offer letters.

Anchor reads those paragraphs and turns them into a plan with a source for every rule.

![Anchor's Today screen: Status Shield 36 of 100, the next three moves, and a risk-ranked timeline](docs/img/hero.jpg)

## For judges: where each score-sheet row is shown

| Score-sheet row | Where to see it |
| --- | --- |
| **Functionality & Completion** | All 10 pages work on the [live site](https://gin-cs.github.io/anchor-f1/) with no sign-in. There, the built-in samples replay 17 recorded live MiniMax-M4 runs (labeled with their real time and date), and anything you type runs offline in your browser. 235 automated tests (`npm test`) cover the rule engine, every AI answer check and the server gateway. |
| **Practical Value** | The problem in under a minute: [video 0:00](https://gin-cs.github.io/anchor-f1/anchor-demo.mp4#t=0). The [AI reads, code checks idea at 1:11](https://gin-cs.github.io/anchor-f1/anchor-demo.mp4#t=71). Twenty real rules, each linked to DHS, ICE, eCFR, IRS, USCIS or Federal Student Aid. On the site, open **Travel check**: Mei's trip home fails two re-entry checks, with a dated fix plan and a drafted email to her advisor. |
| **AI / Qoder Integration** | *Built in Qoder:* 10 agent tasks in the Qoder desktop ([screenshot](#how-qoder-built-it)), each of the four Qoder-built finalist features planned first in `.qoder/specs/`, prompts in `docs/qoder-prompts/`, and a daily Qoder Automation. *Runs on Qoder:* seven features call MiniMax-M4 through the Qoder CLI; the live Agent Inbox run at [video 0:22](https://gin-cs.github.io/anchor-f1/anchor-demo.mp4#t=22), three more recorded live runs at [0:50](https://gin-cs.github.io/anchor-f1/anchor-demo.mp4#t=50). |
| **Creativity & Innovation** | AI reads, code checks, with a measured record: in 5 recorded live Agent Inbox runs, MiniMax-M4 returned 20 deadlines; 8 matched an official rule, 2 were corrected by the rule engine, 9 are dates the email states, and 1 was dropped (counted live on the **How it's built** page). The rule engine checks every deadline the model returns (it confirms or corrects a rule date, keeps a date the email states, and drops the rest) and blocks unsafe advice (CPT for a job that starts after graduation becomes OPT). Plus the Status Shield score, a go / no-go Travel check, a What-if simulator and a Chinese interface that keeps official terms in English. |
| **Presentation & Demo** | The [1:39 video](https://gin-cs.github.io/anchor-f1/anchor-demo.mp4) (the problem 0:00, what Anchor is 0:09, the internship offer read live on Qoder 0:22, the rest of the app 0:50, the idea 1:11, how Qoder built it 1:17) and the app's **How it's built** page with the full build log. |

## The AI workflow: input → AI process → output

| Step | What happens |
| --- | --- |
| **Input** | Paste anything: an international-office email, a scholarship page, an internship offer. |
| **Extract** | The agent finds every dated obligation, amount and actor. |
| **Classify** | Each item is labeled immigration, tax, money, scholarship, academic or employment. |
| **Ground** | Items are matched to a library of 20 official rules (DHS Study in the States, ICE SEVP, eCFR, IRS, USCIS, Federal Student Aid), each with its source and a Verified / Check-with-DSO label. |
| **Reason** | A deterministic rule engine does the legal date math (moved Dec 2 → report by Dec 12; trip returns after the travel signature expires → critical). |
| **Plan** | 2-3 concrete next steps per item, then one click adds it to the timeline and the Status Shield. |

```mermaid
flowchart LR
  A["Email or any text<br/>she pastes in"] --> B["Qoder · MiniMax-M4<br/>extract, classify, plan"]
  B --> C{"Rule engine<br/>20 official rules"}
  C -->|"date stated in the email"| D["kept"]
  C -->|"date set by a rule"| E["recomputed"]
  C -->|"anything else"| F["dropped"]
  D --> G["Her plan: timeline,<br/>Status Shield, calendar"]
  E --> G
  C -.->|"reply fails a check"| H["offline answer<br/>for that one request"]
  H --> G
```

**The record so far:** in 5 recorded live Agent Inbox runs, MiniMax-M4 returned 20 deadlines. 8 matched an official rule, 2 were corrected by the rule engine, 9 are dates the email itself states, and 1 was dropped because no rule or email backed it.

**Live AI on Qoder:** with the local server running, seven features call **MiniMax-M4 through the Qoder CLI** (`QODER_MODEL` overrides the model). All of them go through one gateway in `server/server.mjs` that sets a per-task reasoning effort and output cap, caches checked replies for 15 minutes ("again" buttons skip the cache), runs at most two calls per feature at once, refuses requests from other websites (Origin and Host checks), and counts live calls, cache hits, corrections and fallbacks (shown on the "How it's built" page). Every reply is checked against the student's own data before it is shown: dates and dollar figures must come from the data or the cited rules, the Money plan can't contradict a status, the email polish must keep every date, name, ID and status term, and every Agent Inbox date is checked by the rule engine, which corrects rule dates, drops dates that neither a rule nor the email backs, and swaps CPT for OPT when a job starts after graduation. A reply that fails is replaced by the offline answer for that one request; only a real CLI failure switches live AI off. The public link runs every feature offline in the browser.

| Feature | Where | Effort | Output cap |
|---|---|---|---|
| Extract deadlines from an email | Agent Inbox | low | 4,000 tokens |
| Grounded answers with citations | Ask Anchor | medium | 900 tokens |
| Ranked money plan | Money | medium | 900 tokens |
| Morning brief | Watcher | low | 500 tokens |
| What a policy update means for you | Watcher | low | 400 tokens |
| Polish the DSO email (dates and placeholders locked) | Travel check | low | 900 tokens |
| Explain a what-if | What-if | low | 450 tokens |

![A live Agent Inbox run on Qoder: the internship email becomes three dated deadlines, including "file for OPT, not CPT"](docs/img/live.jpg)

**Design choice:** the language model handles messy text (extraction, classification, planning). Code handles federal
date math, so a model can never miscompute a legal deadline.

## Features

- **Today**: Status Shield score (how safe your status is), next 3 moves, risk-ranked timeline, one-click email
  to your DSO for the most urgent task.
- **Calendar**: every deadline on a month view with its reason and source, and one-click **Add to Google Calendar**.
- **My Documents**: passport, visa stamp, I-20, I-94 and OPT card as ID-style cards with countdowns, what each date
  means in plain English, and deadlines that flow into Today.
- **Travel check**: enter a trip, get a go / no-go verdict from the ICE re-entry rules (six-month passport rule,
  visa stamp vs automatic revalidation, I-20 travel signature, five-month absence), a dated fix plan, and a drafted
  email to your DSO.
- **Ask Anchor**: ask in plain words ("Can I work 25 hours on campus?"); answers come only from the rule library and
  your own dates, with a citation on every answer.
- **Agent Inbox**: the live 5-step pipeline with a visible trace.
- **What-if simulator**: move your graduation date and watch the OPT window, grace period and CPT deadline recompute.
- **Money**: scholarships, loan and tuition, with what you owe in the next 30 days kept apart from what you could win.
- **Watcher**: a proactive agent that scans the Federal Register API for F-1 / OPT changes and explains why each one
  matters to you. Seeded with the Nov 16, 2026 court decision vacating the duration-of-status rule.
- **中文 / English**: the whole interface switches to Simplified Chinese; official terms (F-1, OPT, I-20, SEVIS) stay
  in English so they match the forms.

## How Qoder built it

![The Qoder desktop: the Anchor workspace with its agent tasks and the Anchor Morning Watch automation](docs/img/qoder.jpg)

- Three **Qoder agent tasks ran in parallel** in the Anchor workspace: the offline extraction engine with its tests, the
  agent server with the Federal Register watcher, and the rule-engine test suite (7/7 passing).
- **Qoder is the runtime model.** With the server running, the Agent Inbox sends text to the Qoder CLI
  (`qodercli -p`), which returns structured, rule-grounded deadlines. On the public static site, the built-in samples replay
  recorded live runs (labeled with their real time and date), and typed text uses an offline extractor with the same
  output schema.
- **Finalist round:** four more Qoder agent tasks ran in parallel (My Documents, Travel check, Ask Anchor and a polish
  pass). Each wrote its plan to `.qoder/specs/` before coding. A Qoder Automation ("Anchor Morning Watch") is scheduled
  every morning at 9:00 and writes a brief while the Qoder app is open; its briefs are in `docs/briefs/`.
- The prompts are in `docs/qoder-prompts/` and the build log is on the app's "How it's built" page.

## Run it

```bash
npm start            # http://localhost:5173 with the live Qoder agent (needs `npx qodercli` signed in)
npm test             # 235 tests: rule engine, extractor, pasted emails, source quotes, recorded-run replay, money review, AI task validators, server gateway (fake Qoder CLI), documents, travel, ask, calendar, 中文
```

The static version (recorded live runs for the samples, offline agent for typed text) works from any file server: `python3 -m http.server -d web`.

## Data and accuracy

The demo student, Mei Lin, and all personal data are fictional. The rules are real and link to primary sources, but
Anchor is not legal advice: always confirm with your school's DSO.
