import { test } from "node:test";
import assert from "node:assert/strict";
import { studentMode, normalMode, modeOf } from "../src/classModes.js";

const classById = new Map([
  ["c1", { id: "c1", mode: "online" }],
  ["c2", { id: "c2", mode: "physical" }],
]);

test("a student belongs to the part of their class", () => {
  assert.equal(studentMode({ classId: "c1" }, classById), "online");
  assert.equal(studentMode({ classId: "c2" }, classById), "physical");
});

test("a student with no class counts as online", () => {
  assert.equal(studentMode({ classId: null }, classById), "online");
  assert.equal(studentMode(undefined, classById), "online");
});

test("a removed student whose class is gone keeps the part saved with their payment", () => {
  assert.equal(studentMode({ classId: "gone", classMode: "physical", left: true }, classById), "physical");
  // The class, while it still exists, decides.
  assert.equal(studentMode({ classId: "c1", classMode: "physical", left: true }, classById), "online");
});

test("unknown parts read as online", () => {
  assert.equal(normalMode("hybrid"), "online");
  assert.equal(normalMode(null), "online");
  assert.equal(modeOf("physical").en, "Physical");
});
