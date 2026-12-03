import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import "dotenv/config";

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

run("budget and payment schedule", () => {
  process.env.DATABASE_URL = url as string;

  const prisma = new PrismaClient({ datasources: { db: { url } } });

  let budget: typeof import("@/lib/services/budget");
  let vendors: typeof import("@/lib/services/vendors");

  let userId = "";
  let otherUserId = "";
  let workspaceId = "";
  let eventId = "";
  let otherEventId = "";
  let engagementId = "";
  let customLineId = "";
  let overdueDueId = "";
  let upcomingDueId = "";

  const day = 24 * 60 * 60 * 1000;

  beforeAll(async () => {
    budget = await import("@/lib/services/budget");
    vendors = await import("@/lib/services/vendors");
    const suffix = Date.now();

    const user = await prisma.user.create({
      data: { email: `budget_${suffix}@test.local`, passwordHash: "x", name: "Budget Owner" },
    });
    userId = user.id;

    const other = await prisma.user.create({
      data: { email: `budget_other_${suffix}@test.local`, passwordHash: "x", name: "Other" },
    });
    otherUserId = other.id;

    const workspace = await prisma.workspace.create({
      data: { ownerId: userId, name: "Budget WS" },
    });
    workspaceId = workspace.id;

    const event = await prisma.event.create({
      data: {
        workspaceId,
        name: "Budget Event",
        type: "wedding",
        startDate: new Date("2027-01-10"),
        slug: `budget-${suffix}`,
      },
    });
    eventId = event.id;

    const otherEvent = await prisma.event.create({
      data: {
        workspaceId,
        name: "Other Budget Event",
        type: "party",
        startDate: new Date("2027-02-10"),
        slug: `budget-other-${suffix}`,
      },
    });
    otherEventId = otherEvent.id;

    const vendor = await vendors.createVendor(userId, {
      name: "Spice Garden",
      category: "catering",
    });
    const engagement = await vendors.addVendorToEvent(userId, eventId, {
      vendorId: vendor.id,
      role: "Catering",
      agreedAmount: 12_000_000,
    });
    engagementId = engagement.id;

    // Committed 1,20,000; paid 50,000 cash + 30,000 bank = 80,000.
    await vendors.recordPayment(userId, eventId, engagementId, {
      amount: 5_000_000,
      paidAt: new Date(),
      mode: "cash",
    });
    await vendors.recordPayment(userId, eventId, engagementId, {
      amount: 3_000_000,
      paidAt: new Date(),
      mode: "bank_transfer",
    });
  });

  afterAll(async () => {
    await prisma.event.deleteMany({ where: { workspaceId } });
    await prisma.vendor.deleteMany({ where: { workspaceId } });
    await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    await prisma.user.deleteMany({ where: { id: { in: [userId, otherUserId] } } });
    await prisma.$disconnect();
  });

  it("stores the envelope and rolls vendor commitments into its category", async () => {
    await budget.setBudgetTotal(userId, eventId, 15_000_000);
    await budget.setCategoryAllocation(userId, eventId, "catering", 13_000_000);

    const overview = await budget.getBudgetOverview(userId, eventId);
    expect(overview.totalAmount).toBe(15_000_000);

    const catering = overview.rows.find((row) => row.category === "catering");
    expect(catering?.allocated).toBe(13_000_000);
    expect(catering?.committed).toBe(12_000_000);
    expect(catering?.paid).toBe(8_000_000);
    expect(catering?.remaining).toBe(1_000_000);

    expect(overview.totals.allocated).toBe(13_000_000);
    expect(overview.totals.unallocated).toBe(2_000_000);
    expect(overview.totals.committed).toBe(12_000_000);
    expect(overview.totals.paid).toBe(8_000_000);
    expect(overview.totals.cashPaid).toBe(5_000_000);
    expect(overview.totals.bankPaid).toBe(3_000_000);
    expect(overview.totals.budgetRemaining).toBe(3_000_000);
    expect(overview.totals.overBudget).toBe(false);
  });

  it("adds custom lines to allocated totals without touching committed", async () => {
    const line = await budget.addCustomBudgetLine(userId, eventId, {
      label: "Gifts",
      amount: 500_000,
    });
    customLineId = line.id;

    const overview = await budget.getBudgetOverview(userId, eventId);
    const custom = overview.customLines.find((row) => row.lineId === customLineId);
    expect(custom?.label).toBe("Gifts");
    expect(custom?.allocated).toBe(500_000);
    expect(custom?.committed).toBe(0);
    expect(overview.totals.allocated).toBe(13_500_000);
    expect(overview.totals.committed).toBe(12_000_000);
  });

  it("clearing an allocation removes the line instead of storing zero", async () => {
    await budget.setCategoryAllocation(userId, eventId, "decor", 2_000_000);
    expect(
      (await budget.getBudgetOverview(userId, eventId)).rows.find(
        (row) => row.category === "decor",
      )?.allocated,
    ).toBe(2_000_000);

    await budget.setCategoryAllocation(userId, eventId, "decor", 0);
    const overview = await budget.getBudgetOverview(userId, eventId);
    expect(
      overview.rows.find((row) => row.category === "decor")?.allocated,
    ).toBe(0);
    expect(overview.totals.allocated).toBe(13_500_000);
  });

  it("flags overdue scheduled payments and clears them when settled", async () => {
    const yesterday = new Date(Date.now() - day);
    const nextWeek = new Date(Date.now() + 7 * day);

    const overdue = await budget.addVendorDue(userId, eventId, engagementId, {
      label: "Advance",
      amount: 2_000_000,
      dueDate: yesterday,
    });
    overdueDueId = overdue.id;

    const upcoming = await budget.addVendorDue(userId, eventId, engagementId, {
      label: "Balance",
      amount: 4_000_000,
      dueDate: nextWeek,
    });
    upcomingDueId = upcoming.id;

    const before = await budget.getBudgetOverview(userId, eventId);
    expect(before.dueSummary.pending).toBe(2);
    expect(before.dueSummary.overdue).toBe(1);
    expect(before.dueSummary.overdueAmount).toBe(2_000_000);
    expect(before.dueSummary.upcomingCount).toBe(1);
    expect(before.dueSummary.upcomingAmount).toBe(4_000_000);

    await budget.setDueStatus(userId, eventId, overdueDueId, "settled");

    const after = await budget.getBudgetOverview(userId, eventId);
    expect(after.dueSummary.pending).toBe(1);
    expect(after.dueSummary.overdue).toBe(0);
    const settled = after.dues.find((due) => due.id === overdueDueId);
    expect(settled?.status).toBe("settled");
    expect(settled?.settledAt).not.toBeNull();

    await budget.setDueStatus(userId, eventId, overdueDueId, "pending");
    const reopened = await budget.getBudgetOverview(userId, eventId);
    expect(reopened.dues.find((due) => due.id === overdueDueId)?.settledAt).toBeNull();
    expect(reopened.dueSummary.overdue).toBe(1);
  });

  it("excludes cancelled vendors from committed and paid totals", async () => {
    await prisma.eventVendor.update({
      where: { id: engagementId },
      data: { status: "cancelled" },
    });

    const overview = await budget.getBudgetOverview(userId, eventId);
    expect(overview.totals.committed).toBe(0);
    expect(overview.totals.paid).toBe(0);
    expect(overview.totals.allocated).toBe(13_500_000);

    await prisma.eventVendor.update({
      where: { id: engagementId },
      data: { status: "confirmed" },
    });
  });

  it("deletes a scheduled payment", async () => {
    await budget.deleteVendorDue(userId, eventId, upcomingDueId);
    const overview = await budget.getBudgetOverview(userId, eventId);
    expect(overview.dues.find((due) => due.id === upcomingDueId)).toBeUndefined();
  });

  it("isolates budgets and schedules by event owner", async () => {
    await expect(budget.getBudgetOverview(otherUserId, eventId)).rejects.toThrow();
    await expect(
      budget.setBudgetTotal(otherUserId, eventId, 1_000),
    ).rejects.toThrow();
    await expect(
      budget.addVendorDue(otherUserId, eventId, engagementId, {
        amount: 100,
        dueDate: new Date(),
      }),
    ).rejects.toThrow();
    await expect(
      budget.setDueStatus(otherUserId, eventId, overdueDueId, "settled"),
    ).rejects.toThrow();
  });

  it("keeps budgets independent per event", async () => {
    await budget.setBudgetTotal(userId, otherEventId, 1_000_000);
    const overview = await budget.getBudgetOverview(userId, otherEventId);
    expect(overview.totalAmount).toBe(1_000_000);
    expect(overview.dues).toHaveLength(0);

    const original = await budget.getBudgetOverview(userId, eventId);
    expect(original.totalAmount).toBe(15_000_000);
  });
});
