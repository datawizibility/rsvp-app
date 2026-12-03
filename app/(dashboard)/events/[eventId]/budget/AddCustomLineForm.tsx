"use client";

import { useActionState } from "react";
import { addCustomLineAction, type BudgetFormState } from "./actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";

export function AddCustomLineForm({ eventId }: { eventId: string }) {
  const [state, formAction, pending] = useActionState<BudgetFormState, FormData>(
    addCustomLineAction,
    null,
  );

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="eventId" value={eventId} />
      <Field label="Line name">
        <Input name="label" required placeholder="Gifts, priest, contingency" />
      </Field>
      <Field label="Amount (₹)">
        <Input name="allocatedAmount" inputMode="decimal" required placeholder="50,000" />
      </Field>
      <div className="flex items-end">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Adding…" : "Add line"}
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
