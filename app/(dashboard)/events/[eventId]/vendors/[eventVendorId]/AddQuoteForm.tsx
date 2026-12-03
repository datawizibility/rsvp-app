"use client";

import { useActionState } from "react";
import { addQuoteAction, type VendorFormState } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";

export function AddQuoteForm({
  eventId,
  eventVendorId,
  today,
}: {
  eventId: string;
  eventVendorId: string;
  today: string;
}) {
  const [state, formAction, pending] = useActionState<VendorFormState, FormData>(
    addQuoteAction,
    null,
  );

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="eventVendorId" value={eventVendorId} />

      <Field label="Amount (₹)">
        <Input name="amount" inputMode="decimal" required placeholder="2,50,000" />
      </Field>
      <Field label="Quote date">
        <Input name="quoteDate" type="date" defaultValue={today} required />
      </Field>
      <Field label="Reference / quote no.">
        <Input name="reference" placeholder="Optional" />
      </Field>
      <Field label="Quotation file (PDF or image)">
        <Input name="document" type="file" accept="image/*,application/pdf" />
      </Field>
      <Field label="Notes" className="sm:col-span-2">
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
          {pending ? "Adding…" : "Add quotation"}
        </Button>
      </div>
    </form>
  );
}
