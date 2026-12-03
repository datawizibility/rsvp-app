import { describe, expect, it } from "vitest";
import {
  formatPaise,
  paiseToRupees,
  paymentModeGroup,
  rupeesToPaise,
  sumPaise,
} from "@/lib/utils/money";

describe("money helpers", () => {
  it("parses plain, grouped and currency-prefixed rupee amounts", () => {
    expect(rupeesToPaise("125000")).toBe(12_500_000);
    expect(rupeesToPaise("1,25,000")).toBe(12_500_000);
    expect(rupeesToPaise("₹1,25,000.50")).toBe(12_500_050);
    expect(rupeesToPaise(" 1250.5 ")).toBe(125_050);
    expect(rupeesToPaise(500)).toBe(50_000);
  });

  it("rejects invalid or over-precise input instead of silently rounding", () => {
    expect(rupeesToPaise("")).toBeNull();
    expect(rupeesToPaise("abc")).toBeNull();
    expect(rupeesToPaise("10.999")).toBeNull();
    expect(rupeesToPaise(null)).toBeNull();
  });

  it("round-trips paise to rupees", () => {
    expect(paiseToRupees(12_500_050)).toBe(125_000.5);
  });

  it("formats paise using Indian digit grouping", () => {
    expect(formatPaise(12_500_000)).toContain("1,25,000");
    expect(formatPaise(0)).toContain("0");
  });

  it("sums paise exactly", () => {
    expect(sumPaise([10, 20, 30])).toBe(60);
    expect(sumPaise([])).toBe(0);
  });

  it("groups payment modes into cash, bank and other", () => {
    expect(paymentModeGroup("cash")).toBe("cash");
    expect(paymentModeGroup("bank_transfer")).toBe("bank");
    expect(paymentModeGroup("upi")).toBe("bank");
    expect(paymentModeGroup("cheque")).toBe("bank");
    expect(paymentModeGroup("card")).toBe("bank");
    expect(paymentModeGroup("other")).toBe("other");
  });
});
