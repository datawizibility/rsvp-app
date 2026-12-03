"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/lib/session";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { rupeesToPaise } from "@/lib/utils/money";
import { budgetLineSchema } from "@/lib/validation/schemas";
import {
  BUDGET_CATEGORIES,
  addCustomBudgetLine,
  deleteBudgetLine,
  setBudgetTotal,
  setCategoryAllocation,
} from "@/lib/services/budget";

export type BudgetFormState = { error?: string; success?: string } | null;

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

function revalidateBudget(eventId: string) {
  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/budget`);
  revalidatePath(`/events/${eventId}/vendors`);
}

export async function setBudgetAction(
  _prev: BudgetFormState,
  formData: FormData,
): Promise<BudgetFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));

  const raw = field(formData, "totalAmount");
  const totalAmount = raw === null ? 0 : rupeesToPaise(raw);
  if (totalAmount === null || totalAmount < 0) {
    return { error: "Enter a valid total budget, or leave it blank to clear it." };
  }

  try {
    await setBudgetTotal(userId, eventId, totalAmount, field(formData, "notes"));
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateBudget(eventId);
  return { success: "Budget saved." };
}

/**
 * Save every category allocation in one submit. Blank means "no allocation",
 * which removes the line instead of storing a zero.
 */
export async function saveAllocationsAction(
  _prev: BudgetFormState,
  formData: FormData,
): Promise<BudgetFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));

  const updates: { category: (typeof BUDGET_CATEGORIES)[number]; amount: number }[] = [];

  for (const category of BUDGET_CATEGORIES) {
    const raw = field(formData, `alloc_${category}`);
    if (raw === null) {
      updates.push({ category, amount: 0 });
      continue;
    }
    const amount = rupeesToPaise(raw);
    if (amount === null || amount < 0) {
      return { error: `Enter a valid amount for ${category}.` };
    }
    updates.push({ category, amount });
  }

  try {
    for (const update of updates) {
      await setCategoryAllocation(userId, eventId, update.category, update.amount);
    }
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateBudget(eventId);
  return { success: "Allocations saved." };
}

export async function addCustomLineAction(
  _prev: BudgetFormState,
  formData: FormData,
): Promise<BudgetFormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));

  const parsed = budgetLineSchema.safeParse({
    label: field(formData, "label"),
    allocatedAmount: field(formData, "allocatedAmount") ?? "",
  });
  if (!parsed.success) return { error: "Enter a name and an amount." };

  const amount = rupeesToPaise(parsed.data.allocatedAmount);
  if (amount === null || amount <= 0) {
    return { error: "Enter an amount greater than zero." };
  }
  if (!parsed.data.label) return { error: "Give this budget line a name." };

  try {
    await addCustomBudgetLine(userId, eventId, {
      label: parsed.data.label,
      amount,
    });
  } catch (error) {
    const message = knownErrorMessage(error);
    if (message) return { error: message };
    throw error;
  }

  revalidateBudget(eventId);
  return { success: "Budget line added." };
}

export async function deleteCustomLineAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const lineId = String(formData.get("lineId"));

  await deleteBudgetLine(userId, eventId, lineId);
  revalidateBudget(eventId);
}
