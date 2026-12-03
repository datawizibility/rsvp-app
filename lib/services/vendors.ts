import type { EngagementStatus, PaymentMode, VendorCategory } from "@prisma/client";
import { prisma } from "@/lib/db";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { paymentModeGroup } from "@/lib/utils/money";
import { getEventForUser } from "./events";
import { requireWorkspace } from "./workspaces";

export type VendorInput = {
  name: string;
  category?: VendorCategory;
  contactName?: string | null;
  mobile?: string | null;
  email?: string | null;
  address?: string | null;
  gstin?: string | null;
  notes?: string | null;
};

export type EngagementInput = {
  role?: string | null;
  functionId?: string | null;
  status?: EngagementStatus;
  notes?: string | null;
  agreedAmount?: number;
};

export type QuoteInput = {
  amount: number;
  quoteDate: Date;
  reference?: string | null;
  notes?: string | null;
  documentUrl?: string | null;
};

export type PaymentInput = {
  amount: number;
  paidAt: Date;
  mode: PaymentMode;
  reference?: string | null;
  paidTo?: string | null;
  accountLabel?: string | null;
  notes?: string | null;
  receiptUrl?: string | null;
};

const engagementInclude = {
  vendor: true,
  function: { select: { id: true, name: true } },
  quotes: { orderBy: { createdAt: "desc" as const } },
  payments: { orderBy: { paidAt: "desc" as const } },
  dues: { orderBy: { dueDate: "asc" as const } },
};

type PaymentForSummary = { amount: number; mode: string; voidedAt: Date | null };

/**
 * Derive the money view for one engagement. Nothing here is stored: committed
 * is `agreedAmount`, paid is the sum of live payments, due is the difference.
 */
export function summariseEngagement(row: {
  agreedAmount: number;
  payments: PaymentForSummary[];
}) {
  let paid = 0;
  let cashPaid = 0;
  let bankPaid = 0;
  let otherPaid = 0;

  for (const payment of row.payments) {
    if (payment.voidedAt) continue;
    paid += payment.amount;
    const group = paymentModeGroup(payment.mode);
    if (group === "cash") cashPaid += payment.amount;
    else if (group === "bank") bankPaid += payment.amount;
    else otherPaid += payment.amount;
  }

  return { paid, cashPaid, bankPaid, otherPaid, due: row.agreedAmount - paid };
}

// ---------------------------------------------------------------------------
// Workspace vendor directory
// ---------------------------------------------------------------------------

export async function listVendors(userId: string) {
  const workspace = await requireWorkspace(userId);
  return prisma.vendor.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { name: "asc" },
  });
}

export async function createVendor(userId: string, input: VendorInput) {
  const workspace = await requireWorkspace(userId);
  return prisma.vendor.create({
    data: { workspaceId: workspace.id, ...input, name: input.name.trim() },
  });
}

export async function updateVendor(
  userId: string,
  vendorId: string,
  input: Partial<VendorInput>,
) {
  const workspace = await requireWorkspace(userId);
  const result = await prisma.vendor.updateMany({
    where: { id: vendorId, workspaceId: workspace.id },
    data: input,
  });
  if (result.count === 0) throw new NotFoundError("Vendor not found");
}

export async function deleteVendor(userId: string, vendorId: string) {
  const workspace = await requireWorkspace(userId);
  const vendor = await prisma.vendor.findFirst({
    where: { id: vendorId, workspaceId: workspace.id },
    select: { id: true, _count: { select: { engagements: true } } },
  });
  if (!vendor) throw new NotFoundError("Vendor not found");
  if (vendor._count.engagements > 0) {
    throw new ValidationError(
      "This vendor is used by one or more events and cannot be deleted.",
    );
  }
  await prisma.vendor.delete({ where: { id: vendor.id } });
}

// ---------------------------------------------------------------------------
// Event engagements
// ---------------------------------------------------------------------------

export async function listEventVendors(userId: string, eventId: string) {
  await getEventForUser(userId, eventId);
  const rows = await prisma.eventVendor.findMany({
    where: { eventId },
    include: engagementInclude,
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => ({ ...row, ...summariseEngagement(row) }));
}

export async function getEventVendor(
  userId: string,
  eventId: string,
  eventVendorId: string,
) {
  const event = await getEventForUser(userId, eventId);
  const row = await prisma.eventVendor.findFirst({
    where: { id: eventVendorId, eventId },
    include: engagementInclude,
  });
  if (!row) throw new NotFoundError("Vendor not found");
  return {
    ...row,
    ...summariseEngagement(row),
    workspaceId: event.workspaceId,
  };
}

export async function addVendorToEvent(
  userId: string,
  eventId: string,
  input: {
    vendorId?: string | null;
    newVendor?: VendorInput | null;
    role?: string | null;
    functionId?: string | null;
    agreedAmount?: number;
    notes?: string | null;
  },
) {
  const event = await getEventForUser(userId, eventId);

  let vendorId = input.vendorId ?? null;
  if (!vendorId) {
    if (!input.newVendor?.name?.trim()) {
      throw new ValidationError("Choose an existing vendor or enter a new name.");
    }
    const vendor = await prisma.vendor.create({
      data: {
        workspaceId: event.workspaceId,
        ...input.newVendor,
        name: input.newVendor.name.trim(),
      },
      select: { id: true },
    });
    vendorId = vendor.id;
  } else {
    const vendor = await prisma.vendor.findFirst({
      where: { id: vendorId, workspaceId: event.workspaceId },
      select: { id: true },
    });
    if (!vendor) throw new NotFoundError("Vendor not found");
  }

  await assertFunctionInEvent(eventId, input.functionId ?? null);

  const agreedAmount = input.agreedAmount ?? 0;
  return prisma.eventVendor.create({
    data: {
      eventId,
      vendorId,
      role: input.role?.trim() || null,
      functionId: input.functionId || null,
      agreedAmount,
      notes: input.notes ?? null,
      status: agreedAmount > 0 ? "confirmed" : "quoted",
    },
  });
}

export async function updateEngagement(
  userId: string,
  eventId: string,
  eventVendorId: string,
  input: EngagementInput,
) {
  await getEventForUser(userId, eventId);
  await assertFunctionInEvent(eventId, input.functionId ?? null);

  const result = await prisma.eventVendor.updateMany({
    where: { id: eventVendorId, eventId },
    data: {
      role: input.role,
      functionId: input.functionId === undefined ? undefined : input.functionId || null,
      status: input.status,
      notes: input.notes,
      agreedAmount: input.agreedAmount,
    },
  });
  if (result.count === 0) throw new NotFoundError("Vendor not found");
}

export async function removeEngagement(
  userId: string,
  eventId: string,
  eventVendorId: string,
) {
  await getEventForUser(userId, eventId);

  const livePayments = await prisma.vendorPayment.count({
    where: { eventVendorId, eventVendor: { eventId }, voidedAt: null },
  });
  if (livePayments > 0) {
    throw new ValidationError(
      "Void all payments for this vendor before removing them from the event.",
    );
  }

  const deleted = await prisma.eventVendor.deleteMany({
    where: { id: eventVendorId, eventId },
  });
  if (deleted.count === 0) throw new NotFoundError("Vendor not found");
}

async function assertFunctionInEvent(eventId: string, functionId: string | null) {
  if (!functionId) return;
  const fn = await prisma.eventFunction.findFirst({
    where: { id: functionId, eventId },
    select: { id: true },
  });
  if (!fn) throw new NotFoundError("Function not found");
}

// ---------------------------------------------------------------------------
// Quotations
// ---------------------------------------------------------------------------

export async function addQuote(
  userId: string,
  eventId: string,
  eventVendorId: string,
  input: QuoteInput,
) {
  await getEventForUser(userId, eventId);
  const engagement = await prisma.eventVendor.findFirst({
    where: { id: eventVendorId, eventId },
    select: { id: true },
  });
  if (!engagement) throw new NotFoundError("Vendor not found");

  return prisma.vendorQuote.create({
    data: { eventVendorId, ...input },
  });
}

/**
 * Accept a quotation. In one transaction: every other quote for the engagement
 * is marked rejected, this one selected, and the commitment is copied onto the
 * engagement so "committed" always reflects the accepted price.
 */
export async function selectQuote(
  userId: string,
  eventId: string,
  quoteId: string,
) {
  await getEventForUser(userId, eventId);

  const quote = await prisma.vendorQuote.findFirst({
    where: { id: quoteId, eventVendor: { eventId } },
    select: { id: true, eventVendorId: true, amount: true },
  });
  if (!quote) throw new NotFoundError("Quotation not found");

  return prisma.$transaction(async (tx) => {
    await tx.vendorQuote.updateMany({
      where: { eventVendorId: quote.eventVendorId, id: { not: quote.id } },
      data: { status: "rejected" },
    });
    await tx.vendorQuote.update({
      where: { id: quote.id },
      data: { status: "selected" },
    });
    return tx.eventVendor.update({
      where: { id: quote.eventVendorId },
      data: { agreedAmount: quote.amount, status: "confirmed" },
    });
  });
}

export async function deleteQuote(
  userId: string,
  eventId: string,
  quoteId: string,
) {
  await getEventForUser(userId, eventId);

  const quote = await prisma.vendorQuote.findFirst({
    where: { id: quoteId, eventVendor: { eventId } },
    select: { id: true, status: true, documentUrl: true },
  });
  if (!quote) throw new NotFoundError("Quotation not found");
  if (quote.status === "selected") {
    throw new ValidationError(
      "Choose another quotation before deleting the selected one.",
    );
  }

  await prisma.vendorQuote.delete({ where: { id: quote.id } });

  if (quote.documentUrl) {
    const { deleteUpload } = await import("@/lib/storage/media");
    await deleteUpload(quote.documentUrl);
  }
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export async function recordPayment(
  userId: string,
  eventId: string,
  eventVendorId: string,
  input: PaymentInput,
) {
  await getEventForUser(userId, eventId);

  const engagement = await prisma.eventVendor.findFirst({
    where: { id: eventVendorId, eventId },
    select: { id: true, status: true },
  });
  if (!engagement) throw new NotFoundError("Vendor not found");

  const payment = await prisma.vendorPayment.create({
    data: { eventVendorId, createdById: userId, ...input },
  });

  if (engagement.status === "quoted") {
    await prisma.eventVendor.update({
      where: { id: eventVendorId },
      data: { status: "confirmed" },
    });
  }

  return payment;
}

export async function voidPayment(
  userId: string,
  eventId: string,
  paymentId: string,
  reason?: string | null,
) {
  await getEventForUser(userId, eventId);

  const payment = await prisma.vendorPayment.findFirst({
    where: { id: paymentId, eventVendor: { eventId } },
    select: { id: true, voidedAt: true },
  });
  if (!payment) throw new NotFoundError("Payment not found");
  if (payment.voidedAt) throw new ValidationError("This payment is already voided.");

  return prisma.vendorPayment.update({
    where: { id: payment.id },
    data: {
      voidedAt: new Date(),
      voidedReason: reason?.trim() || "Voided by organiser",
    },
  });
}

// ---------------------------------------------------------------------------
// Aggregates
// ---------------------------------------------------------------------------

export async function getEventVendorSummary(userId: string, eventId: string) {
  const rows = await listEventVendors(userId, eventId);
  return summariseEngagements(rows);
}

type SummaryRow = {
  agreedAmount: number;
  paid: number;
  cashPaid: number;
  bankPaid: number;
  otherPaid: number;
  due: number;
};

export function summariseEngagements(rows: SummaryRow[]) {
  let committed = 0;
  let paid = 0;
  let cashPaid = 0;
  let bankPaid = 0;
  let otherPaid = 0;
  let due = 0;
  let overpaid = 0;

  for (const row of rows) {
    committed += row.agreedAmount;
    paid += row.paid;
    cashPaid += row.cashPaid;
    bankPaid += row.bankPaid;
    otherPaid += row.otherPaid;
    if (row.due > 0) due += row.due;
    else overpaid += -row.due;
  }

  return {
    vendorCount: rows.length,
    committed,
    paid,
    due,
    overpaid,
    cashPaid,
    bankPaid,
    otherPaid,
    unpaidCount: rows.filter((row) => row.due > 0).length,
  };
}
