# Anchor: the personal AI agent that keeps international students in status

Hackathon: Berkeley AI Builders Hackathon (Qoder x BCSSA), Dec 4 2026. Prompt: "Build Your Personal AI Agent"
(working prototype, clear input -> AI process -> output flow, how Qoder helped build it).
Rubric (5 x 5): Functionality & Completion, Practical Value, AI / Qoder Integration, Creativity & Innovation,
Presentation & Demo.

## Problem
An F-1 student juggles deadlines from five systems that never talk to each other: immigration (OPT window,
SEVIS 10-day address rule, I-20 travel signature, 90-day unemployment clock), taxes (Form 8843, 1040-NR),
money (scholarships, private loans, tuition), school (enrollment, add/drop), and jobs (CPT, H-1B).
Missing one immigration date can end your status. Generic to-do apps don't know these rules.

## Persona (fictional; all data invented)
Mei Lin, F-1, junior, B.A. Data Science at UC Berkeley, from Taiwan. Program end date 2027-05-14.
Works on campus 15 h/week. Has a private international student loan (cosigned), applying to 3 scholarships,
wants a summer 2027 internship (CPT) and then OPT.

## Core AI workflow (input -> AI process -> output)
1. INPUT: paste anything (DSO email, scholarship page, loan notice, landlord message) or pick a sample.
2. AI PROCESS (agent pipeline, each step shown live in a "trace" panel):
   a. Extract: find every dated obligation (title, date, amount, who).
   b. Classify: immigration | tax | money | scholarship | academic | employment.
   c. Ground: match against the official rule library (rules.js) and attach the primary source.
   d. Reason: compute derived deadlines with the rule engine (e.g., "moved apartments on 12/02" -> SEVIS
      report due 12/12), detect conflicts and risk.
   e. Plan: 2-4 concrete next steps per item.
3. OUTPUT: cards added to the timeline with risk level, countdown, source chip (verified / check with DSO),
   action steps, and .ics export.
Engine: when the local server runs, step a/b/e use the Qoder CLI (`qodercli -p`) as the model ("Qoder agent:
live"). On the static public link, a deterministic in-browser extractor runs ("Offline agent"). Same output schema.

## Proactive agent ("Watcher")
- Daily-style scan of the Federal Register API (keyless) for F-1 / OPT documents, scored for relevance to the
  profile. Seeded with a known item: the 2026 duration-of-status rule (vacated by a federal court on
  2026-11-16 per NAFSA, appeal status unclear) -> shown as "Appeal watch".
- Morning brief: top 3 things to do this week, generated from the timeline.

## Screens (single page, left nav)
1. Today: greeting, Status Shield score (0-100, how safe the student's status is), "Next 3 moves", risk-ranked
   timeline with countdowns, category filters, month strip.
2. Agent Inbox: paste box + 3 sample buttons, live pipeline trace (5 steps with ticks), resulting cards with
   "Add to timeline".
3. What-if: sliders/dates (program end date, move date, job start date, OPT start) -> recomputed OPT window,
   grace period, unemployment clock, with a visual window bar.
4. Money: scholarships (amount, due, status), loan (next payment, amount), tuition; total at stake this month.
5. Watcher: official update feed with relevance score and "why this matters to you".
6. About / How Qoder built this (for the demo): build log timeline.

## Design
Calm, premium, trustworthy: dark navy base with light mode toggle, one accent (teal #2dd4bf) plus risk colors
(critical red, high amber, medium blue). Inter/system font, 8px grid, generous whitespace, subtle glass cards,
smooth transitions, keyboard shortcut "/" focuses the agent box, Cmd+K command palette optional.
Responsive down to 390px. Accessible: labels, focus rings, contrast AA.

## Tech
No build step, so GitHub Pages works: web/index.html + styles.css + ES modules.
- web/data/rules.js: official rule library with source URLs and verification status.
- web/data/persona.js: Mei Lin's profile + seeded items (scholarships, loan, school dates).
- web/engine/rules-engine.js: derives deadlines from profile dates.
- web/engine/extract.js: offline extractor (dates, amounts, category keywords, rule matching).
- web/engine/agent.js: runs the pipeline; calls /api/agent if the server is up, else offline.
- server/server.mjs: node:http, serves web/, POST /api/agent (qodercli -p, strict JSON), GET /api/watch
  (Federal Register API proxy), GET /api/health.
- localStorage persistence; .ics export.
