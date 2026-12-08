import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planDays, planStats, targetProgress, nextTargetStart, continuePlan, targetShare, shareOut, studyDates, normalizePlan, monthDays, shiftMonth, murajaTake, pageRanges, pagesOf, unitsToPages,
  describePortion, describePosition, describeTarget, describeMuraja, describeReach, convertPosition, checkTarget, checkMuraja, dayFinished, lineOf, pageLineOf, ayahNumberOf, weekday,
  amountText, unitRange,
} from "../src/hifz/myPlan.js";
import { pageToUnit } from "../src/hifz/quran.js";
import { createMemoryPlanRepo, createSupabasePlanRepo } from "../src/hifz/myPlanRepo.js";

// December 2026: the 1st is a Tuesday; the 4th, 11th, 18th and 25th are Fridays.
const DEC = "2026-12";
const MULK = (a) => ayahNumberOf(67, a);
const QALAM = (a) => ayahNumberOf(68, a);
const base = (over = {}) => ({ v: 2, startDate: "2026-12-01", restDays: [], targets: [], muraja: null, days: {}, done: {}, ...over });
const target = (over = {}) => ({ mode: "ayah", from: MULK(1), to: MULK(30), start: "2026-12-01", by: null, perDay: 5, ...over });
const study = (days) => days.filter((d) => d.state === "study");
const lessons = (days) => days.filter((d) => d.newPart);

test("months: days, next and previous", () => {
  assert.equal(monthDays(DEC).length, 31);
  assert.equal(monthDays("2027-02").length, 28);
  assert.equal(shiftMonth(DEC, 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), DEC);
  assert.equal(weekday("2026-12-04"), 5);
});

test("positions show their surah, however they're counted", () => {
  assert.equal(ayahNumberOf(1, 1), 1);
  assert.equal(ayahNumberOf(114, 6), 6236);
  assert.deepEqual(pageLineOf(lineOf(562, 7)), { page: 562, line: 7 });
  assert.deepEqual(describePosition("ayah", MULK(1)), { main: "Al-Mulk 1", sub: "p. 562" });
  assert.deepEqual(describePosition("page", 562, "start"), { main: "p. 562", sub: "Al-Mulk 1" });
  assert.equal(describePosition("page", 566, "end").sub, "Al-Haqqah 8"); // the last ayah on the page
  assert.equal(describePosition("line", lineOf(562, 7), "end").sub, "Al-Mulk 5");
  assert.deepEqual(describeTarget(target({ mode: "page", from: 562, to: 566 })), { main: "p. 562 → p. 566", sub: "Al-Mulk 1 → Al-Haqqah 8" });
  assert.deepEqual(describeTarget(target({ to: QALAM(52) })), { main: "Al-Mulk 1 → Al-Qalam 52", sub: "p. 562 → p. 566" });
  assert.equal(describeMuraja(582, 583).sub, "An-Naba 1 – An-Nazi'at 16");
  // Where a day's lines get to: a whole page by its number, else the line.
  assert.equal(describeReach("line", lineOf(566, 15)).main, "p. 566");
  assert.equal(describeReach("line", lineOf(566, 7)).main, "p. 566, line 7");
});

test("switching ayah / line / page keeps the place", () => {
  assert.equal(convertPosition("page", 562, "ayah", "start"), MULK(1));
  assert.equal(convertPosition("ayah", MULK(1), "page"), 562);
  assert.deepEqual(pageLineOf(convertPosition("page", 562, "line", "end")), { page: 562, line: 15 });
  assert.equal(convertPosition("line", lineOf(562, 7), "page"), 562);
});

test("amounts: by page or line in lines, so 3 lines is 3 lines", () => {
  assert.equal(amountText("line", 3), "3 lines");
  assert.equal(amountText("line", 1), "1 line");
  assert.equal(amountText("line", 15), "1 page");
  assert.equal(amountText("line", 20), "1 page 5 lines");
  assert.equal(amountText("line", 45), "3 pages");
  assert.equal(amountText("ayah", 1), "1 ayah");
  assert.equal(amountText("ayah", 6), "6 ayahs");
  assert.deepEqual(unitRange(target({ mode: "page", from: 564, to: 571 })), { unit: "line", from: lineOf(564, 1), to: lineOf(571, 15) });
});

test("a target is shared out evenly over its study days", () => {
  assert.deepEqual(shareOut(30, 7), [5, 4, 4, 5, 4, 4, 4]);
  assert.deepEqual(shareOut(3, 7), [1, 0, 1, 0, 1, 0, 0]);
  assert.deepEqual(shareOut(45, 3), [15, 15, 15]);
  const plan = base({ restDays: [5] });
  // Al-Mulk 1 – Al-Qalam 52 is 82 ayahs; 1st–20th December has 17 study days (three Fridays off).
  const t = target({ to: QALAM(52), start: "2026-12-01", by: "2026-12-20", perDay: undefined });
  assert.equal(studyDates(plan, t.start, t.by).length, 17);
  assert.deepEqual(targetShare(plan, t), { unit: "ayah", total: 82, days: 17, least: 4, most: 5 });
  // Two pages in a week: 30 lines, 4 or 5 lines a day (not a page a day).
  assert.deepEqual(targetShare(base(), { mode: "page", from: 582, to: 583, start: "2026-12-01", by: "2026-12-07" }), { unit: "line", total: 30, days: 7, least: 4, most: 5 });
  // A rest day taken by hand counts too.
  assert.equal(studyDates({ ...plan, days: { "2026-12-02": { rest: true } } }, t.start, t.by).length, 16);
  assert.equal(checkTarget(t), "");
  assert.equal(checkTarget({ ...t, to: MULK(1) - 1 }), "The target must come after the start.");
  assert.equal(checkTarget({ ...t, by: "2026-11-30" }), "Choose a finish day after the start day.");
  assert.equal(checkTarget({ ...t, by: null }), "Choose a finish day after the start day.");
});

test("a target's days: shared out up to the finish day, rest days skipped", () => {
  const days = planDays(base({ restDays: [5], targets: [target({ by: "2026-12-07", perDay: undefined })] }), DEC);
  assert.equal(days[3].state, "rest"); // Friday 4th
  const s = lessons(days);
  // 30 ayahs over the 6 study days 1st–7th: 5 a day, the last on the 7th.
  assert.deepEqual(s.map((d) => [d.date.slice(8), d.newPart.amount]), [["01", 5], ["02", 5], ["03", 5], ["05", 5], ["06", 5], ["07", 5]]);
  assert.deepEqual([s[0].newPart.from, s[0].newPart.to, s[0].newPart.target, s[0].newPart.mode], [MULK(1), MULK(5), 0, "ayah"]);
  assert.equal(s[5].newPart.to, MULK(30));
  assert.equal(describePortion("ayah", s[0].newPart.from, s[0].newPart.to).main, "Al-Mulk 1 – 5");
  assert.equal(days[10].newPart, null); // reached: Muraja'ah only after it
  // 20 ayahs over the same days: they still finish on the 7th, not early.
  const short = lessons(planDays(base({ restDays: [5], targets: [target({ to: MULK(20), by: "2026-12-07", perDay: undefined })] }), DEC));
  assert.deepEqual(short.map((d) => d.newPart.amount), [4, 3, 3, 4, 3, 3]);
  assert.equal(short.at(-1).date, "2026-12-07");
  // With no finish day (old plans), perDay a day.
  assert.equal(lessons(planDays(base({ targets: [target()] }), DEC)).length, 6);
});

test("the next target takes over from its start day", () => {
  const plan = base({ targets: [target({ by: "2026-12-06", perDay: undefined }), { mode: "page", from: 564, to: 571, start: "2026-12-08", by: "2026-12-21" }] });
  const days = planDays(plan, DEC);
  assert.equal(days[5].newPart.to, MULK(30)); // target 1 reached on the 6th
  assert.equal(days[6].newPart, null);
  // Target 2 by page goes by lines: 8 pages = 120 lines over 14 days, 8 or 9 lines a day.
  assert.deepEqual([days[7].newPart.target, days[7].newPart.mode, days[7].newPart.from, days[7].newPart.amount], [1, "line", lineOf(564, 1), 9]);
  assert.equal(describePortion("line", days[7].newPart.from, days[7].newPart.to).main, "p. 564, lines 1–9");
  assert.equal(days[20].newPart.to, lineOf(571, 15)); // the 21st
  assert.equal(describePortion("page", 564, 564).sub, "Al-Mulk 27 – Al-Qalam 16"); // the page starts at the end of Al-Mulk
  assert.deepEqual(nextTargetStart(plan, days, "2026-12-08"), { mode: "page", from: 572, start: "2026-12-22" });
  assert.equal(targetProgress(plan, days, 1, "2026-12-02").daysLeft, 14); // still to come: the 8th to the 21st
  // A target ending mid-page: the next one goes on by line.
  const mid = base({ targets: [{ mode: "line", from: lineOf(10, 1), to: lineOf(10, 7), start: "2026-12-01", by: "2026-12-03" }] });
  assert.deepEqual(nextTargetStart(mid, planDays(mid, DEC), "2026-12-01"), { mode: "line", from: lineOf(10, 8), start: "2026-12-04" });
  // A target cut short by the next one shares out only up to the day before it.
  const cut = base({ targets: [{ mode: "page", from: 1, to: 2, start: "2026-12-01", by: "2026-12-10" }, { mode: "page", from: 3, to: 4, start: "2026-12-04", by: "2026-12-10" }] });
  const cutDays = planDays(cut, DEC);
  assert.deepEqual(cutDays.slice(0, 3).map((d) => d.newPart.amount), [10, 10, 10]);
  assert.equal(cutDays[2].newPart.to, lineOf(2, 15));
});

test("by line and by page", () => {
  // Three lines in three days: a line a day.
  const byLine = lessons(planDays(base({ targets: [{ mode: "line", from: lineOf(562, 1), to: lineOf(562, 3), start: "2026-12-01", by: "2026-12-03" }] }), DEC));
  assert.deepEqual(byLine.map((d) => [d.newPart.amount, describePortion("line", d.newPart.from, d.newPart.to).main]), [[1, "p. 562, line 1"], [1, "p. 562, line 2"], [1, "p. 562, line 3"]]);
  // Two pages in a week: 5 4 4 5 4 4 4 lines.
  const byPage = lessons(planDays(base({ targets: [{ mode: "page", from: 582, to: 583, start: "2026-12-01", by: "2026-12-07" }] }), DEC));
  assert.deepEqual(byPage.map((d) => d.newPart.amount), [5, 4, 4, 5, 4, 4, 4]);
  assert.equal(describePortion("line", byPage[0].newPart.from, byPage[0].newPart.to).main, "p. 582, lines 1–5");
  assert.equal(byPage.at(-1).newPart.to, lineOf(583, 15));
});

test("a day changed by hand: the days after share out what is left", () => {
  const plan = base({
    targets: [{ mode: "page", from: 100, to: 129, start: "2026-12-01", by: "2026-12-30" }],
    days: { "2026-12-02": { newFrom: lineOf(101, 1), newTo: lineOf(103, 15) }, "2026-12-03": { rest: true } },
  });
  const days = planDays(plan, DEC);
  assert.deepEqual([days[1].newPart.from, days[1].newPart.to, days[1].newPart.changed], [lineOf(101, 1), lineOf(103, 15), true]);
  assert.equal(days[2].state, "rest");
  assert.equal(days[3].newPart.from, lineOf(104, 1));
  // Still reached on the finish day.
  assert.equal(lessons(days).at(-1).date, "2026-12-30");
  assert.equal(lessons(days).at(-1).newPart.to, lineOf(129, 15));
});

test("Muraja'ah goes round its pages, with yesterday's lesson", () => {
  assert.deepEqual(murajaTake([582, 583, 584, 585, 586], null, 2), { pages: [582, 583], last: 583 });
  assert.deepEqual(murajaTake([582, 583, 584, 585, 586], 585, 2), { pages: [586, 582], last: 582 });
  assert.deepEqual(pageRanges([586, 582, 583]), [[586, 586], [582, 583]]);
  const m = { fromPage: 582, toPage: 586, perDay: 2, withYesterday: true, withNew: false };
  const days = planDays(base({ targets: [target({ mode: "page", perDay: 15, from: 10, to: 20 })], muraja: m }), DEC);
  assert.equal(days[0].muraja.length, 1);
  assert.deepEqual(days[1].muraja[0], { kind: "yesterday", mode: "line", from: lineOf(10, 1), to: lineOf(10, 15) });
  assert.deepEqual(days[2].muraja.slice(1).map((x) => [x.from, x.to]), [[586, 586], [582, 582]]);
  // Pages 10–20 are done on the 11th: the 12th revises that lesson, the 13th has no lesson to revise.
  assert.equal(days[11].muraja[0].kind, "yesterday");
  assert.equal(days[12].muraja.some((x) => x.kind === "yesterday"), false);
  const own = planDays(base({ muraja: m, days: { "2026-12-01": { murFrom: 1, murTo: 20 } } }), DEC);
  assert.deepEqual(own[0].muraja.map((x) => [x.from, x.to]), [[1, 20]]);
  assert.deepEqual(own[1].muraja.map((x) => [x.from, x.to]), [[584, 585]]);
});

test("Muraja'ah keeps up with the Hifz: each new page joins the day after it's done", () => {
  const m = { source: "pages", fromPage: 582, toPage: 585, perDay: 2, withYesterday: false };
  const plan = base({ restDays: [5], targets: [{ mode: "page", from: 564, to: 566, start: "2026-12-01", by: "2026-12-07" }], muraja: m });
  const pages = (d) => d.muraja.map((x) => [x.from, x.to, !!x.fresh]);
  const days = planDays(plan, DEC);
  // Page 564 is done on the 2nd (lines 1–8, then 9–15): from the 3rd it's in the round.
  assert.deepEqual(pages(days[0]), [[582, 583, false]]);
  assert.deepEqual(pages(days[1]), [[584, 585, false]]);
  assert.deepEqual(pages(days[2]), [[564, 564, true], [582, 582, false]]);
  assert.deepEqual(pages(days[9]), [[565, 566, true]]); // the 10th: all three new pages are in by now
  // Turned off: only its own pages.
  const off = planDays({ ...plan, muraja: { ...m, withNew: false } }, DEC);
  assert.deepEqual(pages(off[2]), [[582, 583, false]]);
});

test("Muraja'ah of everything memorised in the Hifz tracker", () => {
  // Memorised up to line 10 of page 569: page 569 counts, so the last Hifz page is revised too.
  const memorised = unitsToPages([[pageToUnit(562), pageToUnit(569) + 20], [pageToUnit(582), pageToUnit(605)]]);
  assert.deepEqual(pageRanges(memorised), [[562, 569], [582, 604]]);
  const m = { source: "memorised", ranges: [[582, 604]], perDay: 5 };
  assert.equal(checkMuraja(m), "");
  assert.equal(checkMuraja({ ...m, ranges: [] }), "Choose the pages to revise.");
  // Today's tracker pages are used; without them, the ones saved with it.
  assert.deepEqual(planDays(base({ muraja: m }), DEC, { memorised })[0].muraja.map((x) => [x.from, x.to]), [[562, 566]]);
  assert.deepEqual(planDays(base({ muraja: m }), DEC)[0].muraja.map((x) => [x.from, x.to]), [[582, 586]]);
  assert.deepEqual(pagesOf([[3, 4], [4, 5]]), [3, 4, 5]);
});

test("the mini tracker: progress, status and where you'll be each week", () => {
  const t = target({ to: QALAM(52), by: "2026-12-20", perDay: undefined });
  const plan = base({ restDays: [5], targets: [t], done: { "2026-12-01": { new: true }, "2026-12-02": { new: true } } });
  const days = planDays(plan, DEC);
  const p = targetProgress(plan, days, 0, "2026-12-08");
  assert.deepEqual([p.unit, p.total, p.done, p.percent, p.left], ["ayah", 82, 10, 12, 72]);
  // 3rd, 5th, 6th, 7th not ticked: 19 ayahs behind. 8th–20th has 11 study days: 72 left → 7 a day.
  assert.deepEqual([p.behindBy, p.daysLeft, p.needNow, p.status], [19, 11, 7, "behind"]);
  assert.equal(p.finishDay, "2026-12-20");
  // Checkpoints: the last day of each Saturday–Friday week, and the finish.
  assert.deepEqual(p.checkpoints.map((c) => [c.date, describeReach("ayah", c.upTo).main, c.ticked, c.finish]), [
    ["2026-12-03", "Al-Mulk 15", false, false],
    ["2026-12-10", "Al-Qalam 14", false, false],
    ["2026-12-17", "Al-Qalam 43", false, false],
    ["2026-12-20", "Al-Qalam 52", false, true],
  ]);
  // On track when the ticks keep up; reached when every part is ticked; late after the finish day.
  const allDone = Object.fromEntries(study(days).map((d) => [d.date, { new: true }]));
  assert.equal(targetProgress({ ...plan, done: allDone }, planDays({ ...plan, done: allDone }, DEC), 0, "2026-12-21").status, "reached");
  const upTo8 = Object.fromEntries(study(days).filter((d) => d.date <= "2026-12-07").map((d) => [d.date, { new: true }]));
  const onTrack = { ...plan, done: upTo8 };
  assert.equal(targetProgress(onTrack, planDays(onTrack, DEC), 0, "2026-12-08").status, "on-track");
  assert.equal(targetProgress(onTrack, planDays(onTrack, DEC), 0, "2026-12-08").checkpoints[0].ticked, true);
  assert.equal(targetProgress(plan, days, 0, "2026-12-22").status, "late");
  assert.equal(targetProgress(base({ targets: [target()] }), planDays(base({ targets: [target()] }), DEC), 0, "2026-12-02").status, "open");
  // By page, counted in lines.
  const pages = base({ targets: [{ mode: "page", from: 582, to: 583, start: "2026-12-01", by: "2026-12-07" }], done: { "2026-12-01": { new: true } } });
  const pp = targetProgress(pages, planDays(pages, DEC), 0, "2026-12-02");
  assert.deepEqual([pp.unit, pp.total, pp.done, pp.status], ["line", 30, 5, "on-track"]);
  assert.equal(describeReach("line", pp.checkpoints.at(-1).upTo).main, "p. 583");
});

test("ticks: a day is done when every part is ticked; stats and streak", () => {
  const plan = base({
    targets: [target({ mode: "page", perDay: 15, from: 1, to: 604 })], muraja: { fromPage: 1, toPage: 20, perDay: 2 },
    done: { "2026-12-01": { new: true, muraja: true }, "2026-12-02": { new: true }, "2026-12-03": { new: true, muraja: true }, "2026-12-04": { new: true, muraja: true } },
  });
  const days = planDays(plan, DEC);
  assert.equal(dayFinished(days[0]), true);
  assert.equal(dayFinished(days[1]), false);
  assert.deepEqual(planStats(days, "2026-12-05"), { studyDays: 31, finished: 3, missed: 1, streak: 2 });
});

test("older plans: newHifz is read as one target, and page amounts become lines", () => {
  const old = { startDate: "2026-12-01", restDays: [], newHifz: { mode: "page", perDay: 1, from: 10, to: 20 }, muraja: null, days: { "2026-12-03": { newFrom: 12, newTo: 13 } }, done: {} };
  const p = normalizePlan(old);
  assert.equal(p.v, 2);
  assert.deepEqual(p.targets, [{ mode: "page", perDay: 15, from: 10, to: 20, start: "2026-12-01", by: null }]);
  assert.deepEqual(p.days["2026-12-03"], { newFrom: lineOf(12, 1), newTo: lineOf(13, 15) });
  const days = planDays(old, DEC);
  assert.deepEqual([days[0].newPart.from, days[0].newPart.to, days[0].newPart.amount], [lineOf(10, 1), lineOf(10, 15), 15]);
  assert.equal(days[3].newPart.from, lineOf(14, 1));
  assert.equal(normalizePlan(p), p); // already in today's shape
});

test("next month carries on from where this month's last target got to", () => {
  const plan = base({ restDays: [5], targets: [target({ mode: "page", perDay: 15, from: 1, to: 604 })], muraja: { fromPage: 1, toPage: 10, perDay: 1 } });
  const next = continuePlan(plan, DEC);
  assert.equal(next.startDate, "2027-01-01");
  assert.equal(next.v, 2);
  // A page a day on December's 27 study days: January starts on page 28.
  assert.deepEqual(next.targets, [{ mode: "page", from: 28, to: 604, start: "2027-01-01", by: "2027-01-31" }]);
  assert.deepEqual(next.done, {});
  assert.deepEqual(next.restDays, [5]);
  // Seven lines a day ends mid-page (189 lines = 12 pages 9 lines): January goes on by line.
  const mid = continuePlan(base({ restDays: [5], targets: [target({ mode: "page", perDay: 7, from: 1, to: 604 })] }), DEC);
  assert.deepEqual(mid.targets[0], { mode: "line", from: lineOf(13, 10), to: lineOf(604, 15), start: "2027-01-01", by: "2027-01-31" });
  // Reached this month: no target to carry on.
  assert.deepEqual(continuePlan(base({ targets: [target({ mode: "page", perDay: 75, from: 1, to: 10 })] }), DEC).targets, []);
});

test("memory repo keeps a copy per month", async () => {
  const repo = createMemoryPlanRepo();
  const p = base();
  await repo.save(DEC, p);
  p.restDays.push(1);
  assert.deepEqual((await repo.load(DEC)).restDays, []);
  await repo.save(DEC, null);
  assert.equal(await repo.load(DEC), null);
});

test("supabase repo keeps plans in the browser until the table exists", async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const missing = { data: null, error: { code: "42P01", message: 'relation "student_hifz_plans" does not exist' } };
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => missing, upsert: async () => missing, delete: () => chain };
  const repo = createSupabasePlanRepo({ from: () => chain }, "s1");
  await repo.save(DEC, base({ restDays: [5] }));
  assert.deepEqual((await repo.load(DEC)).restDays, [5]);
  delete globalThis.localStorage;
});
