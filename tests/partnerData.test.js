import { test } from "node:test";
import assert from "node:assert/strict";
import { monthSummary, openingMonth } from "../src/partner/partnerData.js";

const data = {
  students: [
    { id: "a", name: "A", fee: 475, joinedMonth: "2027-01" },
    { id: "b", name: "B", fee: 475, joinedMonth: "2027-01" },
    { id: "c", name: "C", fee: 475, joinedMonth: "2027-02" },
  ],
  payments: [
    { studentId: "a", month: "2027-01", paid: true, amount: 237.5 },
    { studentId: "b", month: "2027-01", paid: false, amount: 0 },
    { studentId: null, month: "2027-02", paid: true, amount: 475, fee: 475 },
  ],
};

test("a month counts enrolled students at that month's fee", () => {
  const s = monthSummary(data, "2027-01");
  assert.deepEqual([s.expected, s.received, s.pending], [475, 237.5, 237.5]);
  assert.deepEqual(s.unpaid.map((x) => [x.id, x.fee]), [["b", 237.5]]);
});

test("a removed student's payment still counts, but they are not listed", () => {
  const s = monthSummary(data, "2027-02");
  assert.deepEqual([s.expected, s.received, s.pending], [1900, 475, 1425]);
  assert.deepEqual(s.unpaid.map((x) => x.id), ["a", "b", "c"]);
});

test("opens on the first month with students until then", () => {
  assert.equal(openingMonth(data, "2026-12"), "2027-01");
  assert.equal(openingMonth(data, "2027-03"), "2027-03");
  assert.equal(openingMonth({ students: [], payments: [] }, "2026-12"), "2026-12");
});
