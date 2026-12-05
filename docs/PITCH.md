# Anchor: 3-minute pitch and demo script

## 0:00 to 0:30 The story (say it slowly)
"Meet Mei. She's a fictional F-1 junior at Berkeley, but every deadline on her screen is real.
In one week she gets an email from the international office, a scholarship announcement, and her first internship offer.
Buried inside them: a 10-day federal deadline to report her new address, an I-20 travel signature that expires
while she's abroad, and a rule that she can't start the internship until CPT is authorized.
Miss the first one and her immigration record is out of date. Miss the last one and she's working illegally.
None of that is written as a deadline. It's hidden in paragraphs.
International students don't need another to-do app. They need an agent that knows the rules."

## 0:30 to 2:15 Live demo (input → AI process → output)
1. **Today** (10 s): "This is Mei's Status Shield: one number for how safe her visa status is. Below: her next 3 moves,
   with every deadline linked to the official government source."
2. **Agent Inbox** (45 s): click "Email from the international office" → Run Agent.
   Narrate the 5 steps as they tick: Extract → Classify → Ground in official rules → Reason → Plan.
   "It found the move on December 2 and computed the SEVIS deadline, December 12, from the 10-day rule in 8 CFR 214.2.
   It noticed her travel signature expires January 8 but she returns January 12, so it flagged it critical."
   Click **Add all** → back to Today: the Shield score drops and the new items appear on the timeline.
3. **What-if** (25 s): drag the graduation date. "The OPT window moves with it: opens 90 days before, closes 60 days after."
   Push on-campus hours past 20 → red warning.
4. **Watcher** (15 s): "A proactive agent scans the Federal Register. It already caught that a federal court vacated the 2026
   duration-of-status rule on November 16, so Anchor keeps the 60-day rules and flags it as an appeal watch."
5. **Export** (5 s): .ics export puts every deadline in her calendar.

## 2:15 to 2:50 How Qoder built it (rubric: AI / Qoder integration)
- "I used Qoder's agent as my team. Three Qoder tasks ran in parallel: the extraction engine, the agent server and
  Federal Register watcher, and the test suite, which caught and verified the date math." (Open the Qoder app sidebar:
  the Anchor workspace with the three tasks.)
- "Qoder is also the runtime brain: when the server runs, the Agent Inbox sends text to the Qoder CLI, which returns
  structured deadlines grounded in our rule library. On the public link it falls back to an offline extractor with the
  same output schema, so the demo never breaks."
- Show the "How it's built" page with the Qoder build log.

## 2:50 to 3:00 Close
"Anchor turns the paragraphs international students are afraid to misread into a plan they can trust,
with a source for every rule. Thank you."

## Likely judge questions
- **Is the legal info reliable?** Every rule cites a primary source (DHS Study in the States, eCFR, IRS, USCIS) and is
  labeled Verified or "Check with DSO". The agent never invents a rule; it grounds each item in the library.
- **What's AI vs rules?** AI (Qoder) does extraction, classification and planning from messy text; deterministic code does
  the legal date math, so a model can't miscompute a federal deadline. That split is the design.
- **Privacy?** Everything stays in the browser (localStorage). The demo student and all data are fictional.
- **What's next?** Gmail/Outlook ingestion, push reminders, school-specific rules (Berkeley International Office dates),
  and a DSO view to spot at-risk students early.
