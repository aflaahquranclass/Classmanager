// The physical classes are a partnership between Haathim Abdul Rahmaan and
// Aalim Khaaid (the online classes are Haathim's alone, classModes.js).
// - A month's profit is shared 60 / 40 (Haathim / Aalim).
// - A loss is shared 50 / 50.
// - Loans the physical class borrows are owed 50 / 50: each partner owes half
//   of what is still left to repay.
// Shown in Admin → Finance → Physical → Partnership. Loans table:
// 20261224_partnership_loans.sql.

export const PARTNERS = [
  { key: "haathim", name: "Haathim Abdul Rahmaan", profit: 60, loss: 50, loan: 50 },
  { key: "aalim", name: "Aalim Khaaid", profit: 40, loss: 50, loan: 50 },
];

const round2 = (n) => Math.round(n * 100) / 100;

// Each partner's part of a month's result: profit by the profit shares, a
// loss by the loss shares. [{ key, name, percent, amount }] (a loss is negative).
export function splitResult(result) {
  const r = Number(result) || 0;
  const loss = r < 0;
  return PARTNERS.map((p) => {
    const percent = loss ? p.loss : p.profit;
    return { key: p.key, name: p.name, percent, amount: round2((r * percent) / 100) };
  });
}

// A loan with its repayments: how much is repaid, what is left, and each
// partner's part of what is left.
export function loanBalance(loan) {
  const amount = Number(loan?.amount) || 0;
  const repaid = round2((loan?.repayments || []).reduce((n, x) => n + (Number(x.amount) || 0), 0));
  const left = round2(Math.max(0, amount - repaid));
  return {
    amount,
    repaid,
    left,
    shares: PARTNERS.map((p) => ({ key: p.key, name: p.name, percent: p.loan, amount: round2((left * p.loan) / 100) })),
  };
}

// All loans together.
export function loansTotal(loans) {
  const list = (loans || []).map(loanBalance);
  const sum = (k) => round2(list.reduce((n, b) => n + b[k], 0));
  const left = sum("left");
  return {
    amount: sum("amount"),
    repaid: sum("repaid"),
    left,
    shares: PARTNERS.map((p) => ({ key: p.key, name: p.name, percent: p.loan, amount: round2((left * p.loan) / 100) })),
  };
}
