// Fee offers: a month in which the monthly fee of one part of the classes
// (classModes.js) is lower. January 2027: the physical classes are 50% off.
// Used for what is owed for a month (Admin → Finance, the payment slips, the
// student portal) and shown on the registration form.

export const FEE_OFFERS = [
  { mode: "physical", month: "2027-01", percentOff: 50, dv: "ޖަނަވަރީ މަހު ފީއިން 50% ލުއި" },
];

const offerFor = (mode, month) => FEE_OFFERS.find((o) => o.mode === (mode || "online") && o.month === month) || null;

// The fee owed for a month: the monthly fee less the month's offer, if any.
export function monthFee(fee, mode, month) {
  const base = Number(fee) || 0;
  const offer = offerFor(mode, month);
  return offer ? Math.round(base * (100 - offer.percentOff)) / 100 : base;
}

// The offers still to come (or this month's) for a part, to show on the
// registration form: [{ ...offer, fee }] with the fee after the offer.
export function upcomingOffers(mode, fee, fromMonth) {
  return FEE_OFFERS.filter((o) => o.mode === (mode || "online") && o.month >= fromMonth)
    .map((o) => ({ ...o, fee: monthFee(fee, mode, o.month) }));
}
