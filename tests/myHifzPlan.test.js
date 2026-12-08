import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planDays, planStats, newHifzOutlook, continuePlan, monthDays, shiftMonth, murajaPages, describePortion, describePosition,
  checkNewHifz, dayFinished, lineOf, pageLineOf, ayahNumberOf, weekday,
} from "../src/hifz/myPlan.js";
import { createMemoryPlanRepo, createSupabasePlanRepo } from "../src/hifz/myPlanRepo.js";

// December 2026: the 1st is a Tuesday, the 4th a Friday.
const DEC = "2026-12";
const base = (over = {}) => ({ startDate: "2026-12-01", restDays: [], newHifz: null, muraja: null, days: {}, done: {}, ...over });
const study = (days) => days.filter((d) => d.state === "study");

test("months: days, next and previous", () => {
  assert.equal(monthDays(DEC).length, 31);
  assert.equal(monthDays("2027-02").length, 28);
  assert.equal(shiftMonth(DEC, 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), DEC);
  assert.equal(weekday("2026-12-04"), 5);
});

test("positions: ayah numbers and Mushaf lines", () => {
  assert.equal(ayahNumberOf(1, 1), 1);
  assert.equal(ayahNumberOf(2, 1), 8);
  assert.equal(ayahNumberOf(114, 6), 6236);
  assert.deepEqual(pageLineOf(lineOf(562, 7)), { page: 562, line: 7 });
  assert.equal(describePosition("ayah", ayahNumberOf(67, 1)), "Al-Mulk 1");
  assert.equal(describePosition("page", 562), "p. 562");
  assert.equal(describePosition("line", lineOf(562, 3)), "p. 562, line 3");
});

test("new lesson by ayah: each day carries on, rest days skipped, stops at the finish", () => {
  const from = ayahNumberOf(67, 1), to = ayahNumberOf(67, 30);
  const plan = base({ restDays: [5], newHifz: { mode: "ayah", perDay: 5, from, to } });
  const days = planDays(plan, DEC);
  assert.equal(days[3].state, "rest"); // Friday 4th
  const s = study(days).filter((d) => d.newPart);
  assert.equal(s.length, 6); // 30 ayahs, 5 a day
  assert.deepEqual([s[0].newPart.from, s[0].newPart.to], [from, from + 4]);
  assert.deepEqual([s[5].newPart.from, s[5].newPart.to], [from + 25, to]);
  assert.equal(describePortion("ayah", s[0].newPart.from, s[0].newPart.to).main, "Al-Mulk 1 – 5");
  // After the finish: study days with nothing new.
  assert.equal(days[10].newPart, null);
  const out = newHifzOutlook(plan, days);
  assert.equal(out.reached, true);
  assert.equal(out.finishDay, s[5].date);
});

test("new lesson by line and by page", () => {
  const byLine = planDays(base({ newHifz: { mode: "line", perDay: 7, from: lineOf(562, 1), to: lineOf(570, 15) } }), DEC);
  assert.deepEqual(pageLineOf(byLine[1].newPart.from), { page: 562, line: 8 });
  assert.equal(describePortion("line", byLine[0].newPart.from, byLine[0].newPart.to).main, "p. 562, lines 1–7");
  const byPage = planDays(base({ newHifz: { mode: "page", perDay: 2, from: 582, to: 604 } }), DEC);
  assert.deepEqual([byPage[0].newPart.from, byPage[0].newPart.to], [582, 583]);
  assert.deepEqual([byPage[11].newPart.from, byPage[11].newPart.to], [604, 604]); // the last one is shorter
  assert.equal(byPage[11].newPart.amount, 1);
});

test("a plan starting mid-month leaves the days before it empty", () => {
  const days = planDays(base({ startDate: "2026-12-08", newHifz: { mode: "page", perDay: 1, from: 1, to: 604 } }), DEC);
  assert.equal(days[6].state, "before");
  assert.equal(days[7].newPart.from, 1);
});

test("a day changed by hand: the days after carry on from its end", () => {
  const plan = base({ newHifz: { mode: "page", perDay: 1, from: 100, to: 200 }, days: { "2026-12-02": { newFrom: 101, newTo: 103 }, "2026-12-03": { rest: true } } });
  const days = planDays(plan, DEC);
  assert.deepEqual([days[1].newPart.from, days[1].newPart.to, days[1].newPart.changed], [101, 103, true]);
  assert.equal(days[2].state, "rest");
  assert.equal(days[3].newPart.from, 104);
});

test("Muraja'ah goes round its pages, with yesterday's lesson", () => {
  const m = { fromPage: 582, toPage: 586, perDay: 2, withYesterday: true };
  assert.deepEqual(murajaPages(m, 0), [[582, 583]]);
  assert.deepEqual(murajaPages(m, 2), [[586, 586], [582, 582]]);
  const days = planDays(base({ newHifz: { mode: "page", perDay: 1, from: 10, to: 20 }, muraja: m }), DEC);
  assert.equal(days[0].muraja.length, 1); // nothing yesterday on the first day
  assert.deepEqual(days[1].muraja[0], { kind: "yesterday", mode: "page", from: 10, to: 10 });
  // A day's own Muraja'ah replaces the planned pages.
  const own = planDays(base({ muraja: m, days: { "2026-12-01": { murFrom: 1, murTo: 20 } } }), DEC);
  assert.deepEqual(own[0].muraja.map((x) => [x.from, x.to]), [[1, 20]]);
  assert.deepEqual(own[1].muraja.map((x) => [x.from, x.to]), [[584, 585]]);
});

test("ticks: a day is done when every part is ticked; stats and streak", () => {
  const plan = base({
    newHifz: { mode: "page", perDay: 1, from: 1, to: 604 }, muraja: { fromPage: 1, toPage: 20, perDay: 2 },
    done: { "2026-12-01": { new: true, muraja: true }, "2026-12-02": { new: true }, "2026-12-03": { new: true, muraja: true }, "2026-12-04": { new: true, muraja: true } },
  });
  const days = planDays(plan, DEC);
  assert.equal(dayFinished(days[0]), true);
  assert.equal(dayFinished(days[1]), false);
  const s = planStats(days, "2026-12-05");
  assert.deepEqual(s, { studyDays: 31, finished: 3, missed: 1, streak: 2 }); // the 5th (today) isn't done yet: still 2
});

test("checks: the finish must come after the start", () => {
  assert.equal(checkNewHifz({ mode: "page", perDay: 1, from: 10, to: 5 }), "The finish must come after the start.");
  assert.equal(checkNewHifz({ mode: "page", perDay: 0, from: 1, to: 5 }), "Choose how much to memorise each day.");
  assert.equal(checkNewHifz({ mode: "ayah", perDay: 5, from: 1, to: 6236 }), "");
});

test("next month carries on from where this month's new lesson ends", () => {
  const plan = base({ restDays: [5], newHifz: { mode: "page", perDay: 1, from: 1, to: 604 }, muraja: { fromPage: 1, toPage: 10, perDay: 1 }, done: { "2026-12-01": { new: true } } });
  const next = continuePlan(plan, DEC);
  assert.equal(next.startDate, "2027-01-01");
  assert.equal(next.newHifz.from, 28); // 31 days − 4 Fridays = pages 1–27 in December
  assert.deepEqual(next.done, {});
  assert.deepEqual(next.restDays, [5]);
  // Finished this month: no new lesson next month.
  assert.equal(continuePlan(base({ newHifz: { mode: "page", perDay: 5, from: 1, to: 10 } }), DEC).newHifz, null);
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
