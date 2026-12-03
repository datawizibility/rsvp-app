"use client";

import { useActionState } from "react";
import { updateEngagementAction, type VendorFormState } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";

const STATUSES = ["quoted", "confirmed", "completed", "cancelled"] as const;

export function EditEngagementForm({
  eventId,
  eventVendorId,
  functions,
  initial,
}: {
  eventId: string;
  eventVendorId: string;
  functions: { id: string; name: string }[];
  initial: {
    role: string;
    functionId: string;
    status: string;
    notes: string;
    agreedAmount: string;
  };
}) {
  const [state, formAction, pending] = useActionState<VendorFormState, FormData>(
    updateEngagementAction,
    null,
  );

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="eventVendorId" value={eventVendorId} />

      <Field label="Role / scope">
        <Input name="role" defaultValue={initial.role} />
      </Field>
      <Field label="Function (optional)">
        <Select name="functionId" defaultValue={initial.functionId}>
          <option value="">Whole event</option>
          {functions.map((fn) => (
            <option key={fn.id} value={fn.id}>
              {fn.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Agreed amount (₹)">
        <Input
          name="agreedAmount"
          inputMode="decimal"
          defaultValue={initial.agreedAmount}
        />
      </Field>
      <Field label="Status">
        <Select name="status" defaultValue={initial.status}>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {status[0].toUpperCase() + status.slice(1)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Notes" className="sm:col-span-2">
        <Input name="notes" defaultValue={initial.notes} />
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
          {pending ? "Saving…" : "Save vendor details"}
        </Button>
      </div>
    </form>
  );
}
