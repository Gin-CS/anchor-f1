// Plain-English meanings for immigration terms. The first use of each term on a page gets a dotted underline;
// hovering or focusing it shows the meaning. English only: the Chinese interface translates whole sentences.
export const GLOSSARY = {
  DSO: "Designated School Official: the adviser at your international student office who manages your F-1 record and signs your I-20.",
  SEVIS: "Student and Exchange Visitor Information System: the government database that holds your F-1 record.",
  "I-20": "The form from your school that shows you are an F-1 student. A DSO signs it for travel.",
  "I-94": "Your U.S. arrival record. It shows you were admitted as F-1 and how long you may stay.",
  "D/S": "Duration of status: you may stay as long as you keep your F-1 status, not until a fixed date.",
  OPT: "Optional Practical Training: permission to work in your field, usually up to 12 months, during or after your studies.",
  CPT: "Curricular Practical Training: permission for an internship that is part of your program. Your DSO approves it before you start.",
  EAD: "Employment Authorization Document: the card USCIS sends when your OPT is approved.",
  SEVP: "Student and Exchange Visitor Program: the part of ICE that oversees F-1 students and schools.",
  ICE: "U.S. Immigration and Customs Enforcement. Its SEVP office sets the rules for F-1 students.",
  USCIS: "U.S. Citizenship and Immigration Services: the agency that approves OPT and issues the EAD card.",
  AIT: "American Institute in Taiwan: it handles U.S. visas in Taiwan, the way an embassy does.",
  "8 CFR": "Title 8 of the Code of Federal Regulations, where the F-1 rules are written.",
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const TERMS = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
const PATTERN = new RegExp(`(?<![\\w-])(${TERMS.map(escapeRe).join("|")})(?![\\w-])`);
const SKIP = ".reasons, a, button, input, textarea, select, label, code, pre, abbr, script, style, svg, dialog, [contenteditable], .term-skip, .chips, .nav";

/** Wrap the first use of each glossary term inside root. Safe to call after every render. */
export function annotate(root) {
  let zh = false;
  try {
    zh = localStorage.getItem("anchor.lang") === "zh";
  } catch {}
  if (!root || zh || !document.documentElement.lang.startsWith("en")) return;
  const seen = new Set();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(SKIP) || !PATTERN.test(n.nodeValue) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (let node of nodes) {
    let m;
    const all = new RegExp(PATTERN.source, "g");
    while ((m = all.exec(node.nodeValue))) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      const after = node.splitText(m.index);
      after.nodeValue = after.nodeValue.slice(m[1].length);
      const abbr = document.createElement("abbr");
      abbr.className = "term";
      abbr.tabIndex = 0;
      abbr.textContent = m[1];
      abbr.dataset.def = GLOSSARY[m[1]];
      abbr.setAttribute("aria-description", GLOSSARY[m[1]]);
      node.parentNode.insertBefore(abbr, after);
      node = after;
      all.lastIndex = 0;
    }
  }
}

// One fixed-position tooltip on <body>, so no card with overflow: hidden can clip it and it stays on screen.
let tip;
function show(e) {
  const t = e.target.closest?.("abbr.term");
  if (!t) return;
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "term-tip";
    tip.setAttribute("aria-hidden", "true");
    document.body.appendChild(tip);
  }
  tip.textContent = t.dataset.def;
  tip.hidden = false;
  const r = t.getBoundingClientRect();
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
  const top = r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}
function hide(e) {
  // On touch screens pointerout fires right after the tap; let focusout or scrolling close the tip instead.
  if (e.pointerType === "touch") return;
  if (tip && e.target.closest?.("abbr.term")) tip.hidden = true;
}
if (typeof document !== "undefined") {
  document.addEventListener("pointerover", show);
  document.addEventListener("focusin", show);
  document.addEventListener("pointerout", hide);
  document.addEventListener("focusout", hide);
  addEventListener("scroll", () => tip && (tip.hidden = true), true);
  addEventListener("hashchange", () => tip && (tip.hidden = true));
}
