"use client";

import { useActionState } from "react";
import { setBudgetAction, type BudgetFormState } from "./actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";

export function BudgetTotalForm({
  eventId,
  initialAmount,
  initialNotes,
}: {
  eventId: string;
  initialAmount: string;
  initialNotes: string;
}) {
  const [state, formAction, pending] = useActionState<BudgetFormState, FormData>(
    setBudgetAction,
    null,
  );

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="eventId" value={eventId} />
      <Field label="Total budget (₹)">
        <Input
          name="totalAmount"
          inputMode="decimal"
          defaultValue={initialAmount}
          placeholder="15,00,000"
        />
      </Field>
      <Field label="Notes">
        <Input name="notes" defaultValue={initialNotes} placeholder="Optional" />
      </Field>
      <div className="flex items-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save budget"}
        </Button>
      </div>

      {state?.error && (
        <p className="sm:col-span-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p className="sm:col-span-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          {state.success}
        </p>
      )}
    </form>
  );
}
