// Official rule library. Every rule cites a primary source. `status` is honest about how well it was checked:
// "verified" = rule text read on an official page; "check" = widely published but confirm with your DSO.

const SITS_PT = "https://studyinthestates.dhs.gov/students/work/applying-for-practical-training";
const SITS_OPT =
  "https://studyinthestates.dhs.gov/sevis-help-hub/student-records/fm-student-employment/f-1-optional-practical-training-opt";
const SITS_CPT =
  "https://studyinthestates.dhs.gov/sevis-help-hub/student-records/fm-student-employment/f-1-curricular-practical-training-cpt";
const ECFR = "https://www.ecfr.gov/current/title-8/chapter-I/subchapter-B/part-214/section-214.2";

export const RULES = [
  {
    id: "opt-window",
    title: "Post-completion OPT filing window",
    category: "employment",
    severity: "critical",
    summary: "File Form I-765 no earlier than 90 days before and no later than 60 days after your program end date.",
    quote:
      "90 days before Program End Date: This is the earliest date that you can properly file the Form I-765 ... no later than 60 days after you complete your degree",
    source: { label: "Study in the States (DHS)", url: SITS_PT, status: "verified" },
    keywords: ["opt", "optional practical training", "i-765", "program end"],
  },
  {
    id: "opt-30day-dso",
    title: "File I-765 within 30 days of your DSO's OPT recommendation",
    category: "employment",
    severity: "critical",
    summary: "USCIS must receive your OPT application within 30 days after the DSO enters the recommendation in SEVIS.",
    quote:
      "You also must file your post-completion OPT application within 30 days after your DSO's OPT recommendation in SEVIS.",
    source: { label: "Study in the States (DHS)", url: SITS_PT, status: "verified" },
    keywords: ["recommendation", "dso", "new i-20", "opt recommendation"],
  },
  {
    id: "opt-unemployment",
    title: "OPT unemployment limit: 90 days total",
    category: "employment",
    severity: "critical",
    summary: "On post-completion OPT you may be unemployed for at most 90 days in total (150 with STEM OPT).",
    quote: "A student on post-completion OPT can be unemployed for a total of 90 days.",
    source: { label: "Study in the States (DHS)", url: SITS_OPT, status: "verified" },
    keywords: ["unemployment", "unemployed", "job offer", "laid off"],
  },
  {
    id: "stem-opt",
    title: "STEM OPT extension filing",
    category: "employment",
    severity: "critical",
    summary: "File up to 90 days before your OPT EAD expires, and within 60 days of the DSO's STEM recommendation.",
    quote:
      "You may file your STEM OPT application up to 90 days before the expiration of your current post-completion OPT",
    source: { label: "Study in the States (DHS)", url: SITS_PT, status: "verified" },
    keywords: ["stem", "stem opt", "extension", "i-983"],
  },
  {
    id: "grace-60",
    title: "60-day grace period after completion",
    category: "immigration",
    severity: "critical",
    summary: "After your program (or OPT) ends you generally have 60 days to leave, transfer, or change status.",
    quote: "Widely published 60-day rule (8 CFR 214.2(f)(5)(iv)). Confirm your exact date with your DSO.",
    source: { label: "8 CFR 214.2(f)(5)", url: ECFR, status: "check" },
    keywords: ["grace period", "leave the us", "depart", "transfer"],
  },
  {
    id: "sevis-address",
    title: "Report a new address within 10 days",
    category: "immigration",
    severity: "critical",
    summary: "Tell your DSO about any address or name change within 10 days so SEVIS is updated.",
    quote: "within 10 days of the change, in a manner prescribed by the school (8 CFR 214.2(f)(17))",
    source: { label: "Study in the States (DHS)", url: SITS_OPT, status: "verified" },
    keywords: ["move", "moved", "moving", "new address", "lease", "apartment", "address"],
  },
  {
    id: "i20-travel",
    title: "I-20 travel signature",
    category: "immigration",
    severity: "high",
    summary: "A DSO travel signature is generally valid 12 months (6 months while on post-completion OPT).",
    quote:
      "note that this differs from the 1-year validity period for a DSO travel signature that applies to F-1 travel in all circumstances other than post-completion OPT",
    source: {
      label: "Study in the States (DHS)",
      url: "https://studyinthestates.dhs.gov/schools/report/maintaining-accurate-sevis-records",
      status: "check",
    },
    keywords: ["travel", "flight", "trip", "winter break", "re-entry", "reentry", "signature"],
  },
  {
    id: "full-time",
    title: "Stay enrolled full time",
    category: "academic",
    severity: "critical",
    summary: "Undergraduates must carry at least 12 units each term unless the DSO approves a reduced course load first.",
    quote: "at least 12 semester or quarter hours of instruction per academic term (8 CFR 214.2(f)(6)(i)(B))",
    source: { label: "8 CFR 214.2(f)(6)", url: ECFR, status: "verified" },
    keywords: ["drop", "units", "withdraw", "reduced course load", "enrollment", "add/drop"],
  },
  {
    id: "cpt-auth",
    title: "CPT must be authorized before day one",
    category: "employment",
    severity: "critical",
    summary: "You cannot start an internship on CPT until your DSO authorizes it in SEVIS. No backdating.",
    quote: "Students cannot legally work before CPT is authorized in SEVIS.",
    source: { label: "Study in the States (DHS)", url: SITS_CPT, status: "verified" },
    keywords: ["internship", "cpt", "offer letter", "start date", "intern"],
  },
  {
    id: "on-campus-20",
    title: "On-campus work: 20 hours per week in session",
    category: "employment",
    severity: "critical",
    summary: "On-campus jobs may not exceed 20 hours a week while school is in session.",
    quote: "must not exceed 20 hours a week while school is in session",
    source: { label: "8 CFR 214.2(f)(9)(i)", url: ECFR, status: "verified" },
    keywords: ["hours", "shift", "on-campus", "ta ", "reader", "tutor", "work schedule"],
  },
  {
    id: "form-8843",
    title: "Form 8843 (every F-1 student, even with zero income)",
    category: "tax",
    severity: "high",
    summary: "Attach Form 8843 to your 1040-NR (April 15). With no U.S. income, many schools cite June 15.",
    quote: "If you are filing a Form 1040-NR, attach Form 8843 to it.",
    source: { label: "IRS Form 8843", url: "https://www.irs.gov/forms-pubs/about-form-8843", status: "check" },
    keywords: ["8843", "tax", "nonresident", "irs"],
  },
  {
    id: "1040nr",
    title: "Form 1040-NR due if you had U.S. wages",
    category: "tax",
    severity: "high",
    summary: "File Form 1040-NR by April 15 if you received wages subject to U.S. withholding.",
    quote:
      "File Form 1040-NR by April 15, 2026, if you were an employee and received wages subject to U.S. income tax withholding.",
    source: { label: "IRS 1040-NR instructions", url: "https://www.irs.gov/instructions/i1040nr", status: "verified" },
    keywords: ["1040", "1040-nr", "w-2", "1042-s", "tax return", "wages"],
  },
  {
    id: "fafsa",
    title: "FAFSA: F-1 students are not eligible",
    category: "money",
    severity: "medium",
    summary: "Federal student aid is not available on an F-1 visa. Focus on institutional and private scholarships.",
    quote: "You are not an eligible noncitizen if you hold an F-1 or F-2 nonimmigrant student visa.",
    source: {
      label: "Federal Student Aid",
      url: "https://studentaid.gov/understand-aid/eligibility/requirements/non-us-citizens",
      status: "check",
    },
    keywords: ["fafsa", "federal aid", "pell", "cal grant", "dream act"],
  },
  {
    id: "h1b",
    title: "H-1B cap registration (usually March)",
    category: "employment",
    severity: "high",
    summary: "Your employer registers you in a March window. FY 2027 ran March 4-19, 2026; FY 2028 dates not announced.",
    quote: "will open at noon Eastern on March 4 and run through noon Eastern on March 19, 2026.",
    source: {
      label: "USCIS bulletin",
      url: "https://content.govdelivery.com/accounts/USDHSCIS/bulletins/406da02",
      status: "verified",
    },
    keywords: ["h-1b", "h1b", "sponsorship", "cap", "lottery"],
  },
];

export const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

// Seeded watcher items (the live watcher adds Federal Register results on top).
export const WATCH_SEED = [
  {
    id: "ds-rule",
    date: "2026-11-16",
    title: "Duration-of-status rule vacated by federal court (appeal watch)",
    body:
      "DHS's 2026 final rule would have cut the grace period to 30 days and replaced duration of status with fixed admission periods. A federal court vacated it on Nov 16, 2026 (reported by NAFSA). Unless the ruling is stayed or reversed, today's 60-day rules stay in effect.",
    url: "https://www.govinfo.gov/app/collection/fr",
    sourceLabel: "Federal Register / NAFSA",
    relevance: 96,
    why: "Your grace period and OPT start window depend on which rule is in force.",
    tag: "Appeal watch",
  },
  {
    id: "opt-fees",
    date: "2026-10-08",
    title: "Federal Register: Optional Practical Training Fees",
    body: "A new Federal Register document about OPT fees was published. Check the fee amount before you file your I-765.",
    url: "https://www.federalregister.gov/documents/2026/10/08/2026-20660/optional-practical-training-fees",
    sourceLabel: "Federal Register",
    relevance: 88,
    why: "You plan to file for OPT in spring 2027; the filing fee may change.",
    tag: "Fee change",
  },
];
