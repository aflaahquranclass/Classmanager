// The sums on the partner's page (PartnerPortal.jsx), from what
// partner_overview() returns (20261230_partner_view.sql). They follow Admin →
// Finance → Physical: a student owes from their joined month, less the
// month's fee offer, and a removed student's paid fee still counts.
import { monthFee } from "../feeOffers.js";

export const PHYSICAL_START_MONTH = "2026-12";

const enrolled = (s, month) => !s.joinedMonth || s.joinedMonth <= month;

// One month: { expected, received, pending, students, unpaid }, with each
// student's fee for that month.
export function monthSummary(data, month) {
  const paid = new Map();
  let expected = 0, received = 0;
  data.payments.forEach((p) => {
    if (p.month !== month || !p.paid) return;
    const amount = Number(p.amount) || 0;
    if (p.studentId) { paid.set(p.studentId, amount); return; }
    expected += Number(p.fee) || amount;
    received += amount;
  });
  const students = data.students.filter((s) => enrolled(s, month))
    .map((s) => ({ ...s, fee: monthFee(s.fee, "physical", month), paid: paid.has(s.id) }));
  const unpaid = students.filter((s) => !s.paid);
  students.forEach((s) => {
    expected += s.fee;
    if (s.paid) received += paid.get(s.id);
  });
  return { expected, received, pending: unpaid.reduce((n, s) => n + s.fee, 0), students, unpaid };
}

// The month to open on: this month, or the first month a student starts when
// no one has started yet.
export function openingMonth(data, thisMonth) {
  if (!data.students.length || data.students.some((s) => enrolled(s, thisMonth))) return thisMonth;
  return data.students.map((s) => s.joinedMonth).sort()[0];
}
