import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planDays, planStats, targetProgress, nextTargetStart, continuePlan, minPerDay, studyDates, normalizePlan, monthDays, shiftMonth, murajaPages,
  describePortion, describePosition, describeTarget, describeMuraja, convertPosition, checkTarget, dayFinished, lineOf, pageLineOf, ayahNumberOf, weekday,
} from "../src/hifz/myPlan.js";
import { createMemoryPlanRepo, createSupabasePlanRepo } from "../src/hifz/myPlanRepo.js";

// December 2026: the 1st is a Tuesday; the 4th, 11th, 18th and 25th are Fridays.
const DEC = "2026-12";
const MULK = (a) => ayahNumberOf(67, a);
const QALAM = (a) => ayahNumberOf(68, a);
const base = (over = {}) => ({ startDate: "2026-12-01", restDays: [], targets: [], muraja: null, days: {}, done: {}, ...over });
const target = (over = {}) => ({ mode: "ayah", from: MULK(1), to: MULK(30), start: "2026-12-01", by: null, perDay: 5, ...over });
const study = (days) => days.filter((d) => d.state === "study");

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
});

test("switching ayah / line / page keeps the place", () => {
  assert.equal(convertPosition("page", 562, "ayah", "start"), MULK(1));
  assert.equal(convertPosition("ayah", MULK(1), "page"), 562);
  assert.deepEqual(pageLineOf(convertPosition("page", 562, "line", "end")), { page: 562, line: 15 });
  assert.equal(convertPosition("line", lineOf(562, 7), "page"), 562);
});

test("the least to memorise each day to reach a target on time", () => {
  const plan = base({ restDays: [5] });
  // Al-Mulk 1 – Al-Qalam 52 is 82 ayahs; 1st–20th December has 17 study days (three Fridays off).
  const t = target({ to: QALAM(52), start: "2026-12-01", by: "2026-12-20" });
  assert.equal(studyDates(plan, t.start, t.by).length, 17);
  assert.equal(minPerDay(plan, t), 5); // 82 / 17 → 5 (4.8 rounded up)
  // A rest day taken by hand counts too.
  assert.equal(studyDates({ ...plan, days: { "2026-12-02": { rest: true } } }, t.start, t.by).length, 16);
  assert.equal(checkTarget({ ...t, perDay: 5, to: MULK(1) - 1 }), "The target must come after the start.");
  assert.equal(checkTarget({ ...t, perDay: 5, by: "2026-11-30" }), "Choose a finish day after the start day.");
});

test("a target's days: each carries on, rest days skipped, stops at the target", () => {
  const days = planDays(base({ restDays: [5], targets: [target()] }), DEC);
  assert.equal(days[3].state, "rest"); // Friday 4th
  const s = study(days).filter((d) => d.newPart);
  assert.equal(s.length, 6); // 30 ayahs, 5 a day
  assert.deepEqual([s[0].newPart.from, s[0].newPart.to, s[0].newPart.target], [MULK(1), MULK(5), 0]);
  assert.deepEqual([s[5].newPart.from, s[5].newPart.to], [MULK(26), MULK(30)]);
  assert.equal(describePortion("ayah", s[0].newPart.from, s[0].newPart.to).main, "Al-Mulk 1 – 5");
  assert.equal(days[10].newPart, null); // reached: Muraja'ah only after it
});

test("the next target takes over from its start day", () => {
  const plan = base({ targets: [target({ by: "2026-12-06" }), target({ mode: "page", from: 564, to: 571, start: "2026-12-08", perDay: 1 })] });
  const days = planDays(plan, DEC);
  assert.equal(days[6].newPart, null); // 7th: target 1 was reached on the 6th
  assert.deepEqual([days[7].newPart.target, days[7].newPart.mode, days[7].newPart.from], [1, "page", 564]);
  assert.equal(describePortion("page", 564, 564).sub, "Al-Mulk 27 – Al-Qalam 16"); // the page starts at the end of Al-Mulk
  assert.deepEqual(nextTargetStart(plan, days, "2026-12-08"), { mode: "page", from: 572, start: "2026-12-16" }); // 564–571, a page a day from the 8th: done on the 15th
});

test("by line and by page", () => {
  const byLine = planDays(base({ targets: [target({ mode: "line", perDay: 7, from: lineOf(562, 1), to: lineOf(570, 15) })] }), DEC);
  assert.deepEqual(pageLineOf(byLine[1].newPart.from), { page: 562, line: 8 });
  assert.equal(describePortion("line", byLine[0].newPart.from, byLine[0].newPart.to).main, "p. 562, lines 1–7");
  const byPage = planDays(base({ targets: [target({ mode: "page", perDay: 2, from: 582, to: 604 })] }), DEC);
  assert.deepEqual([byPage[11].newPart.from, byPage[11].newPart.to, byPage[11].newPart.amount], [604, 604, 1]);
});

test("a day changed by hand: the days after carry on from its end", () => {
  const plan = base({ targets: [target({ mode: "page", perDay: 1, from: 100, to: 200 })], days: { "2026-12-02": { newFrom: 101, newTo: 103 }, "2026-12-03": { rest: true } } });
  const days = planDays(plan, DEC);
  assert.deepEqual([days[1].newPart.from, days[1].newPart.to, days[1].newPart.changed], [101, 103, true]);
  assert.equal(days[2].state, "rest");
  assert.equal(days[3].newPart.from, 104);
});

test("Muraja'ah goes round its pages, with yesterday's lesson", () => {
  const m = { fromPage: 582, toPage: 586, perDay: 2, withYesterday: true };
  assert.deepEqual(murajaPages(m, 0), [[582, 583]]);
  assert.deepEqual(murajaPages(m, 2), [[586, 586], [582, 582]]);
  const days = planDays(base({ targets: [target({ mode: "page", perDay: 1, from: 10, to: 20 })], muraja: m }), DEC);
  assert.equal(days[0].muraja.length, 1);
  assert.deepEqual(days[1].muraja[0], { kind: "yesterday", mode: "page", from: 10, to: 10 });
  const own = planDays(base({ muraja: m, days: { "2026-12-01": { murFrom: 1, murTo: 20 } } }), DEC);
  assert.deepEqual(own[0].muraja.map((x) => [x.from, x.to]), [[1, 20]]);
  assert.deepEqual(own[1].muraja.map((x) => [x.from, x.to]), [[584, 585]]);
});

test("the mini tracker: progress, status and where you'll be each week", () => {
  const t = target({ to: QALAM(52), by: "2026-12-20", perDay: 5 });
  const plan = base({ restDays: [5], targets: [t], done: { "2026-12-01": { new: true }, "2026-12-02": { new: true } } });
  const days = planDays(plan, DEC);
  const p = targetProgress(plan, days, 0, "2026-12-08");
  assert.deepEqual([p.total, p.done, p.percent, p.left], [82, 10, 12, 72]);
  // 9th–20th has 10 study days left (8th included, two Fridays off): 72 left → 7 a day; plan says 5 → behind.
  assert.deepEqual([p.daysLeft, p.needNow, p.status], [11, 7, "behind"]);
  assert.equal(p.finishDay, "2026-12-20");
  // Checkpoints: the last day of each Saturday–Friday week, and the finish.
  assert.deepEqual(p.checkpoints.map((c) => [c.date, describePosition("ayah", c.upTo, "end").main, c.ticked, c.finish]), [
    ["2026-12-03", "Al-Mulk 15", false, false],
    ["2026-12-10", "Al-Qalam 15", false, false],
    ["2026-12-17", "Al-Qalam 45", false, false],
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
});

test("ticks: a day is done when every part is ticked; stats and streak", () => {
  const plan = base({
    targets: [target({ mode: "page", perDay: 1, from: 1, to: 604 })], muraja: { fromPage: 1, toPage: 20, perDay: 2 },
    done: { "2026-12-01": { new: true, muraja: true }, "2026-12-02": { new: true }, "2026-12-03": { new: true, muraja: true }, "2026-12-04": { new: true, muraja: true } },
  });
  const days = planDays(plan, DEC);
  assert.equal(dayFinished(days[0]), true);
  assert.equal(dayFinished(days[1]), false);
  assert.deepEqual(planStats(days, "2026-12-05"), { studyDays: 31, finished: 3, missed: 1, streak: 2 });
});

test("plans saved before targets are read as one target", () => {
  const old = { startDate: "2026-12-01", restDays: [], newHifz: { mode: "page", perDay: 1, from: 10, to: 20 }, muraja: null, days: {}, done: {} };
  const p = normalizePlan(old);
  assert.deepEqual(p.targets, [{ mode: "page", perDay: 1, from: 10, to: 20, start: "2026-12-01", by: null }]);
  assert.equal(planDays(old, DEC)[0].newPart.from, 10);
});

test("next month carries on from where this month's last target got to", () => {
  const plan = base({ restDays: [5], targets: [target({ mode: "page", perDay: 1, from: 1, to: 604 })], muraja: { fromPage: 1, toPage: 10, perDay: 1 } });
  const next = continuePlan(plan, DEC);
  assert.equal(next.startDate, "2027-01-01");
  assert.deepEqual([next.targets[0].from, next.targets[0].to, next.targets[0].start, next.targets[0].by], [28, 604, "2027-01-01", "2027-01-31"]);
  assert.equal(next.targets[0].perDay, 23); // 577 pages over the 26 study days of January
  assert.deepEqual(next.done, {});
  assert.deepEqual(next.restDays, [5]);
  // Reached this month: no target to carry on.
  assert.deepEqual(continuePlan(base({ targets: [target({ mode: "page", perDay: 5, from: 1, to: 10 })] }), DEC).targets, []);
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
