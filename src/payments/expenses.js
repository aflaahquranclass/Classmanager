// Shared by the admin expense record form (ExpenseRecord.jsx) and the public
// expense form (expenses/ExpenseSubmitPage.jsx). Kept apart so the public page
// doesn't download admin code.

export const BILL_BUCKET = "expense-bills";
export const BILL_MAX_BYTES = 10 * 1024 * 1024; // the bucket's limit
export const BILL_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";

export const PAYMENT_METHODS = ["Cash", "Card", "Transfer"];
