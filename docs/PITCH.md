# Anchor: presentation script (3 minutes)

Sections 1 to 7 are the 3-minute script from the hackathon on Dec 4, 2026, and their numbers (six Qoder agent tasks,
13 tests) are as of that day. The finalist-round video and live path are further down.

Setup before you go up: Chrome on `http://localhost:5173/#today` (live Qoder mode), the Qoder app open on the
Automations page in a second window, and the public link `https://gin-cs.github.io/anchor-f1/` ready to share.
If the venue Wi-Fi is bad, use the public link: same app; the built-in samples replay recorded live Qoder runs, and anything typed runs offline, instantly.

---

## 1. Hook (0:00 to 0:25)

> "This is Mei. She's a fictional F-1 student at Berkeley, but every rule on this screen is real.
> This week she got three emails: one from the international office, a scholarship announcement, and her first
> internship offer. Hidden inside them are a 10-day federal deadline, a travel signature that expires while she's
> abroad, and a rule that she can't start that internship until her school authorizes it.
> None of those are written as deadlines. They're buried in paragraphs. Miss one and she can lose her visa status.
> International students don't need another to-do app. They need an agent that knows the rules."

## 2. The dashboard (0:25 to 0:45)
**Click: Today.**
> "Anchor is that agent. This is Mei's Status Shield, one number for how safe her status is, and her next three moves.
> Every deadline links to its official source: DHS, the federal regulations, the IRS."

## 3. The core AI workflow: input, AI process, output (0:45 to 1:40)
**Press ⌘K, type "office", press Enter.** (The command palette runs the agent on the international-office email.)
> "Here's the input → AI → output flow. I paste the email, and Qoder becomes the agent's brain.
> Watch the five steps: Extract every dated obligation. Classify it. Ground it in our library of official rules.
> Reason about the dates. Plan the next steps."

While it runs (the five recorded Agent Inbox runs took 17 to 81 seconds), keep talking:
> "Here's the key design decision. The language model reads messy human text, but it never gets the final say on a
> federal deadline. Our deterministic rule engine checks the dates the model returns against the official rules,
> and it confirms or corrects them. AI for understanding, code for the law."

**When the cards appear:**
> "It found that she moved on December 2nd, so she must report her new address by December 12th: 8 CFR 214.2,
> ten days. It found the OPT filing window opening February 13th. Each card has the evidence sentence, the steps and
> the source."
**Click: Add all.** → back on Today, the Shield score drops and the new items are on the timeline.

## 4. Proactive, not just reactive (1:40 to 2:10)
**Click: Watcher.**
> "Good agents don't wait to be asked. Anchor watches the Federal Register. It already flagged that a federal court
> vacated the 2026 duration-of-status rule on November 16th, so Anchor keeps today's 60-day rules and marks it as an
> appeal watch."
**Switch to the Qoder app, Automations:**
> "And this runs on its own: a Qoder Automation called Anchor Morning Watch runs every morning at 9, scans official
> sources and Mei's deadlines, and writes her a two-minute morning brief."
(Optional: open `docs/briefs/` to show the brief it wrote tonight.)

## 5. What-if (2:10 to 2:25)
**Click: What-if. Drag the graduation date.**
> "If her graduation moves, her whole OPT window moves with it: opens 90 days before, closes 60 days after.
> Push her campus job past 20 hours and Anchor warns her before she breaks the rule."

## 6. How Qoder built it (2:25 to 2:50)
**Show the Qoder sidebar with the Anchor workspace, then click "How it's built" in Anchor.**
> "I used Qoder as my engineering team. Six Qoder agent tasks in this workspace built the extraction engine, the agent
> server and watcher, the test suite, the command palette, the print export and the architecture doc, several in
> parallel. Qoder CLI runs did the security hardening and a demo-readiness review, and I fixed what it found.
> Qoder is also the runtime brain and the scheduled watcher. Thirteen tests pass."

## 7. Close (2:50 to 3:00)
> "Anchor turns the paragraphs international students are afraid to misread into a plan they can trust, with a source
> for every rule. Thank you."

---

## 60-second version (if time is cut)
Hook (first 3 sentences) → ⌘K run on the office email, narrate the 5 steps → "AI for understanding, code for the law"
→ Add all, Shield drops → Qoder Automations: "it runs every morning on its own" → "Six Qoder tasks built it; Qoder is
also the runtime brain." → close line.

## Finalist round: video and live path

The video `web/anchor-demo.mp4` (1:39, also at https://gin-cs.github.io/anchor-f1/anchor-demo.mp4) tells one story from start to end, with no part repeated:

1. **The problem** (0:00): Mei's internship offer asks for CPT paperwork, but the job starts after she graduates. File the wrong form and she can lose her status.
2. **What Anchor is** (0:09), over Today: fifteen deadlines across immigration, taxes, scholarships, loans and jobs, each checked against official rules.
3. **The catch, live on Qoder's MiniMax-M4** (0:22): Mei pastes the offer into Agent Inbox. The real run is sped up and labeled with its length. On the verdict card, the camera moves from the rule engine's "Date checked" mark (0:32) to the quoted email line that asked for CPT, then to the verdict: file for OPT, not CPT (0:38). One click adds the plan and the Status Shield updates (0:44).
4. **The rest of the app** (0:50): Travel check and the drafted advisor email, then the Money plan, the Watcher and Ask Anchor (recorded live runs), and the whole app in Chinese.
5. **The idea** (1:11): AI reads, code checks. The model never gets the last word on a legal date.
6. **How Qoder built it** (1:17): 10 agent tasks, four in parallel for the finals, plan-first specs, the Morning Watch automation, 215 tests (the count when the video was made; 235 today).
7. **Close** (1:33).

### The story in your own words (30 seconds, if you tell it live)

> "Imagine you're nineteen, six thousand miles from home, studying in your second language. During finals week
> you move apartments, and a federal rule gives you ten days to report the new address. Nobody tells you.
> Your deadlines come from five places that never talk to each other: immigration, taxes, scholarships, loans
> and jobs. A to-do app doesn't know the rules behind any of them. And one missed immigration date can cost you
> your status. That's the problem Anchor solves: it reads what you receive, knows the official rules, and turns
> them into a plan you can trust, with the source for every date."

How it maps to the rubric:
- **Practical Value:** a real, high-stakes problem for every F-1 student; every rule links to its government source.
- **AI / Qoder Integration:** Qoder built it (agent tasks, plan-first specs), runs it live (MiniMax-M4 in seven
  features) and watches for rule changes every morning (Automation).
- **Creativity:** "AI for understanding, code for the law": every AI answer is checked against her data before
  it is shown, and the video shows those checks working.
- **Functionality:** 235 tests, the full flow works live and offline.
- **Presentation:** the story first, then the product, then the proof.

Live path if you demo by hand (about 2 minutes, `http://localhost:5173/#today`):
1. **Today**: "Status Shield 36, at risk. Her next three moves."
2. **My Documents**: point at the visa card. "Expired Nov 30. Fine while she stays, but she can't come back."
3. **Travel check**: "Fix 2 things before you fly." Click **Draft email to DSO**, then close it.
4. **My Documents → Edit passport → Country: Vietnam → Save → Travel check**: "Now 3 things. Taiwan is exempt from the
   six-month rule, Vietnam is not."
5. **Ask Anchor**: click "Can I fly home to Taiwan for winter break?" "Not yet, same verdict, every source linked."
6. **中文** button in the sidebar header, then **EN** to switch back.
7. **Qoder app**: show the task list in the Anchor workspace and Automations → Run history.

Reset the demo data before presenting: My Documents → **Reset to demo data**.

## Judge Q&A
- **How do you know the legal info is right?** Every rule cites a primary source (DHS Study in the States, ICE, eCFR, IRS,
  USCIS, Federal Student Aid) and is labeled Verified or "Check with DSO". The model can't invent a rule, and code checks its dates.
- **What's AI and what's code?** Qoder extracts, classifies and plans from messy text. The rule engine owns the date
  math and cross-checks every model date: it confirms or corrects a rule date, keeps a date the email states and
  drops the rest. That split is deliberate.
- **What if Qoder is down or slow?** The server validates the model output; if the live call fails, the browser falls
  back to an offline extractor with the same schema. The public link replays recorded live runs for the samples and runs typed text offline, so the demo can't break.
- **Privacy?** Everything stays in the browser (localStorage). No accounts. The demo student is fictional.
- **What's next?** Gmail/Outlook ingestion, push reminders from the morning brief, school-specific rules from each
  international office, and a DSO dashboard to spot at-risk students early.
- **Why international students?** One missed immigration deadline can end a degree, and the rules are spread across
  DHS, the federal regulations, the IRS and each school. The rules exist; nobody turns them into a plan.
