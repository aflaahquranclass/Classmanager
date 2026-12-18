import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PORTAL_STRINGS, PORTAL_DV, PORTAL_GROUPS } from "../src/portalStrings.js";
import { ACTIVITY_TITLES } from "../src/hifz/tasks.js";
import { LEVELS } from "../src/thilawa/engine.js";
import { EXAM_TYPES } from "../src/exams/questions.js";

// The Students Portal's screens: every t("…") / tr("…") phrase in them needs a Dhivehi version.
const FILES = [
  "src/StudentPortal.jsx", "src/StudentHome.jsx", "src/MobileTabBar.jsx", "src/StudentRecords.jsx", "src/HifzTracker.jsx",
  "src/thilawa/ThilawaHome.jsx", "src/thilawa/ThilawaStudent.jsx", "src/thilawa/ClassThilawa.jsx", "src/thilawa/MushafPage.jsx",
  "src/thilawa/LettersPanel.jsx", "src/exams/ExamUI.jsx", "src/exams/ThilawaExam.jsx", "src/notifications/NotificationBell.jsx", "src/MyHifzPlan.jsx", "src/hifz/HolidayPlanStudent.jsx",
];

// The string literals in the first argument of each t( / tr( call.
function phrasesIn(source) {
  const found = [];
  const re = /(?<![\w.])(?:t|tr)\(/g;
  let m;
  while ((m = re.exec(source))) {
    let i = m.index + m[0].length;
    let depth = 1;
    let quote = null;
    let arg = "";
    for (; i < source.length; i++) {
      const c = source[i];
      if (quote) {
        if (c === "\\") { arg += c + source[i + 1]; i++; continue; }
        if (c === quote) quote = null;
      } else if (c === '"' || c === "'" || c === "`") quote = c;
      else if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { depth--; if (!depth) break; }
      else if (c === "," && depth === 1) break;
      arg += c;
    }
    for (const lit of arg.matchAll(/"((?:[^"\\]|\\.)*)"/g)) found.push(lit[1]);
  }
  return found;
}

// Phrases passed to t() through a variable.
const FROM_DATA = [
  ...Object.values(ACTIVITY_TITLES), ...LEVELS.map((l) => l.label), "Not assessed yet", ...Object.values(EXAM_TYPES).map((x) => x.label), "Thilawa exam",
  "Done", "Finished", "Not done yet", "To do", "Short", "Hifz", "Long", "Thilawa",
  "done", "today", "still to come", "missed", "Present", "Absent", "Rescheduled", "Cancelled", "Waiting for check", "Verified", "Rejected",
  "Dashboard", "Hifz Tracker", "Hifz progress", "Class", "Teacher's Reading", "Free Reading", "Thilawa progress", "Check my Reading", "Attendance", "Exams", "Finance",
  "page", "pages", "line", "lines", "Juz", "Ayah",
  // My Hifz Plan: the menu entry, its units and its checks (src/hifz/myPlan.js).
  "My Hifz Plan", "ayah", "ayahs", "Line",
  // Holiday Plan: the menu entry.
  "Holiday Plan",
  "Choose ayah, line or page.", "Choose where to start and your target.",
  "The target must come after the start.", "Choose a finish day after the start day.", "Choose the pages to revise.", "Choose how many pages to revise each day.",
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
];

test("every phrase on the portal's screens has a Dhivehi version", () => {
  const used = new Set([...FILES.flatMap((f) => phrasesIn(readFileSync(f, "utf8"))), ...FROM_DATA]);
  const missing = [...used].filter((en) => !PORTAL_DV[en]);
  assert.deepEqual(missing, []);
});

test("no listed phrase is left over from wording the screens no longer show", () => {
  const used = new Set([...FILES.flatMap((f) => phrasesIn(readFileSync(f, "utf8"))), ...FROM_DATA]);
  const sources = FILES.map((f) => readFileSync(f, "utf8")).join("\n");
  // Hadith and phone-notification texts are passed through t() from constants.
  const stale = PORTAL_STRINGS.map((x) => x.en).filter((en) => !used.has(en) && !sources.includes(JSON.stringify(en)));
  assert.deepEqual(stale, []);
});

test("each phrase is listed once, in a known group, in Thaana, with its placeholders", () => {
  const seen = new Set();
  for (const x of PORTAL_STRINGS) {
    assert.ok(!seen.has(x.en), `listed twice: ${x.en}`);
    seen.add(x.en);
    assert.ok(PORTAL_GROUPS.includes(x.group), `unknown group: ${x.group}`);
    assert.match(x.dv, /[ހ-޿]/, `no Dhivehi: ${x.en}`);
    const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((h) => h[1]).sort();
    assert.deepEqual(holes(x.dv), holes(x.en), `placeholders differ: ${x.en}`);
  }
});
