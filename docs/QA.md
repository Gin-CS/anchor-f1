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
our 14-rule library to the Qoder CLI, and it returns structured deadlines, steps and a 5-step reasoning trace.

**How did you use Qoder to build it?**
As my engineering team. Six Qoder agent tasks in one workspace built the extraction engine, the agent server and
watcher, the test suite, the command palette, the print export and the architecture doc, several in parallel.
Qoder CLI runs did the security hardening, extra samples and fallback logic. A Qoder Automation runs every morning
as the proactive watcher. The whole log is on the "How it's built" page.

**How do you stop the AI from hallucinating a legal deadline?**
That's the core design. The model can read and plan, but it doesn't get the final word on a date. Every
rule-grounded item it returns is recomputed by our deterministic rule engine, which either confirms the date or
corrects it. The server also validates every item: real dates, allowed categories, allowed severity levels.

**What if Qoder is slow or down?**
The server falls back to an offline extractor with the exact same output format, so the user never sees an error.
The public link always runs offline, so it's instant. A live Qoder run takes about 20 to 40 seconds.

**What does "proactive" mean here?**
Two things. The Watcher checks the Federal Register for F-1 and OPT changes. It flagged that a federal court vacated
the 2026 duration-of-status rule on November 16th. And the Qoder Automation runs daily at 9 AM and writes a morning brief.
Tonight's brief caught that Mei's travel signature expires four days before her return flight.

## Accuracy and trust

**Where do the rules come from? Is it legal advice?**
Primary sources: DHS Study in the States, the federal regulations (8 CFR 214.2), the IRS and USCIS. Each rule is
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
13 automated tests: 7 for the rule engine (the OPT window, the 10-day address rule, the travel-signature conflict,
CPT, the 20-hour work limit, month-end date math, the Shield score) and 6 for the extractor across five realistic
emails. Qoder also ran a demo-readiness review, and I fixed what it found.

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

## If you don't know an answer
"I don't know yet, and I wouldn't want to guess on something that affects someone's visa. That's why every rule in
Anchor links to its official source. It's on my list to check."
