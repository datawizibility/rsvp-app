"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/session";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { saveUpload } from "@/lib/storage/media";
import { rupeesToPaise } from "@/lib/utils/money";
import {
  vendorDueSchema,
  vendorEngagementSchema,
  vendorPaymentSchema,
  vendorQuoteSchema,
  vendorSchema,
} from "@/lib/validation/schemas";
import {
  addQuote,
  addVendorToEvent,
  deleteQuote,
  recordPayment,
  removeEngagement,
  selectQuote,
  updateEngagement,
  voidPayment,
} from "@/lib/services/vendors";
import {
  addVendorDue,
  deleteVendorDue,
  setDueStatus,
} from "@/lib/services/budget";

export type VendorFormState = { error?: string; success?: string } | null;

function field(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function knownErrorMessage(error: unknown): string | null {
  if (
    error instanceof ValidationError ||
    error instanceof NotFoundError ||
    error instanceof ForbiddenError
  ) {
    return error.message;
  }
  return null;
}

function revalidateVendor(eventId: string, eventVendorId?: string) {
  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/budget`);
  revalidatePath(`/events/${eventId}/vendors`);
  if (eventVendorId) {
    revalidatePath(`/events/${eventId}/vendors/${eventVendorId}`);
  }
}

async function saveOptionalDocument(
  formData: FormData,
  key: string,
): Promise<{ url?: string; error?: string }> {
  const file = formData.get(key);
  if (!(file instanceof File) || file.size === 0) return {};
  try {
    const url = await saveUpload(file, { allow: ["image", "document"] });
    return { url };
  } catch (error) {
    if (error instanceof ValidationError) return { error: error.message };
    return { error: "The file could not be uploaded. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Vendor engagements
// ---------------------------------------------------------------------------

export async function addVendorAction(
  _prev: VendorFormState,
  formData: FormData,
): Promise<VendorFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const mode = String(formData.get("mode") ?? "existing");
  const role = field(formData, "role");
  const functionId = field(formData, "functionId");
  const notes = field(formData, "notes");

  const agreedRaw = field(formData, "agreedAmount");
  const agreedAmount = agreedRaw === null ? 0 : rupeesToPaise(agreedRaw);
  if (agreedAmount === null || agreedAmount < 0) {
    return { error: "Enter a valid agreed amount, or leave it blank." };
  }

  try {
    if (mode === "new") {
      const parsed = vendorSchema.safeParse({
        name: field(formData, "name") ?? "",
        category: field(formData, "category") ?? "other",
        contactName: field(formData, "contactName"),
        mobile: field(formData, "mobile"),
        email: field(formData, "email"),
        address: field(formData, "address"),
        gstin: field(formData, "gstin"),
        notes: field(formData, "vendorNotes"),
      });
      if (!parsed.success) {
        return { error: "Please check the vendor name and category." };
      }
      await addVendorToEvent(userId, eventId, {
        newVendor: parsed.data,
        role,
        functionId,
        agreedAmount,
        notes,
      });
    } else {
      const vendorId = field(formData, "vendorId");
      if (!vendorId) return { error: "Choose a vendor from the directory." };
      await addVendorToEvent(userId, eventId, {
        vendorId,
        role,
        functionId,
        agreedAmount,
        notes,
      });
    }
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateVendor(eventId);
  return { success: "Vendor added to this event." };
}

export async function updateEngagementAction(
  _prev: VendorFormState,
  formData: FormData,
): Promise<VendorFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));

  const agreedRaw = field(formData, "agreedAmount");
  const agreedAmount = agreedRaw === null ? 0 : rupeesToPaise(agreedRaw);
  if (agreedAmount === null || agreedAmount < 0) {
    return { error: "Enter a valid agreed amount." };
  }

  const parsed = vendorEngagementSchema.safeParse({
    role: field(formData, "role"),
    functionId: field(formData, "functionId"),
    status: field(formData, "status") ?? undefined,
    notes: field(formData, "notes"),
  });
  if (!parsed.success) {
    return { error: "Please check the vendor details." };
  }

  try {
    await updateEngagement(userId, eventId, eventVendorId, {
      ...parsed.data,
      agreedAmount,
    });
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateVendor(eventId, eventVendorId);
  return { success: "Vendor details updated." };
}

export async function removeVendorAction(
  _prev: VendorFormState,
  formData: FormData,
): Promise<VendorFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));

  try {
    await removeEngagement(userId, eventId, eventVendorId);
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateVendor(eventId);
  redirect(`/events/${eventId}/vendors`);
}

// ---------------------------------------------------------------------------
// Quotations
// ---------------------------------------------------------------------------

export async function addQuoteAction(
  _prev: VendorFormState,
  formData: FormData,
): Promise<VendorFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));

  const amount = rupeesToPaise(field(formData, "amount"));
  if (amount === null || amount <= 0) {
    return { error: "Enter a quotation amount greater than zero." };
  }

  const parsed = vendorQuoteSchema.safeParse({
    amount: field(formData, "amount") ?? "",
    quoteDate: field(formData, "quoteDate") ?? "",
    reference: field(formData, "reference"),
    notes: field(formData, "notes"),
  });
  if (!parsed.success) {
    return { error: "Please check the quotation amount and date." };
  }

  const document = await saveOptionalDocument(formData, "document");
  if (document.error) return { error: document.error };

  try {
    await addQuote(userId, eventId, eventVendorId, {
      amount,
      quoteDate: parsed.data.quoteDate,
      reference: parsed.data.reference,
      notes: parsed.data.notes,
      documentUrl: document.url,
    });
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateVendor(eventId, eventVendorId);
  return { success: "Quotation added." };
}

export async function selectQuoteAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));
  const quoteId = String(formData.get("quoteId"));

  await selectQuote(userId, eventId, quoteId);
  revalidateVendor(eventId, eventVendorId);
}

export async function deleteQuoteAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));
  const quoteId = String(formData.get("quoteId"));

  await deleteQuote(userId, eventId, quoteId);
  revalidateVendor(eventId, eventVendorId);
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export async function recordPaymentAction(
  _prev: VendorFormState,
  formData: FormData,
): Promise<VendorFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));

  const amount = rupeesToPaise(field(formData, "amount"));
  if (amount === null || amount <= 0) {
    return { error: "Enter a payment amount greater than zero." };
  }

  const parsed = vendorPaymentSchema.safeParse({
    amount: field(formData, "amount") ?? "",
    paidAt: field(formData, "paidAt") ?? "",
    mode: field(formData, "mode") ?? "",
    reference: field(formData, "reference"),
    paidTo: field(formData, "paidTo"),
    accountLabel: field(formData, "accountLabel"),
    notes: field(formData, "notes"),
  });
  if (!parsed.success) {
    return { error: "Please check the amount, date and payment mode." };
  }

  const receipt = await saveOptionalDocument(formData, "receipt");
  if (receipt.error) return { error: receipt.error };

  try {
    await recordPayment(userId, eventId, eventVendorId, {
      amount,
      paidAt: parsed.data.paidAt,
      mode: parsed.data.mode,
      reference: parsed.data.reference,
      paidTo: parsed.data.paidTo,
      accountLabel: parsed.data.accountLabel,
      notes: parsed.data.notes,
      receiptUrl: receipt.url,
    });
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateVendor(eventId, eventVendorId);
  return { success: "Payment recorded." };
}

export async function voidPaymentAction(
  _prev: VendorFormState,
  formData: FormData,
): Promise<VendorFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));
  const paymentId = String(formData.get("paymentId"));

  try {
    await voidPayment(userId, eventId, paymentId, field(formData, "reason"));
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateVendor(eventId, eventVendorId);
  return { success: "Payment voided." };
}

// ---------------------------------------------------------------------------
// Payment schedule (dues)
// ---------------------------------------------------------------------------

export async function addDueAction(
  _prev: VendorFormState,
  formData: FormData,
): Promise<VendorFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));

  const amount = rupeesToPaise(field(formData, "amount"));
  if (amount === null || amount <= 0) {
    return { error: "Enter a scheduled amount greater than zero." };
  }

  const parsed = vendorDueSchema.safeParse({
    label: field(formData, "label"),
    amount: field(formData, "amount") ?? "",
    dueDate: field(formData, "dueDate") ?? "",
    notes: field(formData, "notes"),
  });
  if (!parsed.success) {
    return { error: "Please check the amount and due date." };
  }

  try {
    await addVendorDue(userId, eventId, eventVendorId, {
      label: parsed.data.label,
      amount,
      dueDate: parsed.data.dueDate,
      notes: parsed.data.notes,
    });
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateVendor(eventId, eventVendorId);
  return { success: "Scheduled payment added." };
}

export async function setDueStatusAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));
  const dueId = String(formData.get("dueId"));
  const status = String(formData.get("status"));

  if (status !== "pending" && status !== "settled" && status !== "waived") {
    throw new ValidationError("Unknown payment status.");
  }

  await setDueStatus(userId, eventId, dueId, status);
  revalidateVendor(eventId, eventVendorId);
}

export async function deleteDueAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const eventVendorId = String(formData.get("eventVendorId"));
  const dueId = String(formData.get("dueId"));

  await deleteVendorDue(userId, eventId, dueId);
  revalidateVendor(eventId, eventVendorId);
}
