import type { VendorCategory } from "@prisma/client";

/** Single source of truth for vendor/budget category order and labels. */
export const VENDOR_CATEGORIES = [
  "venue",
  "catering",
  "decor",
  "photography",
  "videography",
  "entertainment",
  "transport",
  "accommodation",
  "printing",
  "gifts",
  "makeup",
  "coordinator",
  "other",
] as const satisfies readonly VendorCategory[];

export function vendorCategoryLabel(category: string) {
  return category[0].toUpperCase() + category.slice(1);
}
