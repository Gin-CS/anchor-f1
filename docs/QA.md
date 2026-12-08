# Anchor: Q&A script (2 min 30 s)

Rule of thumb: answer in about 15 seconds, give one concrete example, then stop. If a question is long, start with
"Great question" only once, then answer. Every number below is real for this build.

## Problem and users

**Who is this for?**
F-1 international students. They juggle deadlines from immigration, taxes, scholarships, loans and school, and the
immigration ones can end their status. Anchor turns the emails they get into a plan with an official source for every rule.

**Isn't this just a to-do app or a calendar?**
A to-do app only knows what you type into it. Anchor knows the rules. If you moved on December 2nd, it knows the
10-day federal rule and creates the December 12th deadline for you, with the source. It reads, reasons and warns.

**Why is this a real problem?**
The dangerous deadlines are rarely written as deadlines. They're buried in paragraphs: "please update your address,"
"HR needs your work authorization." Students read these in a second language, and one miss can cost their status.

## AI and Qoder

**Where is the AI, exactly?**
The input → AI → output flow in the Agent Inbox. On my laptop, Qoder is the model: the server sends the pasted text plus
our 20-rule library to the Qoder CLI, and it returns structured deadlines, steps and a 5-step reasoning trace.

**How did you use Qoder to build it?**
As my engineering team. At the hackathon, six Qoder agent tasks in one workspace built the extraction engine, the
agent server and watcher, the test suite, the command palette, the print export and the architecture doc. For the
final round, four more Qoder agents on Qoder's Cantus model at high effort ran in parallel: My Documents, Travel check, Ask Anchor and a
polish pass. Each one wrote its plan and acceptance criteria to `.qoder/specs/` before writing code, and they added
about 6,250 lines. A Qoder Automation is the proactive watcher: it is scheduled every morning and its briefs are in `docs/briefs/`. The whole log is on the
"How it's built" page.

**How do you stop the AI from hallucinating a legal deadline?**
That's the core design. The model can read and plan, but it doesn't get the final word on a date. Every
date it returns is checked by our deterministic rule engine, which confirms it, corrects it to the rule's date, or
drops the item when neither a rule nor the email backs it. The server also validates every item: real dates, allowed categories, allowed severity levels.

**What if Qoder is slow or down?**
Anchor falls back to an offline extractor with the exact same output format, so the user never sees an error.
On the public link, the built-in samples replay real MiniMax-M4 runs recorded on Dec 8 (each labeled with its real time and date), and anything typed runs offline, instantly. In the five recorded Agent Inbox runs, a live Qoder run took 17 to 81 seconds.

**What does "proactive" mean here?**
Two things. The Watcher checks the Federal Register for F-1 and OPT changes. It flagged that a federal court vacated
the 2026 duration-of-status rule on November 16th. And the Qoder Automation runs daily at 9 AM and writes a morning brief.
Its Dec 5 and Dec 6 briefs caught that Mei's travel signature expires four days before her return flight.

## Accuracy and trust

**Where do the rules come from? Is it legal advice?**
Primary sources: DHS Study in the States, ICE, the federal regulations (8 CFR 214), the IRS, USCIS and Federal
Student Aid. Each rule is
labeled "Verified" or "Check with your DSO." It's not legal advice. It tells you what to ask your school's
international office, and when.

**What happens when the rules change?**
Rules live in one library file, separate from the code, and the Watcher monitors official changes. Example: the 2026
duration-of-status rule would have cut the grace period from 60 to 30 days. A court vacated it, so Anchor keeps
the 60-day rules and shows an appeal watch.

**Is the student real?**
No. Mei and all her data are fictional, but every rule and date calculation is real.

## Technical

**What's the tech stack?**
Plain HTML, CSS and JavaScript modules with no build step, so it deploys anywhere. The backend is a Node server
using only built-in modules. The Qoder CLI is the model, the Federal Register API powers the watcher, and the site is
hosted on GitHub Pages.

**How did you test it?**
235 automated tests, up from 13 at the hackathon: the rule engine (OPT window, 10-day address rule, travel
signature, CPT, 20-hour limit, month-end date math, the Shield score), the extractor across five realistic emails,
pasted emails and their source quotes, the server gateway against a fake Qoder CLI, every AI answer check, the
recorded-run replay, My Documents, Travel check (including the six-month passport exemptions and automatic
revalidation limits), Ask Anchor, the Calendar and the Chinese interface. Independent code and UI reviews ran after each round, and I fixed what they
found.

**What about privacy?**
No accounts. Everything stays in the browser's local storage. On the live version, only the pasted text goes to the model.

**What was the hardest part?**
Splitting the work between AI and code. Letting the model compute dates is easy and wrong. We made the model do
reading and planning, and code do the federal date math, then made code check the model.

## Impact and next steps

**What would you build next?**
Gmail and Outlook import so emails flow in automatically, push reminders from the morning brief, rules from each
school's international office, and other visa types like J-1 and H-1B.

**Who would pay for this, or how does it scale?**
It's free for students. The scalable customer is universities: international offices could see which students are
at risk before a deadline is missed. That's a dashboard view on the same engine.

**What would you do differently?**
Start with real email ingestion and partner with one international office early, so the rules are confirmed by a DSO.

## New since the hackathon (finalist round)

**What changed since the hackathon?**
New pages on the same rule library and rule engine: My Documents, Travel check, Ask Anchor and Calendar, plus six
more live AI features, a stricter date check, a Chinese interface and recorded live runs on the public site. The
hackathon version is tagged `hackathon-final`, and `CHANGELOG.md` opens with what was built at the hackathon vs after.

**How does Travel check decide go or no-go?**
It runs Mei's documents against the ICE re-entry rules: passport valid six months past return (with the U.S. six-month
exemption list, so Taiwan passes and Vietnam does not), a valid visa stamp unless automatic revalidation applies, an I-20
travel signature that covers the return date, and the five-month absence limit. Each check cites its rule, and each
failure gets a dated fix plan and a drafted email to the DSO.

**Why is the Status Shield 36?**
Four urgent items: the travel signature, the visa appointment, the address report and spring enrollment. Risks
compound, so each one takes its share of what is left. Finishing tasks raises the score.

**Isn't Ask Anchor just a chatbot?**
No. It only answers from the 20-rule library and the student's own dates, every answer cites its rule, and a travel
question leads with the same verdict Travel check gives. If nothing matches, it says so and points to the DSO.

**Why Chinese?**
Many international students read their first language faster when they are stressed. The whole interface switches,
but official terms like F-1, OPT, I-20 and SEVIS stay in English so they match the forms.

**Did Qoder build all of the new features?**
Qoder built My Documents, Travel check, Ask Anchor and the polish pass. My Qoder credits ran out near the end, so I
finished the review fixes, the Calendar and the Chinese interface with other tools. The changelog says exactly which is which.

## If you don't know an answer
"I don't know yet, and I wouldn't want to guess on something that affects someone's visa. That's why every rule in
Anchor links to its official source. It's on my list to check."

**"Which model does the live agent use?"** "MiniMax-M4, served through the Qoder CLI. Seven features call it through one gateway. Every date and dollar figure in a reply must come from the student's data or a cited rule, and the rule engine checks every Agent Inbox date: it confirms or corrects a rule date, keeps a date the email states and drops the rest. On the public link the same pipeline runs offline, so judges always get an answer."

**"What if the model gets the money advice wrong?"** "Code checks every plan. Each action has to point at a real bill or scholarship, every dollar amount has to exist in the data, and if the model contradicts a status, like treating autopay as on when it's off, the rule-based action replaces it. We caught that exact mistake in testing and added a test for it."

**"How do you keep it fast and cheap?"** "Each feature gets its own reasoning effort and output cap through the Qoder CLI flags: Ask and the money plan use medium effort; extraction and the short writing tasks use low. Identical requests are cached for 15 minutes, and the How it's built page shows live calls, average time, cache hits and corrections for every feature."
