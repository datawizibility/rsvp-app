"use client";

import { useActionState, useState } from "react";
import { addVendorAction, type VendorFormState } from "./actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";

export const VENDOR_CATEGORIES = [
  "venue",
  "catering",
  "decor",
  "photography",
  "videography",
  "entertainment",
  "transport",
  "accommodation",
  "printing",
  "gifts",
  "makeup",
  "coordinator",
  "other",
] as const;

function label(value: string) {
  return value[0].toUpperCase() + value.slice(1);
}

export function AddVendorForm({
  eventId,
  vendors,
  functions,
}: {
  eventId: string;
  vendors: { id: string; name: string; category: string }[];
  functions: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState<VendorFormState, FormData>(
    addVendorAction,
    null,
  );
  const [mode, setMode] = useState<"existing" | "new">(
    vendors.length > 0 ? "existing" : "new",
  );

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="mode" value={mode} />

      <div className="sm:col-span-2 flex gap-2">
        <button
          type="button"
          onClick={() => setMode("existing")}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            mode === "existing"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 ring-1 ring-slate-300"
          }`}
        >
          Existing vendor
        </button>
        <button
          type="button"
          onClick={() => setMode("new")}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            mode === "new"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 ring-1 ring-slate-300"
          }`}
        >
          New vendor
        </button>
      </div>

      {mode === "existing" ? (
        <Field label="Vendor" className="sm:col-span-2">
          <Select name="vendorId" required>
            <option value="">Choose a vendor…</option>
            {vendors.map((vendor) => (
              <option key={vendor.id} value={vendor.id}>
                {vendor.name} · {label(vendor.category)}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <>
          <Field label="Vendor name">
            <Input name="name" required placeholder="Spice Garden Caterers" />
          </Field>
          <Field label="Category">
            <Select name="category" defaultValue="catering">
              {VENDOR_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {label(category)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Contact person">
            <Input name="contactName" placeholder="Optional" />
          </Field>
          <Field label="Mobile">
            <Input name="mobile" placeholder="Optional" />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" placeholder="Optional" />
          </Field>
          <Field label="GSTIN">
            <Input name="gstin" placeholder="Optional" />
          </Field>
        </>
      )}

      <Field label="Role / scope">
        <Input name="role" placeholder="Catering for reception" />
      </Field>
      <Field label="Function (optional)">
        <Select name="functionId" defaultValue="">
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
          placeholder="Leave blank until quoted"
        />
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
          {pending ? "Adding…" : "Add vendor to event"}
        </Button>
      </div>
    </form>
  );
}
