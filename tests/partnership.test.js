import { test } from "node:test";
import assert from "node:assert/strict";
import { splitResult, loanBalance, loansTotal } from "../src/partnership.js";

const amounts = (list) => Object.fromEntries(list.map((x) => [x.key, [x.percent, x.amount]]));

test("a profit is shared 60 / 40, Haathim / Aalim", () => {
  assert.deepEqual(amounts(splitResult(10000)), { haathim: [60, 6000], aalim: [40, 4000] });
  assert.deepEqual(amounts(splitResult(333.33)), { haathim: [60, 200], aalim: [40, 133.33] });
});

test("a loss is shared 50 / 50", () => {
  assert.deepEqual(amounts(splitResult(-3000)), { haathim: [50, -1500], aalim: [50, -1500] });
});

test("nothing to share at zero", () => {
  assert.deepEqual(amounts(splitResult(0)), { haathim: [60, 0], aalim: [40, 0] });
});

test("each partner owes half of what is left of a loan", () => {
  const b = loanBalance({ amount: 20000, repayments: [{ amount: 5000 }, { amount: "2500" }] });
  assert.equal(b.repaid, 7500);
  assert.equal(b.left, 12500);
  assert.deepEqual(amounts(b.shares), { haathim: [50, 6250], aalim: [50, 6250] });
});

test("a loan repaid in full leaves nothing owed, even if overpaid", () => {
  assert.equal(loanBalance({ amount: 1000, repayments: [{ amount: 1200 }] }).left, 0);
});

test("all loans together", () => {
  const t = loansTotal([{ amount: 10000, repayments: [] }, { amount: 4000, repayments: [{ amount: 1000 }] }]);
  assert.equal(t.amount, 14000);
  assert.equal(t.left, 13000);
  assert.deepEqual(amounts(t.shares), { haathim: [50, 6500], aalim: [50, 6500] });
});
