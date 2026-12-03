"use client";

import { useActionState } from "react";
import { saveAllocationsAction, type BudgetFormState } from "./actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { VENDOR_CATEGORIES, vendorCategoryLabel } from "@/lib/utils/vendorCategories";

export function AllocationForm({
  eventId,
  initial,
}: {
  eventId: string;
  initial: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState<BudgetFormState, FormData>(
    saveAllocationsAction,
    null,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="eventId" value={eventId} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {VENDOR_CATEGORIES.map((category) => (
          <Field key={category} label={vendorCategoryLabel(category)}>
            <Input
              name={`alloc_${category}`}
              inputMode="decimal"
              defaultValue={initial[category] ?? ""}
              placeholder="0"
            />
          </Field>
        ))}
      </div>

      <p className="text-xs text-slate-400">
        Leave a category blank to remove its allocation. Committed and paid
        amounts come from the vendors in that category.
      </p>

      {state?.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          {state.success}
        </p>
      )}

      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : "Save allocations"}
      </Button>
    </form>
  );
}
