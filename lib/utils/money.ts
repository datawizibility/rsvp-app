/**
 * Money helpers.
 *
 * All amounts are stored and passed around as integer **paise** (1 rupee = 100
 * paise). Never store currency as a float — binary floating point cannot
 * represent 0.10 exactly and cents drift once you start summing.
 *
 * Display formatting uses the Indian digit grouping (₹1,25,000) via `en-IN`.
 */

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * Parse a user-entered rupee amount into paise.
 * Accepts "125000", "1,25,000", "₹1,25,000.50", " 1250.5 ".
 * Returns null when the input is not a valid non-negative money value.
 */
export function rupeesToPaise(
  input: string | number | null | undefined,
): number | null {
  if (input === null || input === undefined) return null;

  const cleaned = String(input).replace(/[₹,\s]/g, "");
  if (cleaned === "" || !/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const paise = Math.round(Number(cleaned) * 100);
  return Number.isSafeInteger(paise) ? paise : null;
}

/** Paise -> rupees, for pre-filling amount inputs. */
export function paiseToRupees(paise: number): number {
  return paise / 100;
}

/** Human-readable INR, e.g. 12500000 -> "₹1,25,000". */
export function formatPaise(paise: number): string {
  return INR.format(paise / 100);
}

export function sumPaise(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export type PaymentModeGroup = "cash" | "bank" | "other";

/** Collapse the payment modes into the two buckets organisers reconcile against. */
export function paymentModeGroup(mode: string): PaymentModeGroup {
  if (mode === "cash") return "cash";
  if (mode === "bank_transfer" || mode === "upi" || mode === "cheque" || mode === "card") {
    return "bank";
  }
  return "other";
}
