import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// workshops.js loads the Supabase client, which needs Vite's env, so take
// just the function from the file.
const src = readFileSync(new URL("../src/workshops/workshops.js", import.meta.url), "utf8");
const body = src.match(/export const isWorkshopOpen = ([\s\S]*?);\n/)[1];
const isWorkshopOpen = new Function(`return ${body}`)();

test("closes at closesAt on the last day", () => {
  const w = { lastDay: "2026-12-27", closesAt: "2026-12-27T20:00:00+05:00" };
  assert.equal(isWorkshopOpen(w, new Date("2026-12-27T19:59:59+05:00")), true);
  assert.equal(isWorkshopOpen(w, new Date("2026-12-27T20:00:00+05:00")), false);
});

test("without closesAt, open to the end of the last day in Maldives", () => {
  const w = { lastDay: "2026-12-27" };
  assert.equal(isWorkshopOpen(w, new Date("2026-12-27T23:59:00+05:00")), true);
  assert.equal(isWorkshopOpen(w, new Date("2026-12-28T00:00:00+05:00")), false);
  assert.equal(isWorkshopOpen({ ...w, closed: true }, new Date("2026-12-27T10:00:00+05:00")), false);
});
