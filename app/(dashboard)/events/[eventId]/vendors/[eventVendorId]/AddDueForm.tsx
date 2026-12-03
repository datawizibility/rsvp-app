"use client";

import { useActionState } from "react";
import { addDueAction, type VendorFormState } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";

export function AddDueForm({
  eventId,
  eventVendorId,
  today,
  suggestedAmount,
}: {
  eventId: string;
  eventVendorId: string;
  today: string;
  suggestedAmount: string;
}) {
  const [state, formAction, pending] = useActionState<VendorFormState, FormData>(
    addDueAction,
    null,
  );

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="eventVendorId" value={eventVendorId} />

      <Field label="What">
        <Input name="label" placeholder="Advance, instalment, balance" />
      </Field>
      <Field label="Amount (₹)">
        <Input
          name="amount"
          inputMode="decimal"
          required
          defaultValue={suggestedAmount}
          placeholder="50,000"
        />
      </Field>
      <Field label="Due date">
        <Input name="dueDate" type="date" defaultValue={today} required />
      </Field>
      <Field label="Notes">
        <Input name="notes" placeholder="Optional" />
      </Field>

      {state?.error && (
        <p className="sm:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p className="sm:col-span-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          {state.success}
        </p>
      )}

      <div className="sm:col-span-2">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Adding…" : "Add scheduled payment"}
        </Button>
      </div>
    </form>
  );
}
