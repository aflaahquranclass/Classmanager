// Sample holiday plans for the localhost demos (?demo=1): a holiday that
// started four days ago, with the first days ticked and one day missed.

import { maldivesToday } from "../dates.js";
import { addDays } from "./holidayPlan.js";

const stores = new Map();

export function sampleHolidayPlan(studentId, over = {}) {
  const today = maldivesToday();
  const start = addDays(today, -4);
  return {
    id: `demo-holiday-${studentId}`,
    student_id: studentId,
    teacher_id: "demo-teacher",
    title: "December holiday",
    start_date: start,
    end_date: addDays(today, 10),
    plan: {
      restDays: [5],
      hifz: { from: { page: 562, line: 1 }, perDay: 5, unit: "lines" },
      muraja: { from: { page: 582, line: 1 }, perDay: 1, unit: "pages" },
    },
    // Days 1 and 2 done; day 3's Hifz done; the rest not ticked (missed).
    done: { hifz: { 0: start, 1: addDays(start, 1), 2: addDays(start, 2) }, muraja: { 0: start, 1: addDays(start, 1) } },
    ...over,
  };
}

// A store with one sample plan for this student (kept for the page's life).
export function demoHolidayStore(studentId) {
  const key = studentId || "demo";
  if (!stores.has(key)) {
    const plan = sampleHolidayPlan(key);
    stores.set(key, new Map([[plan.id, plan]]));
  }
  return stores.get(key);
}
