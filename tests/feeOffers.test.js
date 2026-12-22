import { test } from "node:test";
import assert from "node:assert/strict";
import { monthFee, upcomingOffers } from "../src/feeOffers.js";

test("physical classes are half price in January 2027", () => {
  assert.equal(monthFee(475, "physical", "2027-01"), 237.5);
  assert.equal(monthFee("475", "physical", "2027-01"), 237.5);
});

test("other months and online classes pay the full fee", () => {
  assert.equal(monthFee(475, "physical", "2027-02"), 475);
  assert.equal(monthFee(475, "physical", "2026-12"), 475);
  assert.equal(monthFee(375, "online", "2027-01"), 375);
  assert.equal(monthFee(375, undefined, "2027-01"), 375);
  assert.equal(monthFee(null, "physical", "2027-01"), 0);
});

test("the form shows the offer until its month has passed", () => {
  assert.deepEqual(upcomingOffers("physical", 475, "2026-12").map((o) => [o.month, o.fee]), [["2027-01", 237.5]]);
  assert.equal(upcomingOffers("physical", 475, "2027-01").length, 1);
  assert.equal(upcomingOffers("physical", 475, "2027-02").length, 0);
  assert.equal(upcomingOffers("online", 375, "2026-12").length, 0);
});
