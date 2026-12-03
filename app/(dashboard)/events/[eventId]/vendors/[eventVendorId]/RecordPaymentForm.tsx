"use client";

import { useActionState } from "react";
import { recordPaymentAction, type VendorFormState } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";

const MODES = [
  ["cash", "Cash"],
  ["bank_transfer", "Bank transfer"],
  ["upi", "UPI"],
  ["cheque", "Cheque"],
  ["card", "Card"],
  ["other", "Other"],
] as const;

export function RecordPaymentForm({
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
    recordPaymentAction,
    null,
  );

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="eventVendorId" value={eventVendorId} />

      <Field label="Amount (₹)">
        <Input
          name="amount"
          inputMode="decimal"
          required
          defaultValue={suggestedAmount}
          placeholder="50,000"
        />
      </Field>
      <Field label="Paid on">
        <Input name="paidAt" type="date" defaultValue={today} required />
      </Field>
      <Field label="Mode">
        <Select name="mode" defaultValue="cash">
          {MODES.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Reference (UTR / cheque / UPI)">
        <Input name="reference" placeholder="Optional" />
      </Field>
      <Field label="Paid to">
        <Input name="paidTo" placeholder="If different from the vendor" />
      </Field>
      <Field label="Account label">
        <Input name="accountLabel" placeholder="HDFC ****1234" />
      </Field>
      <Field label="Receipt (PDF or image)">
        <Input name="receipt" type="file" accept="image/*,application/pdf" />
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
        <Button type="submit" disabled={pending}>
          {pending ? "Recording…" : "Record payment"}
        </Button>
      </div>
    </form>
  );
}
