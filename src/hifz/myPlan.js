// My Hifz Plan: the student's own plan for one month (Student portal → My
// Hifz Plan). Only the student sees it; teachers don't.
//
// The student sets short targets ("from Al-Mulk 1 to Al-Qalam 52 by 20
// December"); the plan shares the target out evenly over the study days up to
// that day, and they pick their Muraja'ah. A target by page or line is shared
// out in lines (so a day can be "1 page 5 lines" or "4 lines"), one by ayah in
// ayahs. A plan (one JSON document a month):
// {
//   startDate: "2026-12-08",          first day of the plan (days before it are empty)
//   restDays: [5],                    weekdays with nothing planned (0 Sunday … 6 Saturday)
//   v: 2                              lines for page targets (plans before it counted pages)
//   targets: [{ mode, from, to, start, by, perDay }]   one after another, by start
//     mode "ayah": from/to are ayah numbers 1–6236 (the whole Quran in order)
//     mode "line": from/to are Mushaf lines, (page - 1) * 15 + (line - 1)
//     mode "page": from/to are page numbers 1–604
//     start: the target's first day; by: the day to reach `to` (both in the month)
//     Both ends are included. The days up to `by` share the target out evenly.
//     perDay: ayahs or lines a day (lines for a page target too), used only
//     for a target with no finish day, or past it.
//     A target runs until it's reached or the next target starts.
//   muraja: { source, fromPage, toPage, ranges, perDay, withYesterday, withNew } | null
//     The pages to revise: source "memorised" all the pages memorised in the
//     Hifz tracker (ranges: [[562, 569], [582, 604]], kept as they were when
//     saved; the screen passes in today's), or "pages" fromPage to toPage.
//     withNew (on unless false): each page of New Hifz joins them the day
//     after it's finished, so the Muraja'ah keeps up with the Hifz.
//     perDay pages a day, going round them and starting again; withYesterday
//     adds the last study day's new lesson.
//   days: { "2026-12-10": { rest, newFrom, newTo, murFrom, murTo } }
//     one day changed by hand: a rest day, or its own new lesson (ayahs, or
//     lines for a page or line target) or Muraja'ah. The days after a changed
//     new lesson carry on from its end and share out what is left.
//   done: { "2026-12-10": { new: true, muraja: true } }   ticked by the student
// }
// Plans saved before targets existed have newHifz: { mode, perDay, from, to }
// instead; they're read as one target with no date (normalizePlan).

import { pageToUnit, describeRange, describeAmount, SURAHS, LINES_PER_PAGE, UNITS_PER_LINE, TOTAL_PAGES } from "./quran.js";
import { TOTAL_AYAHS, ayahRef, SURAH_FIRST_AYAH, SURAH_AYAH_COUNTS } from "./ayahs.js";
import { ayahPortion, describeAyahs, ayahAtLine, ayahName } from "./tasks.js";

export const PLAN_MODES = ["ayah", "line", "page"];
export const TOTAL_LINES = TOTAL_PAGES * LINES_PER_PAGE;
const LIMIT = { ayah: TOTAL_AYAHS, line: TOTAL_LINES - 1, page: TOTAL_PAGES };
const FIRST = { ayah: 1, line: 0, page: 1 };
// Muraja'ah amounts to pick from, in pages (20 pages = 1 Juz).
export const MURAJA_AMOUNTS = [1, 2, 3, 4, 5, 10, 20];

export const lineOf = (page, line) => (page - 1) * LINES_PER_PAGE + (line - 1);
export const pageLineOf = (n) => ({ page: Math.floor(n / LINES_PER_PAGE) + 1, line: (n % LINES_PER_PAGE) + 1 });
export const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// "2026-12" → every date in that month.
export function monthDays(month) {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
export const lastDayOf = (month) => monthDays(month).pop();
export function shiftMonth(month, by) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
// The Saturday a date's week starts on (the portal's weeks run Saturday to Friday).
const weekOf = (date) => {
  const back = (weekday(date) + 1) % 7;
  return new Date(Date.parse(`${date}T00:00:00Z`) - back * 86400000).toISOString().slice(0, 10);
};

// ---------- words ----------

// A portion of the new lesson, [a, b] in its mode, in half-line units.
export function portionUnits(mode, a, b) {
  if (mode === "ayah") { const p = ayahPortion(a, b); return { start: p.start, end: p.end, startAyah: p.startAyah, endAyah: p.endAyah }; }
  if (mode === "line") return { start: a * UNITS_PER_LINE, end: (b + 1) * UNITS_PER_LINE };
  return { start: pageToUnit(a), end: pageToUnit(b + 1) };
}

// Where a portion is, in words: { main, sub }. By ayah the ayahs come first
// ("Al-Mulk 1 – 5", "p. 562, lines 2–7"); by line or page the place on the
// Mushaf does, with its surah and ayahs under it.
export function describePortion(mode, a, b) {
  const p = portionUnits(mode, a, b);
  const place = describeRange([p.start, p.end]);
  const ayahs = describeAyahs(p);
  return mode === "ayah" ? { main: ayahs, sub: place } : { main: place, sub: ayahs };
}

// One position in words, with the other way of saying it under it:
// ayah → { "Al-Mulk 1", "p. 562" }; page → { "p. 562", "Al-Mulk 1" }.
// `edge` "start" names the first ayah on a page or line, "end" the last.
export function describePosition(mode, n, edge = "start") {
  if (mode === "ayah") {
    const r = ayahRef(n);
    const u = portionUnits("ayah", n, n);
    const page = Math.floor((edge === "end" ? u.end - 1 : u.start) / (LINES_PER_PAGE * UNITS_PER_LINE)) + 1;
    return { main: `${SURAHS[r.surah - 1].name} ${r.ayah}`, sub: `p. ${page}` };
  }
  if (mode === "line") {
    const { page, line } = pageLineOf(n);
    return { main: `p. ${page}, line ${line}`, sub: ayahName(ayahAtLine(n * UNITS_PER_LINE, edge)) };
  }
  const u = edge === "end" ? pageToUnit(n + 1) - 1 : pageToUnit(n);
  return { main: `p. ${n}`, sub: ayahName(ayahAtLine(u, edge)) };
}

// The same place counted another way: page 562 → its first line, or Al-Mulk 1.
// `edge` "start" takes the first ayah / line / page it covers, "end" the last.
export function convertPosition(mode, n, toMode, edge = "start") {
  if (mode === toMode) return n;
  const p = portionUnits(mode, n, n);
  const u = edge === "end" ? p.end - 1 : p.start;
  if (toMode === "page") return Math.floor(u / (LINES_PER_PAGE * UNITS_PER_LINE)) + 1;
  if (toMode === "line") return Math.floor(u / UNITS_PER_LINE);
  const r = ayahAtLine(u, edge);
  return ayahNumberOf(r.surah, r.ayah);
}

// A target in words: { main: "Al-Mulk 1 → Al-Qalam 52", sub: "p. 562 → p. 566" }.
export function describeTarget(t) {
  const a = describePosition(t.mode, t.from, "start");
  const b = describePosition(t.mode, t.to, "end");
  return { main: `${a.main} → ${b.main}`, sub: `${a.sub} → ${b.sub}` };
}
// Muraja'ah pages: { main: "p. 582 – 583", sub: "An-Naba 1 – 30" }.
export const describePages = (a, b) => describeRange([pageToUnit(a), pageToUnit(b + 1)]);
export const describeMuraja = (a, b) => ({ main: describePages(a, b), sub: describeAyahs([pageToUnit(a), pageToUnit(b + 1)]) });

// "ayah" / "ayahs" / "line" … (the English; the screen translates the word).
export function amountWord(mode, n) {
  const word = { ayah: ["ayah", "ayahs"], line: ["line", "lines"], page: ["page", "pages"] }[mode];
  return n === 1 ? word[0] : word[1];
}

// How a target is shared out: by ayah in ayahs, by page or line in lines.
export const unitOf = (mode) => (mode === "ayah" ? "ayah" : "line");
// A target's ends in its unit: page 564 → its first line, page 571 → its last.
export function unitRange(t) {
  if (t.mode === "page") return { unit: "line", from: lineOf(t.from, 1), to: lineOf(t.to, LINES_PER_PAGE) };
  return { unit: unitOf(t.mode), from: t.from, to: t.to };
}
// An amount in words (English; the screen translates it): "5 ayahs",
// "4 lines", "1 page 5 lines", "2 pages".
export function amountText(unit, n) {
  if (unit === "line") return describeAmount(n * UNITS_PER_LINE);
  return `${n} ${amountWord(unit, n)}`;
}
// Where a day's lessons get to, in words: by line "p. 566" at the end of a
// page, otherwise "p. 566, line 7"; with the ayah under it.
export function describeReach(unit, n) {
  if (unit === "line" && pageLineOf(n).line === LINES_PER_PAGE) return describePosition("page", pageLineOf(n).page, "end");
  return describePosition(unit, n, "end");
}

// ---------- checks ----------

// Is a target set up properly? An error message, or "".
export function checkTarget(t) {
  if (!t) return "";
  if (!PLAN_MODES.includes(t.mode)) return "Choose ayah, line or page.";
  if (!Number.isInteger(t.from) || !Number.isInteger(t.to) || t.from < FIRST[t.mode] || t.to > LIMIT[t.mode]) return "Choose where to start and your target.";
  if (t.to < t.from) return "The target must come after the start.";
  if (!t.by && !(Number.isInteger(t.perDay) && t.perDay >= 1)) return "Choose a finish day after the start day.";
  if (t.by && t.start && t.by < t.start) return "Choose a finish day after the start day.";
  return "";
}
export function checkMuraja(m) {
  if (!m) return "";
  if (m.source === "memorised") {
    if (!Array.isArray(m.ranges) || !m.ranges.length) return "Choose the pages to revise.";
  } else if (!Number.isInteger(m.fromPage) || !Number.isInteger(m.toPage) || m.fromPage < 1 || m.toPage > TOTAL_PAGES || m.toPage < m.fromPage) return "Choose the pages to revise.";
  if (!Number.isInteger(m.perDay) || m.perDay < 1 || m.perDay > 40) return "Choose how many pages to revise each day.";
  return "";
}

// ---------- the days ----------

// A plan in today's shape (see the top of this file): targets instead of
// newHifz, and (v 2) page targets' perDay and day lessons in lines.
export function normalizePlan(plan) {
  if (!plan || plan.v === 2) return plan;
  const { newHifz, ...rest } = plan;
  const targets = plan.targets || (newHifz ? [{ ...newHifz, start: plan.startDate, by: null }] : []);
  const days = { ...(plan.days || {}) };
  for (const [d, own] of Object.entries(days)) {
    if (!Number.isInteger(own.newFrom) || !Number.isInteger(own.newTo)) continue;
    const t = [...targets].reverse().find((x) => (x.start || plan.startDate) <= d);
    if (t?.mode === "page") days[d] = { ...own, newFrom: lineOf(own.newFrom, 1), newTo: lineOf(own.newTo, LINES_PER_PAGE) };
  }
  return {
    ...rest, v: 2, days,
    targets: targets.map((t) => (t.mode === "page" && Number.isInteger(t.perDay) ? { ...t, perDay: t.perDay * LINES_PER_PAGE } : t)),
  };
}

const isRestDay = (plan, date) => plan.days?.[date]?.rest ?? (plan.restDays || []).includes(weekday(date));
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// The study days (not rest days, not before the plan) from `from` to `to`, both included.
export function studyDates(plan, from, to) {
  const out = [];
  if (!from || !to) return out;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (plan.startDate && d < plan.startDate) continue;
    if (!isRestDay(plan, d)) out.push(d);
  }
  return out;
}

// `total` shared out evenly over `days` days: the k-th day (1, 2, …) gets
// what takes the running total to ceil(k × total / days). 30 over 7 →
// 5 4 4 5 4 4 4; 3 over 7 → 1 0 1 0 1 0 0. The last day always reaches it.
export const shareOn = (total, days, k) => Math.ceil((k * total) / days) - Math.ceil(((k - 1) * total) / days);
export const shareOut = (total, days) => Array.from({ length: days }, (_, k) => shareOn(total, days, k + 1));

// A target shared out over its study days from start to finish:
// { unit, total, days, least, most } (least/most: the smallest and biggest day).
export function targetShare(plan, t) {
  const r = unitRange(t);
  const total = r.to - r.from + 1;
  const days = studyDates(plan, t.start, t.by).length;
  const each = days ? shareOut(total, days).filter((n) => n > 0) : [];
  return { unit: r.unit, total, days, least: each.length ? Math.min(...each) : 0, most: each.length ? Math.max(...each) : 0 };
}

// ---------- Muraja'ah pages ----------

const UNITS_PER_PAGE = LINES_PER_PAGE * UNITS_PER_LINE;
const pageOfUnit = (u) => Math.floor(u / UNITS_PER_PAGE) + 1;

// Pages ⇄ page ranges: [3, 4, 5, 9] ⇄ [[3, 5], [9, 9]] (in the order given).
export function pageRanges(pages) {
  const out = [];
  for (const p of pages) {
    const last = out[out.length - 1];
    if (last && p === last[1] + 1) last[1] = p; else out.push([p, p]);
  }
  return out;
}
export function pagesOf(ranges) {
  const set = new Set();
  for (const [a, b] of ranges || []) for (let p = a; p <= b; p++) set.add(p);
  return [...set].sort((x, y) => x - y);
}
// The Hifz tracker's memorised half-line ranges ([start, end)) → the pages
// they reach into, so the last page memorised is in even when it isn't whole.
export function unitsToPages(unitRanges) {
  const set = new Set();
  for (const [s, e] of unitRanges || []) if (e > s) for (let p = pageOfUnit(s); p <= pageOfUnit(e - 1); p++) set.add(p);
  return [...set].sort((x, y) => x - y);
}

// The pages a Muraja'ah goes round, before any New Hifz joins them.
export function murajaBase(m, memorised) {
  if (m.source === "memorised") return memorised?.length ? memorised : pagesOf(m.ranges);
  return pagesOf([[m.fromPage, m.toPage]]);
}

// The next `n` pages of `pool` (sorted) after page `last`, going back to the
// start at the end: { pages, last }.
export function murajaTake(pool, last, n) {
  if (!pool.length) return { pages: [], last };
  let i = last == null ? 0 : pool.findIndex((p) => p > last);
  if (i < 0) i = 0;
  const pages = [];
  for (let k = 0; k < Math.min(n, pool.length); k++) pages.push(pool[(i + k) % pool.length]);
  return { pages, last: pages[pages.length - 1] };
}

// The targets as planDays runs them: in their unit (ayahs or lines), with
// `end`, the last day they share out to (their finish day, or the day before
// the next target starts, if sooner), and `rate`, the amount a day past it.
function runTargets(plan, month) {
  const lastDay = lastDayOf(month);
  const list = (plan.targets || []).map((t, i) => ({ ...t, i, start: t.start || plan.startDate })).filter((t) => !checkTarget(t));
  return list.map((t, j) => {
    const next = list.slice(j + 1).find((x) => x.start > t.start);
    const cut = next ? addDays(next.start, -1) : lastDay;
    const end = t.by ? (t.by < cut ? t.by : cut) : null;
    const r = unitRange(t);
    const days = end ? studyDates(plan, t.start, end).length : 0;
    const rate = Number.isInteger(t.perDay) && t.perDay > 0 ? t.perDay : Math.max(1, Math.ceil((r.to - r.from + 1) / Math.max(1, days)));
    return { ...t, ...r, end, rate };
  });
}

// Each day of the month: { date, state, isRest, newPart, muraja, done, own }.
//   state: "before" (before the plan starts), "rest", "study"
//   newPart: { target, mode, from, to, amount, changed } or null
//     mode is the unit: "ayah", or "line" for page and line targets
//   muraja: [{ kind: "pages", from, to } | { kind: "yesterday", from, to, mode }]
// opts.memorised: the pages memorised in the Hifz tracker now (for a
// Muraja'ah of "memorised" pages).
export function planDays(rawPlan, month, opts = {}) {
  const plan = normalizePlan(rawPlan);
  const dates = monthDays(month);
  if (!plan) return dates.map((date) => ({ date, state: "before", isRest: false, newPart: null, muraja: [], done: {}, own: {} }));
  const targets = runTargets(plan, month);
  const m = plan.muraja && !checkMuraja(plan.muraja) ? plan.muraja : null;
  // Each target: where it has got to, and the stretch of days it is being shared out over.
  const run = targets.map((t) => ({ cursor: t.from, share: null }));
  let lastNew = null;
  // Muraja'ah: its pages, the last one revised, and the New Hifz pages
  // finished so far (they join the day after).
  const base = m ? murajaBase(m, opts.memorised) : [];
  const learned = new Set();
  const covered = new Map();
  let murLast = null;
  const learn = (t, part) => {
    const tu = portionUnits(t.unit, t.from, t.to);
    const pu = portionUnits(part.mode, part.from, part.to);
    for (let p = pageOfUnit(pu.start); p <= pageOfUnit(pu.end - 1); p++) {
      const ps = Math.max((p - 1) * UNITS_PER_PAGE, tu.start), pe = Math.min(p * UNITS_PER_PAGE, tu.end);
      const gs = Math.max(ps, pu.start), ge = Math.min(pe, pu.end);
      if (ge > gs) covered.set(p, (covered.get(p) || 0) + (ge - gs));
      if (pe > ps && (covered.get(p) || 0) >= pe - ps) learned.add(p);
    }
  };
  return dates.map((date) => {
    const own = plan.days?.[date] || {};
    const done = plan.done?.[date] || {};
    if (!plan.startDate || date < plan.startDate) return { date, state: "before", isRest: false, newPart: null, muraja: [], done, own };
    if (isRestDay(plan, date)) return { date, state: "rest", isRest: true, newPart: null, muraja: [], done, own };

    // The target running today: the last one that has started.
    let j = -1;
    targets.forEach((x, k) => { if (x.start <= date) j = k; });
    let newPart = null;
    const finished = [...learned]; // pages finished before today
    if (j >= 0) {
      const t = targets[j];
      const s = run[j];
      if (Number.isInteger(own.newFrom) && Number.isInteger(own.newTo)) {
        newPart = { from: own.newFrom, to: own.newTo, changed: true };
        s.cursor = own.newTo + 1;
        s.share = null; // the days after share out what is left
      } else if (s.cursor <= t.to) {
        let amount;
        if (t.end && date <= t.end) {
          if (!s.share) s.share = { total: t.to - s.cursor + 1, days: studyDates(plan, date, t.end).length, k: 0 };
          s.share.k += 1;
          amount = shareOn(s.share.total, s.share.days, s.share.k);
        } else amount = t.rate;
        if (amount > 0) {
          newPart = { from: s.cursor, to: Math.min(t.to, s.cursor + amount - 1) };
          s.cursor = newPart.to + 1;
        }
      }
      if (newPart) Object.assign(newPart, { target: t.i, mode: t.unit, amount: newPart.to - newPart.from + 1 });
    }

    const muraja = [];
    if (m?.withYesterday && lastNew) muraja.push({ kind: "yesterday", mode: lastNew.mode, from: lastNew.from, to: lastNew.to });
    let planned = [];
    if (m) {
      const pool = m.withNew === false ? base : [...new Set([...base, ...finished])].sort((x, y) => x - y);
      const took = murajaTake(pool, murLast, m.perDay);
      planned = took.pages;
      murLast = took.last;
    }
    if (Number.isInteger(own.murFrom) && Number.isInteger(own.murTo)) muraja.push({ kind: "pages", from: own.murFrom, to: own.murTo, changed: true });
    else {
      // Pages just memorised in this plan are shown apart, marked fresh.
      const isFresh = (p) => !base.includes(p);
      for (const [from, to] of pageRanges(planned).flatMap(([a, b]) => {
        const out = [];
        for (let p = a; p <= b; p++) {
          const last = out[out.length - 1];
          if (last && isFresh(p) === isFresh(last[0])) last[1] = p; else out.push([p, p]);
        }
        return out;
      })) muraja.push({ kind: "pages", from, to, ...(isFresh(from) ? { fresh: true } : {}) });
    }

    // Yesterday's lesson: the last study day's, only when it had one.
    lastNew = newPart;
    if (newPart && j >= 0) learn(targets[j], newPart);
    return { date, state: "study", isRest: false, newPart, muraja, done, own };
  });
}

// A day is finished when every part of it is ticked.
export const dayParts = (d) => [...(d.newPart ? ["new"] : []), ...(d.muraja.length ? ["muraja"] : [])];
export const dayFinished = (d) => d.state === "study" && dayParts(d).length > 0 && dayParts(d).every((p) => d.done[p]);

// How the month is going, up to and including `today`.
export function planStats(days, today) {
  const study = days.filter((d) => d.state === "study" && dayParts(d).length);
  const sofar = study.filter((d) => d.date <= today);
  const finished = study.filter(dayFinished);
  const missed = sofar.filter((d) => d.date < today && !dayFinished(d));
  // Current run of finished days, counting back from today (today not done yet doesn't break it).
  let streak = 0;
  for (let i = sofar.length - 1; i >= 0; i--) {
    if (dayFinished(sofar[i])) streak += 1;
    else if (sofar[i].date === today) continue;
    else break;
  }
  return { studyDays: study.length, finished: finished.length, missed: missed.length, streak };
}

// ---------- the mini tracker ----------

// How a target is going, from the ticked days (amounts in its unit: ayahs, or lines):
// {
//   unit
//   total, done, percent           amount in the target, ticked so far
//   reached                        every bit of it ticked
//   plannedEnd, finishDay          where the plan gets to this month, and the day it reaches the target (or null)
//   left, daysLeft, needNow        still to memorise, study days left until `by`, a day from now on to finish
//   behindBy                       planned before today but not ticked
//   unplanned                      what this month's days don't reach
//   status                         "reached" | "on-track" | "behind" | "late" | "open" (no finish day)
//   checkpoints: [{ date, upTo, ticked, finish, days }]   the last study day of each week: where you'll be by then
// }
export function targetProgress(rawPlan, days, i, today) {
  const plan = normalizePlan(rawPlan);
  const t = plan.targets[i];
  const r = unitRange(t);
  const mine = days.filter((d) => d.newPart?.target === i);
  const total = r.to - r.from + 1;
  const inTarget = (p) => Math.max(0, Math.min(p.to, r.to) - Math.max(p.from, r.from) + 1);
  const done = Math.min(total, mine.filter((d) => d.done.new).reduce((n, d) => n + inTarget(d.newPart), 0));
  const planned = Math.min(total, mine.filter((d) => d.date < today).reduce((n, d) => n + inTarget(d.newPart), 0));
  const last = mine[mine.length - 1];
  const plannedEnd = last ? last.newPart.to : null;
  const finishDay = mine.find((d) => d.newPart.to >= r.to)?.date || null;
  const left = total - done;
  const todayDone = !!plan.done?.[today]?.new && mine.some((d) => d.date === today);
  const from = t.start && t.start > today ? t.start : today; // a target still to come counts from its start
  const daysLeft = t.by ? studyDates(plan, from, t.by).filter((d) => !(d === today && todayDone)).length : null;
  const needNow = left === 0 ? 0 : daysLeft ? Math.ceil(left / daysLeft) : t.by ? left : null;
  const behindBy = Math.max(0, planned - done);
  const status = left === 0 ? "reached" : !t.by ? "open" : today > t.by ? "late" : behindBy > 0 ? "behind" : "on-track";

  // Checkpoints: by the end of each week (its last planned day), and the finish.
  const byWeek = new Map();
  for (const d of mine) byWeek.set(weekOf(d.date), d);
  let count = 0;
  let ticked = true;
  const checkpoints = [];
  for (const d of mine) {
    count += 1;
    ticked = ticked && !!d.done.new;
    if (byWeek.get(weekOf(d.date)) === d || d.date === finishDay) {
      checkpoints.push({ date: d.date, upTo: Math.min(d.newPart.to, r.to), ticked, finish: d.newPart.to >= r.to, days: count });
    }
  }
  return { unit: r.unit, total, done, percent: Math.round((done / total) * 100), reached: left === 0, plannedEnd, finishDay, left, daysLeft, needNow, behindBy, unplanned: r.to - Math.max(r.from - 1, plannedEnd ?? r.from - 1), status, checkpoints };
}

// A place given in a target's unit, as a start in the way the target counts:
// a page target that carries on from the top of a page stays by page; from
// the middle of one, it goes by line.
function startIn(mode, n) {
  if (mode === "ayah") return { mode, from: clamp(n, 1, TOTAL_AYAHS) };
  const line = clamp(n, 0, TOTAL_LINES - 1);
  if (mode === "page" && line % LINES_PER_PAGE === 0) return { mode, from: line / LINES_PER_PAGE + 1 };
  return { mode: "line", from: line };
}

// Where the next target starts: just after where the last target's days get
// to this month, on the day after it's planned to finish (null when it doesn't
// finish this month).
export function nextTargetStart(rawPlan, days, today) {
  const plan = normalizePlan(rawPlan);
  const last = plan.targets.length - 1;
  if (last < 0) return null;
  const t = plan.targets[last];
  const p = targetProgress(plan, days, last, today);
  const start = p.finishDay ? addDays(p.finishDay, 1) : null;
  return { ...startIn(t.mode, (p.plannedEnd ?? unitRange(t).from - 1) + 1), start };
}

// A new plan for the month after `prev`: the same rest days and Muraja'ah,
// and a target that carries on from where `prev`'s last target got to, to be
// reached by the end of the month.
export function continuePlan(rawPrev, prevMonth) {
  if (!rawPrev) return null;
  const prev = normalizePlan(rawPrev);
  const month = shiftMonth(prevMonth, 1);
  const next = {
    v: 2,
    startDate: `${month}-01`,
    restDays: [...(prev.restDays || [])],
    targets: [],
    muraja: prev.muraja ? { ...prev.muraja } : null,
    days: {}, done: {},
  };
  const i = prev.targets.length - 1;
  if (i >= 0) {
    const t = prev.targets[i];
    const r = unitRange(t);
    const p = targetProgress(prev, planDays(prev, prevMonth), i, lastDayOf(prevMonth));
    const from = (p.plannedEnd ?? r.from - 1) + 1;
    if (from <= r.to) {
      const s = startIn(t.mode, from);
      const to = s.mode === t.mode ? t.to : r.to; // a page target gone by line ends on its last line
      next.targets.push({ mode: s.mode, from: s.from, to, start: next.startDate, by: lastDayOf(month) });
    }
  }
  return next;
}

// Ayah number (1–6236) of a surah and ayah, and the surah and ayah of one.
export const ayahNumberOf = (surah, ayah) => SURAH_FIRST_AYAH[surah - 1] + clamp(ayah, 1, SURAH_AYAH_COUNTS[surah - 1]) - 1;
export { ayahRef };

// The day a new plan for `month` starts on: today in this month, else the 1st.
export function defaultStart(month, today) {
  return today.slice(0, 7) === month ? today : `${month}-01`;
}
