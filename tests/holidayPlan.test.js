import { test } from "node:test";
import assert from "node:assert/strict";
import { studyDays, splitTrack, buildLessons, schedule, toggleDone, dashboardPlan, describeLesson, trackSummary, endOf, checkTrack, positionOfAyah, surahNote, firstAyahOnLine, lineIndex } from "../src/hifz/holidayPlan.js";

// 2026-12-18 is a Friday (5).
const row = (over = {}) => ({
  start_date: "2026-12-17", end_date: "2026-12-23",
  plan: {
    restDays: [5],
    hifz: { from: { page: 50, line: 1 }, perDay: 2, unit: "lines" },
    muraja: { from: { page: 1, line: 1 }, perDay: 2, unit: "pages" },
  },
  done: {},
  ...over,
});

test("study days leave out rest days", () => {
  assert.deepEqual(studyDays("2026-12-17", "2026-12-23", [5]), ["2026-12-17", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
});

test("each day carries on from the day before with the same amount", () => {
  const ls = splitTrack({ from: { page: 50, line: 1 }, perDay: 2, unit: "lines" }, 6);
  assert.equal(ls.length, 6);
  assert.deepEqual(ls.map(describeLesson), ["p. 50, lines 1–2", "p. 50, lines 3–4", "p. 50, lines 5–6", "p. 50, lines 7–8", "p. 50, lines 9–10", "p. 50, lines 11–12"]);
  const pages = splitTrack({ from: { page: 1, line: 1 }, perDay: 2, unit: "pages" }, 3);
  assert.deepEqual(pages.map(describeLesson), ["p. 1 – 2", "p. 3 – 4", "p. 5 – 6"]);
  // Starting mid-page runs across pages.
  const mid = splitTrack({ from: { page: 10, line: 11 }, perDay: 7, unit: "lines" }, 2);
  assert.deepEqual(mid.map(describeLesson), ["p. 10 line 11 – p. 11 line 2", "p. 11, lines 3–9"]);
});

test("where it ends comes from the number of days", () => {
  assert.deepEqual(endOf({ from: { page: 562, line: 1 }, perDay: 5, unit: "lines" }, 12), { page: 565, line: 15 });
  assert.match(trackSummary({ from: { page: 562, line: 1 }, perDay: 5, unit: "lines" }, 12), /Ends at p\. 565 line 15 \(Al-Qalam \d+\) · 4 pages in all/);
});

test("the plan stops at the end of the Mushaf", () => {
  const ls = splitTrack({ from: { page: 600, line: 1 }, perDay: 2, unit: "pages" }, 10);
  assert.equal(ls.length, 3);
  assert.deepEqual(ls.at(-1).to, { page: 604, line: 15 });
  assert.match(trackSummary({ from: { page: 600, line: 1 }, perDay: 2, unit: "pages" }, 10), /end of the Mushaf after 3 days/);
});

test("the daily amount is checked", () => {
  assert.equal(checkTrack({ from: { page: 1, line: 1 }, perDay: 0, unit: "lines" }), "Each day must be 1 to 150 lines.");
  assert.equal(checkTrack({ from: { page: 1, line: 16 }, perDay: 1, unit: "lines" }), "Line must be 1 to 15.");
  assert.equal(checkTrack({ from: { page: 1, line: 1 }, perDay: 3, unit: "pages" }), "");
});

test("a missed lesson moves on to today", () => {
  const r = row({ done: { hifz: { 0: "2026-12-17" } } });
  const s = schedule(r, "2026-12-20");
  // Muraja for the 17th and both lessons of the 19th weren't ticked.
  const today = s.days.find((d) => d.date === "2026-12-20").lessons;
  assert.equal(today.length, 5);
  assert.equal(s.behind, 3);
  assert.equal(s.days.find((d) => d.date === "2026-12-19").moved.length, 2);
  assert.equal(s.days.find((d) => d.date === "2026-12-17").lessons.length, 1);
  const { lessons } = buildLessons(r.plan, r.start_date, r.end_date);
  assert.equal(lessons.hifz.length, 6);
});

test("after the holiday, unticked lessons stay on the last day", () => {
  const s = schedule(row(), "2027-01-05");
  assert.equal(s.days.at(-1).lessons.length, 12);
});

test("ticking and unticking", () => {
  const d = toggleDone({}, "hifz", 2, "2026-12-20");
  assert.equal(d.hifz[2], "2026-12-20");
  assert.deepEqual(toggleDone(d, "hifz", 2, "x").hifz, {});
});

test("a start chosen by surah begins where that ayah starts", () => {
  assert.deepEqual(positionOfAyah(67, 1), { page: 562, line: 3 });
  const ls = splitTrack({ from: positionOfAyah(67, 1), start: { surah: 67, ayah: 1 }, perDay: 5, unit: "lines" }, 2);
  assert.deepEqual(ls.map(surahNote), ["Al-Mulk 1–5", "Al-Mulk 5–9"]);
  assert.deepEqual(firstAyahOnLine(lineIndex({ page: 582, line: 1 })), { surah: 78, ayah: 1 });
});

test("the plan stays on the dashboard until the school holiday ends", () => {
  assert.equal(dashboardPlan(null, "2026-12-20"), null);
  assert.deepEqual(dashboardPlan(row(), "2026-12-16"), { state: "upcoming" });
  assert.deepEqual(dashboardPlan(row(), "2026-12-17"), { state: "left", left: 2 });
  const first = { hifz: { 0: "2026-12-17" }, muraja: { 0: "2026-12-17" } };
  assert.deepEqual(dashboardPlan(row({ done: first }), "2026-12-17"), { state: "today-done" });
  assert.deepEqual(dashboardPlan(row({ done: first }), "2026-12-18"), { state: "rest" });
  // The plan is over but the holiday isn't: unticked lessons still show.
  assert.deepEqual(dashboardPlan(row(), "2027-01-16"), { state: "left", left: 12 });
  const every = Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [i, "2026-12-23"]));
  assert.deepEqual(dashboardPlan(row({ done: { hifz: every, muraja: every } }), "2027-01-16"), { state: "all-done" });
  assert.equal(dashboardPlan(row(), "2027-01-17"), null);
  // A plan that runs past the holiday stays to its own last day.
  assert.equal(dashboardPlan(row({ end_date: "2027-01-17" }), "2027-01-17").state, "left");
  assert.equal(dashboardPlan(row({ end_date: "2027-01-17" }), "2027-01-18"), null);
});
