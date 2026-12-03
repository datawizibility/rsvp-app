import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import "dotenv/config";

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

run("vendors and payments", () => {
  process.env.DATABASE_URL = url as string;

  const prisma = new PrismaClient({ datasources: { db: { url } } });

  let vendors: typeof import("@/lib/services/vendors");

  let userId = "";
  let otherUserId = "";
  let workspaceId = "";
  let eventId = "";
  let otherEventId = "";
  let vendorId = "";
  let engagementId = "";
  let firstQuoteId = "";
  let selectedQuoteId = "";
  let bankPaymentId = "";

  beforeAll(async () => {
    vendors = await import("@/lib/services/vendors");
    const suffix = Date.now();

    const user = await prisma.user.create({
      data: { email: `vendor_${suffix}@test.local`, passwordHash: "x", name: "Vendor Owner" },
    });
    userId = user.id;

    const other = await prisma.user.create({
      data: { email: `vendor_other_${suffix}@test.local`, passwordHash: "x", name: "Other" },
    });
    otherUserId = other.id;

    const workspace = await prisma.workspace.create({
      data: { ownerId: userId, name: "Vendor WS" },
    });
    workspaceId = workspace.id;

    const event = await prisma.event.create({
      data: {
        workspaceId,
        name: "Vendor Event",
        type: "wedding",
        startDate: new Date("2026-12-10"),
        slug: `vendor-${suffix}`,
      },
    });
    eventId = event.id;

    const otherEvent = await prisma.event.create({
      data: {
        workspaceId,
        name: "Other Event",
        type: "party",
        startDate: new Date("2026-12-20"),
        slug: `vendor-other-${suffix}`,
      },
    });
    otherEventId = otherEvent.id;
  });

  afterAll(async () => {
    // Deleting events cascades engagements, quotes and payments first, which
    // frees the vendors (EventVendor -> Vendor is RESTRICT).
    await prisma.event.deleteMany({ where: { workspaceId } });
    await prisma.vendor.deleteMany({ where: { workspaceId } });
    await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    await prisma.user.deleteMany({ where: { id: { in: [userId, otherUserId] } } });
    await prisma.$disconnect();
  });

  it("creates a workspace vendor and engages it for an event", async () => {
    const vendor = await vendors.createVendor(userId, {
      name: "Spice Garden",
      category: "catering",
      mobile: "9800000400",
    });
    vendorId = vendor.id;
    expect(await vendors.listVendors(userId)).toHaveLength(1);

    const engagement = await vendors.addVendorToEvent(userId, eventId, {
      vendorId,
      role: "Catering",
    });
    engagementId = engagement.id;
    expect(engagement.status).toBe("quoted");
    expect(engagement.agreedAmount).toBe(0);
  });

  it("adds quotations and selecting one sets the commitment", async () => {
    const first = await vendors.addQuote(userId, eventId, engagementId, {
      amount: 10_000_000,
      quoteDate: new Date("2026-11-01"),
    });
    const second = await vendors.addQuote(userId, eventId, engagementId, {
      amount: 12_000_000,
      quoteDate: new Date("2026-11-05"),
    });
    firstQuoteId = first.id;
    selectedQuoteId = second.id;

    await vendors.selectQuote(userId, eventId, second.id);

    const detail = await vendors.getEventVendor(userId, eventId, engagementId);
    expect(detail.agreedAmount).toBe(12_000_000);
    expect(detail.status).toBe("confirmed");
    expect(detail.quotes.find((q) => q.id === selectedQuoteId)?.status).toBe("selected");
    expect(detail.quotes.find((q) => q.id === firstQuoteId)?.status).toBe("rejected");
  });

  it("records cash and bank payments and splits the totals", async () => {
    await vendors.recordPayment(userId, eventId, engagementId, {
      amount: 5_000_000,
      paidAt: new Date("2026-11-10"),
      mode: "cash",
    });
    const bank = await vendors.recordPayment(userId, eventId, engagementId, {
      amount: 3_000_000,
      paidAt: new Date("2026-11-11"),
      mode: "bank_transfer",
      reference: "UTR123",
    });
    bankPaymentId = bank.id;

    const summary = await vendors.getEventVendorSummary(userId, eventId);
    expect(summary.committed).toBe(12_000_000);
    expect(summary.paid).toBe(8_000_000);
    expect(summary.due).toBe(4_000_000);
    expect(summary.cashPaid).toBe(5_000_000);
    expect(summary.bankPaid).toBe(3_000_000);
    expect(summary.unpaidCount).toBe(1);
  });

  it("voiding a payment removes it from totals but keeps the row", async () => {
    await vendors.voidPayment(userId, eventId, bankPaymentId, "Wrong UTR");

    const detail = await vendors.getEventVendor(userId, eventId, engagementId);
    expect(detail.paid).toBe(5_000_000);
    expect(detail.due).toBe(7_000_000);
    expect(detail.bankPaid).toBe(0);
    expect(detail.payments.find((p) => p.id === bankPaymentId)?.voidedAt).not.toBeNull();
  });

  it("blocks removing a vendor while live payments exist", async () => {
    await expect(
      vendors.removeEngagement(userId, eventId, engagementId),
    ).rejects.toThrow();
  });

  it("blocks deleting the selected quotation but allows deleting a rejected one", async () => {
    await expect(
      vendors.deleteQuote(userId, eventId, selectedQuoteId),
    ).rejects.toThrow();
    await vendors.deleteQuote(userId, eventId, firstQuoteId);

    const detail = await vendors.getEventVendor(userId, eventId, engagementId);
    expect(detail.quotes).toHaveLength(1);
  });

  it("blocks deleting a vendor that is still engaged", async () => {
    await expect(vendors.deleteVendor(userId, vendorId)).rejects.toThrow();
  });

  it("isolates vendors and payments by workspace owner", async () => {
    await expect(vendors.listEventVendors(otherUserId, eventId)).rejects.toThrow();
    await expect(
      vendors.getEventVendor(otherUserId, eventId, engagementId),
    ).rejects.toThrow();
    await expect(
      vendors.recordPayment(otherUserId, eventId, engagementId, {
        amount: 100,
        paidAt: new Date(),
        mode: "cash",
      }),
    ).rejects.toThrow();
  });

  it("adds a new vendor inline and marks it confirmed when an amount is set", async () => {
    const created = await vendors.addVendorToEvent(userId, otherEventId, {
      newVendor: { name: "Frame Story", category: "photography" },
      role: "Photography",
      agreedAmount: 2_000_000,
    });
    expect(created.status).toBe("confirmed");

    const rows = await vendors.listEventVendors(userId, otherEventId);
    expect(rows).toHaveLength(1);
    expect(rows[0].vendor.name).toBe("Frame Story");
    expect(rows[0].due).toBe(2_000_000);
  });
});
