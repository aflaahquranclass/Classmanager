// Holiday plan: for a school holiday a teacher gives a student where to start
// Hifz and Muraja'ah (page/line) and how much to do each day (lines or
// pages). Each day carries on from the day before, so where the plan ends
// comes from the holiday's study days. The student ticks each day's lessons
// in the portal (or on the printed sheet).
//
// A lesson that isn't ticked by its day is not lost: it moves on to the next
// day (today, for a student opening the portal), on top of that day's own
// lesson, so the plan still ends on the last day of the holiday.
//
// Positions are { page, line } in the 604-page, 15-line Madinah Mushaf.
//
// The stored row (supabase/migrations/20261216_holiday_plans.sql):
//   start_date, end_date: "YYYY-MM-DD"
//   plan: { restDays: [0..6], hifz: Track | null, muraja: Track | null }
//     Track: { from: {page, line}, perDay: number, unit: "lines" | "pages",
//              start?: {surah, ayah} — when the teacher chose the start by surah }
//   done: { hifz: { [lessonIndex]: "YYYY-MM-DD" }, muraja: { ... } }

import { TOTAL_PAGES, LINES_PER_PAGE, SURAHS } from "./quran.js";
import { SURAH_AYAH_COUNTS, SURAH_FIRST_AYAH, ayahRef } from "./ayahs.js";
import { AYAH_START_LINE, AYAH_END_LINE } from "./ayahLines.js";

export const TRACKS = ["hifz", "muraja"];
export const TRACK_LABEL = { hifz: "Hifz", muraja: "Muraja'ah" };
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const DAY_MS = 86400000;
export const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export const weekdayOf = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();

// Every date from start to end (inclusive). Empty when end is before start;
// capped at a year so a typo can't freeze the page.
export function datesBetween(start, end) {
  const out = [];
  if (!start || !end || end < start) return out;
  for (let d = start; d <= end && out.length < 370; d = addDays(d, 1)) out.push(d);
  return out;
}

// The holiday's study days: every date that isn't a rest day.
export function studyDays(start, end, restDays = []) {
  const rest = new Set(restDays);
  return datesBetween(start, end).filter((d) => !rest.has(weekdayOf(d)));
}

// A line counted from the start of the Mushaf: page 1 line 1 → 0.
export const lineIndex = ({ page, line }) => (page - 1) * LINES_PER_PAGE + (line - 1);
export const positionOf = (i) => ({ page: Math.floor(i / LINES_PER_PAGE) + 1, line: (i % LINES_PER_PAGE) + 1 });

// Where an ayah starts in the Mushaf, as page/line.
export function positionOfAyah(surah, ayah) {
  const s = Math.min(Math.max(surah, 1), 114);
  const a = Math.min(Math.max(ayah, 1), SURAH_AYAH_COUNTS[s - 1]);
  return positionOf(AYAH_START_LINE[SURAH_FIRST_AYAH[s - 1] + a - 2]);
}

// The last ayah that starts on line i or before (where a lesson ending on
// that line stops).
export function ayahAtLine(i) {
  let lo = 0;
  let hi = AYAH_START_LINE.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (AYAH_START_LINE[mid] <= i) lo = mid; else hi = mid - 1;
  }
  return ayahRef(lo + 1);
}

// The first ayah with any of it on line i or after (where a lesson starting
// on that line begins).
export function firstAyahOnLine(i) {
  let lo = 0;
  let hi = AYAH_END_LINE.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (AYAH_END_LINE[mid] >= i) hi = mid; else lo = mid + 1;
  }
  return ayahRef(lo + 1);
}
const surahName = (n) => SURAHS[n - 1].name;
// "Al-Mulk 5"
export const describeAyah = ({ surah, ayah }) => `${surahName(surah)} ${ayah}`;

export function checkPosition(p) {
  if (!p || !Number.isInteger(p.page) || !Number.isInteger(p.line)) return "Enter a page and a line.";
  if (p.page < 1 || p.page > TOTAL_PAGES) return `Page must be 1 to ${TOTAL_PAGES}.`;
  if (p.line < 1 || p.line > LINES_PER_PAGE) return `Line must be 1 to ${LINES_PER_PAGE}.`;
  return "";
}

export const UNITS = { lines: "lines", pages: "pages" };
export const MAX_PER_DAY = { lines: 150, pages: 20 };

export function checkTrack(t) {
  if (!t) return "";
  const bad = checkPosition(t.from);
  if (bad) return bad;
  const max = MAX_PER_DAY[t.unit];
  if (!max) return "Choose lines or pages.";
  if (!Number.isInteger(t.perDay) || t.perDay < 1 || t.perDay > max) return `Each day must be 1 to ${max} ${t.unit}.`;
  return "";
}

const LAST_LINE = TOTAL_PAGES * LINES_PER_PAGE - 1;
export const linesPerDay = (t) => (t.unit === "pages" ? t.perDay * LINES_PER_PAGE : t.perDay);

// The lessons for n study days as [{ from, to, lines }] (inclusive line
// positions): each day carries on from where the day before stopped, with
// the same amount, so where it ends comes from the number of days. It stops
// at the end of the Mushaf.
export function splitTrack(t, n) {
  if (!t || checkTrack(t) || n < 1) return [];
  const per = linesPerDay(t);
  const first = lineIndex(t.from);
  const lessons = [];
  for (let i = 0; i < n; i++) {
    const lo = first + i * per;
    if (lo > LAST_LINE) break;
    const hi = Math.min(lo + per - 1, LAST_LINE);
    lessons.push({ from: positionOf(lo), to: positionOf(hi), lines: hi - lo + 1 });
  }
  return lessons;
}

// Where the plan ends after n study days (the last lesson's last line).
export function endOf(t, n) {
  const ls = splitTrack(t, n);
  return ls.length ? ls[ls.length - 1].to : null;
}

// Lessons laid on the study days, one a day (fewer only when the Mushaf ends).
export function buildLessons(plan, start, end) {
  const days = studyDays(start, end, plan?.restDays);
  const out = {};
  for (const track of TRACKS) {
    out[track] = splitTrack(plan?.[track], days.length).map((l, i) => ({ ...l, track, index: i, date: days[i] }));
  }
  return { days, lessons: out };
}

// The schedule as the student sees it on `today`.
// Each lesson gets:
//   due: the day it's shown on — the day it was ticked, its own day, or
//        (not ticked and its day has passed) today, as a carried-over lesson.
//        Once the holiday is over, unticked lessons stay on the last day.
//   done: the date it was ticked, or null.
//   carried: true when it was moved on from an earlier day.
// days: every date of the holiday with its lessons, rest days marked.
export function schedule(row, today) {
  const start = row.start_date;
  const end = row.end_date;
  const plan = row.plan || {};
  const doneMap = row.done || {};
  const { lessons } = buildLessons(plan, start, end);
  const catchUp = today > end ? end : today;
  const all = [];
  for (const track of TRACKS) {
    for (const l of lessons[track]) {
      const done = doneMap[track]?.[l.index] || null;
      const late = !done && l.date < catchUp;
      all.push({ ...l, done, carried: late, due: done || (late ? catchUp : l.date) });
    }
  }
  const rest = new Set(plan.restDays || []);
  const days = datesBetween(start, end).map((date) => ({
    date,
    rest: rest.has(weekdayOf(date)),
    lessons: all.filter((l) => l.due === date),
    // Lessons planned for this day that were moved on to a later day.
    moved: all.filter((l) => l.date === date && l.due > date),
  }));
  const total = all.length;
  const finished = all.filter((l) => l.done).length;
  return { days, lessons: all, total, finished, behind: all.filter((l) => l.carried).length };
}

// The school holiday's last day: a student's plan stays on their dashboard
// until then, even when the plan itself is still to start or ends sooner.
export const HOLIDAY_ENDS = "2027-01-16";

// What the dashboard's Holiday Plan button says on `today`, or null once the
// holiday (and the plan) is over: { state, left? } with state
//   "upcoming" (starts on row.start_date), "left" (n lessons to tick),
//   "rest", "today-done" or "all-done".
export function dashboardPlan(row, today) {
  if (!row || (today > row.end_date && today > HOLIDAY_ENDS)) return null;
  if (today < row.start_date) return { state: "upcoming" };
  const s = schedule(row, today);
  const day = today > row.end_date ? row.end_date : today;
  const due = s.lessons.filter((l) => l.due === day);
  const left = due.filter((l) => !l.done).length;
  if (left) return { state: "left", left };
  if (s.finished === s.total) return { state: "all-done" };
  return { state: due.length ? "today-done" : "rest" };
}

// The done map after ticking or unticking a lesson.
export function toggleDone(done, track, index, date) {
  const next = { hifz: { ...(done?.hifz || {}) }, muraja: { ...(done?.muraja || {}) } };
  if (next[track][index]) delete next[track][index];
  else next[track][index] = date;
  return next;
}

const pageLine = (p) => `p. ${p.page} line ${p.line}`;

// "p. 45 line 1 – p. 45 line 10" → "p. 45, lines 1–10"; whole pages → "p. 45 – 46".
export function describeLesson({ from, to }) {
  const wholeStart = from.line === 1;
  const wholeEnd = to.line === LINES_PER_PAGE;
  if (from.page === to.page) {
    if (wholeStart && wholeEnd) return `p. ${from.page}`;
    return from.line === to.line ? `p. ${from.page}, line ${from.line}` : `p. ${from.page}, lines ${from.line}–${to.line}`;
  }
  if (wholeStart && wholeEnd) return `p. ${from.page} – ${to.page}`;
  return `${pageLine(from)} – ${pageLine(to)}`;
}

// The ayahs a lesson covers: "Al-Mulk 1–5", "Al-Mulk 28 – Al-Qalam 3".
export const surahNote = ({ from, to }) => {
  const a = firstAyahOnLine(lineIndex(from));
  const b = ayahAtLine(lineIndex(to));
  if (a.surah !== b.surah) return `${describeAyah(a)} – ${describeAyah(b)}`;
  return a.ayah === b.ayah ? describeAyah(a) : `${surahName(a.surah)} ${a.ayah}–${b.ayah}`;
};

// "1 page 5 lines" / "7 lines".
export function describeLines(n) {
  const pages = Math.floor(n / LINES_PER_PAGE);
  const lines = n % LINES_PER_PAGE;
  const parts = [];
  if (pages) parts.push(`${pages} page${pages === 1 ? "" : "s"}`);
  if (lines || !pages) parts.push(`${lines} line${lines === 1 ? "" : "s"}`);
  return parts.join(" ");
}

// How big a portion is, and about how much a day.
// "Ends at p. 566 line 15 · 4 pages 5 lines in all".
export function trackSummary(t, nDays) {
  if (!t || checkTrack(t) || !nDays) return "";
  const ls = splitTrack(t, nDays);
  if (!ls.length) return "";
  const total = ls.reduce((sum, l) => sum + l.lines, 0);
  const end = ls[ls.length - 1].to;
  const short = ls.length < nDays ? ` · reaches the end of the Mushaf after ${ls.length} day${ls.length === 1 ? "" : "s"}` : "";
  return `Ends at p. ${end.page} line ${end.line} (${describeAyah(ayahAtLine(lineIndex(end)))}) · ${describeLines(total)} in all${short}`;
}

export const fmtDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const fmtRange = (a, b) => `${new Date(`${a}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} – ${new Date(`${b}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;
