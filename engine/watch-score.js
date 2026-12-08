// Scores a government update against the student's own profile, so "match for you" means something.
// Each signal names the profile fact behind it, and the strongest one becomes the "why" line.

const DAY = 86_400_000;
const days = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
const say = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Returns { relevance (0-100), why } for an update { title, body } and a profile like PERSONA. */
export function scoreUpdate(update, profile = {}, today) {
  const text = `${update?.title || ""} ${update?.body || ""}`;
  const has = (re) => re.test(text);
  const signals = [];
  const add = (points, why) => signals.push({ points, why });

  const isF1 = !profile.visa || /F-?1/i.test(profile.visa);
  if (isF1 && has(/\bF-?1\b|nonimmigrant student|international student/i)) add(15, "It applies to F-1 students like you.");

  const toEnd = profile.programEnd && today ? days(today, profile.programEnd) : null;
  if (has(/\bOPT\b|optional practical training|practical training/i)) {
    if (toEnd != null && toEnd >= 0 && toEnd <= 365)
      add(40, `Your program ends ${say(profile.programEnd)}, so you'll file for OPT within the year.`);
    else add(15, "It touches OPT, which you may use after graduation.");
  }
  if (has(/duration of status|grace period|admission period/i)) {
    if (toEnd != null && toEnd >= 0 && toEnd <= 365)
      add(45, `Your grace period after ${say(profile.programEnd)} depends on which rule is in force.`);
    else add(20, "It changes how long you can stay after your program.");
  }
  if (has(/\bfees?\b|\$\d/i) && has(/\bOPT\b|I-765|EAD|practical training/i)) add(15, "It could change what you pay when you file Form I-765.");
  if (profile.plannedTrip && has(/travel|re-?entry|visa (?:stamp|appointment|interview)|consular|port of entry/i))
    add(30, `You have a trip planned on ${say(profile.plannedTrip)}.`);
  if (profile.onCampusHours && has(/on-campus|employment authorization|work hours/i)) add(15, `You work ${profile.onCampusHours} hours a week on campus.`);
  if (/data science|computer|engineering|math|statistics/i.test(profile.program || "") && has(/\bSTEM\b/i))
    add(20, "Your major is STEM, so the 24-month STEM OPT extension may apply to you.");
  if (has(/\bSEVIS\b/i)) add(10, "Your status is tracked in SEVIS.");

  signals.sort((a, b) => b.points - a.points);
  const relevance = Math.min(99, 10 + signals.reduce((sum, s) => sum + s.points, 0));
  return { relevance, why: signals[0]?.why || "No direct link to your profile found. Scan it in case it touches F-1 students." };
}
