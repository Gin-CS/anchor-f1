// Fictional demo persona. Every name, amount and date here is invented for the hackathon demo.

export const PERSONA = {
  name: "Mei Lin",
  initials: "ML",
  school: "UC Berkeley",
  program: "B.A. Data Science, senior",
  country: "Taiwan",
  visa: "F-1",
  programEnd: "2027-05-14",
  i20TravelSigned: "2026-01-08",
  onCampusHours: 15,
  plannedTrip: "2026-12-19",
  // No internship yet: Mei learns about it from the offer email in the Agent Inbox, and so does Anchor.
  cptAuthorized: false,
  hasUSWages: true,
};

// Mei's immigration documents (all fictional; numbers are masked placeholders).
// My Documents edits a copy of this in localStorage ("anchor.documents"); Travel check reads the same data.
export const DOCUMENTS = {
  passport: { country: "Taiwan", number: "•••• 4821", issued: "2018-03-15", expires: "2027-05-20" },
  visa: { type: "F-1", issuedAt: "AIT Taipei", issued: "2023-08-01", expires: "2026-11-30", entries: "M" },
  i20: { sevisId: "N00•••• 7730", school: "UC Berkeley", programStart: "2023-08-23", programEnd: "2027-05-14", travelSigned: "2026-01-08" },
  i94: { classOfAdmission: "F-1", admitUntil: "D/S", lastEntry: "2026-08-12" },
  ead: null, // no OPT card yet: she graduates in May 2027
  trip: { destination: "Taiwan", depart: "2026-12-19", return: "2027-01-12" },
};

// Seeded items that are not derived from immigration rules (money, school, scholarships).
export const SEED_ITEMS = [
  {
    id: "seed-sch-1",
    title: "Golden Bear International Scholarship essay",
    date: "2026-12-11",
    category: "scholarship",
    severity: "high",
    amount: 5000,
    status: "Draft 2 of 3",
    why: "Largest award you're eligible for as an F-1 student; no FAFSA required.",
    steps: ["Finish essay draft 3 tonight", "Ask Prof. Alvarez for the recommendation (sent Monday)", "Upload transcript PDF"],
    source: { label: "Scholarship portal (demo)", url: "#", status: "demo" },
    origin: "seed",
  },
  {
    id: "seed-sch-2",
    title: "Asia Pacific Leaders Fund application",
    date: "2027-01-15",
    category: "scholarship",
    severity: "medium",
    amount: 2500,
    status: "Not started",
    why: "Open to international undergraduates in STEM-adjacent majors.",
    steps: ["Draft 500-word statement", "Collect proof of enrollment"],
    source: { label: "Fund website (demo)", url: "#", status: "demo" },
    origin: "seed",
  },
  {
    id: "seed-sch-3",
    title: "Women in Data Science travel grant",
    date: "2027-02-01",
    category: "scholarship",
    severity: "medium",
    amount: 1200,
    status: "Not started",
    why: "Covers conference travel; pairs with your research assistant role.",
    steps: ["Pick conference", "Get advisor sign-off"],
    source: { label: "Grant page (demo)", url: "#", status: "demo" },
    origin: "seed",
  },
  {
    id: "seed-loan",
    title: "Private student loan payment (cosigned)",
    date: "2026-12-15",
    category: "money",
    severity: "high",
    amount: 412,
    status: "Autopay off",
    why: "A late payment hits your cosigner's credit and adds a $25 fee.",
    steps: ["Turn on autopay in the lender portal", "Confirm $412 is in checking by Dec 14"],
    source: { label: "Lender notice (demo)", url: "#", status: "demo" },
    origin: "seed",
  },
  {
    id: "seed-tuition",
    title: "Spring tuition installment",
    date: "2027-01-02",
    category: "money",
    severity: "high",
    amount: 7650,
    status: "Scheduled",
    why: "Unpaid tuition can block enrollment, and enrollment is what keeps your F-1 status.",
    steps: ["Check CalCentral balance", "Schedule the international wire 5 business days early"],
    source: { label: "Billing statement (demo)", url: "#", status: "demo" },
    origin: "seed",
  },
  {
    id: "seed-enroll",
    title: "Spring Phase 2 enrollment: keep 12+ units",
    date: "2026-12-14",
    category: "academic",
    severity: "critical",
    ruleId: "full-time",
    status: "13 units planned",
    why: "Dropping below 12 units without DSO approval breaks F-1 status.",
    steps: ["Enroll in your backup course before dropping anything", "Screenshot your schedule"],
    origin: "seed",
  },
];

export const SAMPLES = [
  {
    id: "dso",
    label: "Email from the international office",
    text: `Subject: Reminder before winter break

Hi Mei,

If you plan to travel outside the U.S. over winter break (your flight is on December 19), please bring your I-20 to our office for a travel signature. Signatures are valid for 12 months; yours was signed on January 8, 2026.

Also, our records show you moved to a new apartment on December 2. Please update your address in the student portal so we can update SEVIS.

Optional Practical Training workshop: January 21, 2027, 3:00 PM in Dwinelle 182. Students graduating in May 2027 can file the I-765 starting February 13, 2027.

Best,
Berkeley International Office`,
  },
  {
    id: "scholarship",
    label: "Scholarship announcement",
    text: `Pacific Rim Future Leaders Scholarship — $4,000 award

Open to international undergraduates at UC campuses. Applications are due January 9, 2027 at 11:59 PM PT. Finalist interviews will be held the week of February 1, 2027.

Required: a 600-word essay, one faculty recommendation letter, and an unofficial transcript. Recommenders must submit by January 6, 2027.`,
  },
  {
    id: "offer",
    label: "Internship offer email",
    text: `Congratulations, Mei!

We're excited to offer you a Data Science Intern position for Summer 2027 at Northwind Analytics in Seattle. Pay is $48/hour. Your start date is May 26, 2027. Please sign and return the offer letter by December 18, 2026.

Our HR team will need your work authorization documents (CPT) before your first day. Relocation stipend of $2,000 will be paid on your first paycheck.`,
  },
  {
    id: "tax",
    label: "Tax season email",
    text: `Subject: Tax season reminder for F-1 students

Every F-1 student must file Form 8843, even with little or no U.S. income.
If you received W-2 wages, file Form 1040-NR by April 15, 2027.
Free access to nonresident tax software opens February 10, 2027.
Join our tax workshop on March 3, 2027 to walk through both forms.

Berkeley International Office`,
  },
  {
    id: "loan",
    label: "Loan statement",
    text: `Northwind International Student Loan — monthly statement

Your student loan payment of $412 is due December 15, 2026.
A late fee of $25 applies to the loan payment after December 25, 2026.

This account is cosigned. Missed payments are reported to your cosigner and can affect their credit.`,
  },
];

// The demo story is pinned to this day (see TODAY in app.js; ?clock=live switches to the real date).
export const DEMO_TODAY = "2026-12-08";
