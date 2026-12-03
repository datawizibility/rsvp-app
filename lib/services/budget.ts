import type { DueStatus, VendorCategory } from "@prisma/client";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { paymentModeGroup } from "@/lib/utils/money";
import { getEventForUser } from "./events";

/**
 * Budgets and payment schedules.
 *
 * Both are *plans*, deliberately kept separate from VendorPayment, which is the
 * record of money that actually moved. Committed spend comes from
 * EventVendor.agreedAmount; paid comes from live VendorPayment rows; a
 * VendorDue is just a date and an amount to expect.
 */

export const BUDGET_CATEGORIES: VendorCategory[] = [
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
];

export type BudgetCategoryRow = {
  key: string;
  lineId: string | null;
  category: VendorCategory | null;
  label: string;
  allocated: number;
  committed: number;
  paid: number;
  remaining: number;
};

export type DueRow = {
  id: string;
  eventVendorId: string;
  vendorName: string;
  label: string | null;
  amount: number;
  dueDate: Date;
  status: DueStatus;
  settledAt: Date | null;
  overdue: boolean;
};

export function startOfDay(date: Date = new Date()) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function isOverdue(
  due: { status: DueStatus; dueDate: Date },
  now: Date = new Date(),
) {
  return due.status === "pending" && due.dueDate.getTime() < startOfDay(now).getTime();
}

export function summariseDues(dues: DueRow[], now: Date = new Date()) {
  let pending = 0;
  let pendingAmount = 0;
  let overdue = 0;
  let overdueAmount = 0;
  const horizon = new Date(startOfDay(now));
  horizon.setDate(horizon.getDate() + 30);

  for (const due of dues) {
    if (due.status !== "pending") continue;
    pending += 1;
    pendingAmount += due.amount;
    if (due.overdue) {
      overdue += 1;
      overdueAmount += due.amount;
    }
  }

  const upcoming = dues.filter(
    (due) =>
      due.status === "pending" &&
      !due.overdue &&
      due.dueDate.getTime() <= horizon.getTime(),
  );

  return {
    pending,
    pendingAmount,
    overdue,
    overdueAmount,
    upcomingCount: upcoming.length,
    upcomingAmount: upcoming.reduce((total, due) => total + due.amount, 0),
    nextDue: dues.find((due) => due.status === "pending") ?? null,
  };
}

export async function getBudgetOverview(userId: string, eventId: string) {
  await getEventForUser(userId, eventId);

  const [budget, engagements, dues] = await Promise.all([
    prisma.eventBudget.findUnique({
      where: { eventId },
      include: {
        lines: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      },
    }),
    prisma.eventVendor.findMany({
      where: { eventId, status: { not: "cancelled" } },
      select: {
        agreedAmount: true,
        vendor: { select: { category: true } },
        payments: {
          where: { voidedAt: null },
          select: { amount: true, mode: true },
        },
      },
    }),
    listEventDues(userId, eventId),
  ]);

  const committedByCategory = new Map<VendorCategory, number>();
  const paidByCategory = new Map<VendorCategory, number>();
  let committed = 0;
  let paid = 0;
  let cashPaid = 0;
  let bankPaid = 0;
  let otherPaid = 0;

  for (const engagement of engagements) {
    const category = engagement.vendor.category;
    let paidHere = 0;
    for (const payment of engagement.payments) {
      paidHere += payment.amount;
      const group = paymentModeGroup(payment.mode);
      if (group === "cash") cashPaid += payment.amount;
      else if (group === "bank") bankPaid += payment.amount;
      else otherPaid += payment.amount;
    }
    committed += engagement.agreedAmount;
    paid += paidHere;
    committedByCategory.set(
      category,
      (committedByCategory.get(category) ?? 0) + engagement.agreedAmount,
    );
    paidByCategory.set(category, (paidByCategory.get(category) ?? 0) + paidHere);
  }

  const lines = budget?.lines ?? [];

  const rows: BudgetCategoryRow[] = BUDGET_CATEGORIES.map((category) => {
    const line = lines.find((entry) => entry.category === category) ?? null;
    const allocated = line?.allocatedAmount ?? 0;
    const categoryCommitted = committedByCategory.get(category) ?? 0;
    return {
      key: category,
      lineId: line?.id ?? null,
      category,
      label: category,
      allocated,
      committed: categoryCommitted,
      paid: paidByCategory.get(category) ?? 0,
      remaining: allocated - categoryCommitted,
    };
  });

  const customLines: BudgetCategoryRow[] = lines
    .filter((line) => line.category === null)
    .map((line) => ({
      key: `custom:${line.id}`,
      lineId: line.id,
      category: null,
      label: line.label ?? "Custom line",
      allocated: line.allocatedAmount,
      committed: 0,
      paid: 0,
      remaining: line.allocatedAmount,
    }));

  const allocated = lines.reduce((total, line) => total + line.allocatedAmount, 0);
  const totalAmount = budget?.totalAmount ?? 0;

  return {
    totalAmount,
    notes: budget?.notes ?? null,
    rows,
    customLines,
    dues,
    dueSummary: summariseDues(dues),
    totals: {
      allocated,
      unallocated: totalAmount - allocated,
      committed,
      paid,
      cashPaid,
      bankPaid,
      otherPaid,
      budgetRemaining: totalAmount - committed,
      overBudget: totalAmount > 0 && committed > totalAmount,
    },
  };
}

// ---------------------------------------------------------------------------
// Budget envelope
// ---------------------------------------------------------------------------

async function ensureBudget(userId: string, eventId: string) {
  await getEventForUser(userId, eventId);
  return prisma.eventBudget.upsert({
    where: { eventId },
    create: { eventId },
    update: {},
    select: { id: true },
  });
}

export async function setBudgetTotal(
  userId: string,
  eventId: string,
  totalAmount: number,
  notes?: string | null,
) {
  await getEventForUser(userId, eventId);
  return prisma.eventBudget.upsert({
    where: { eventId },
    create: { eventId, totalAmount, notes: notes ?? null },
    update: { totalAmount, notes: notes ?? null },
  });
}

/**
 * Set (or clear) the allocation for a vendor category. Saving zero removes the
 * line so the table shows only deliberate allocations.
 */
export async function setCategoryAllocation(
  userId: string,
  eventId: string,
  category: VendorCategory,
  amount: number,
) {
  const budget = await ensureBudget(userId, eventId);

  if (amount <= 0) {
    await prisma.budgetLine.deleteMany({ where: { budgetId: budget.id, category } });
    return;
  }

  await prisma.budgetLine.upsert({
    where: { budgetId_category: { budgetId: budget.id, category } },
    create: { budgetId: budget.id, category, allocatedAmount: amount },
    update: { allocatedAmount: amount },
  });
}

export async function addCustomBudgetLine(
  userId: string,
  eventId: string,
  input: { label: string; amount: number },
) {
  const budget = await ensureBudget(userId, eventId);
  return prisma.budgetLine.create({
    data: {
      budgetId: budget.id,
      category: null,
      label: input.label.trim(),
      allocatedAmount: input.amount,
    },
  });
}

export async function deleteBudgetLine(
  userId: string,
  eventId: string,
  lineId: string,
) {
  await getEventForUser(userId, eventId);
  const deleted = await prisma.budgetLine.deleteMany({
    where: { id: lineId, budget: { eventId } },
  });
  if (deleted.count === 0) throw new NotFoundError("Budget line not found");
}

// ---------------------------------------------------------------------------
// Payment schedule
// ---------------------------------------------------------------------------

export async function listEventDues(userId: string, eventId: string) {
  await getEventForUser(userId, eventId);
  const rows = await prisma.vendorDue.findMany({
    where: { eventVendor: { eventId } },
    include: {
      eventVendor: {
        select: { id: true, vendor: { select: { name: true } } },
      },
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });

  return rows.map<DueRow>((row) => ({
    id: row.id,
    eventVendorId: row.eventVendorId,
    vendorName: row.eventVendor.vendor.name,
    label: row.label,
    amount: row.amount,
    dueDate: row.dueDate,
    status: row.status,
    settledAt: row.settledAt,
    overdue: isOverdue(row),
  }));
}

export async function listVendorDues(
  userId: string,
  eventId: string,
  eventVendorId: string,
) {
  await getEventForUser(userId, eventId);
  const engagement = await prisma.eventVendor.findFirst({
    where: { id: eventVendorId, eventId },
    select: { id: true },
  });
  if (!engagement) throw new NotFoundError("Vendor not found");

  const rows = await prisma.vendorDue.findMany({
    where: { eventVendorId },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => ({ ...row, overdue: isOverdue(row) }));
}

export async function addVendorDue(
  userId: string,
  eventId: string,
  eventVendorId: string,
  input: {
    label?: string | null;
    amount: number;
    dueDate: Date;
    notes?: string | null;
  },
) {
  await getEventForUser(userId, eventId);
  const engagement = await prisma.eventVendor.findFirst({
    where: { id: eventVendorId, eventId },
    select: { id: true },
  });
  if (!engagement) throw new NotFoundError("Vendor not found");

  return prisma.vendorDue.create({
    data: {
      eventVendorId,
      label: input.label?.trim() || null,
      amount: input.amount,
      dueDate: input.dueDate,
      notes: input.notes?.trim() || null,
    },
  });
}

async function findDueInEvent(eventId: string, dueId: string) {
  const due = await prisma.vendorDue.findFirst({
    where: { id: dueId, eventVendor: { eventId } },
    select: { id: true },
  });
  if (!due) throw new NotFoundError("Scheduled payment not found");
  return due;
}

export async function setDueStatus(
  userId: string,
  eventId: string,
  dueId: string,
  status: DueStatus,
) {
  await getEventForUser(userId, eventId);
  const due = await findDueInEvent(eventId, dueId);

  return prisma.vendorDue.update({
    where: { id: due.id },
    data: {
      status,
      settledAt: status === "pending" ? null : new Date(),
    },
  });
}

export async function deleteVendorDue(
  userId: string,
  eventId: string,
  dueId: string,
) {
  await getEventForUser(userId, eventId);
  const due = await findDueInEvent(eventId, dueId);
  await prisma.vendorDue.delete({ where: { id: due.id } });
}
