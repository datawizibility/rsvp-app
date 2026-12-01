"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { updateEventDetailsAction, type FormState } from "../actions";

const EVENT_TYPES = [
  "wedding",
  "birthday",
  "corporate",
  "investor",
  "conference",
  "party",
  "religious",
  "other",
];

export type EventSettingsDefaults = {
  name: string;
  type: string;
  city: string;
  startDate: string;
  endDate: string;
  locationName: string;
  hostName: string;
  contactNumber: string;
};

export function EventSettingsForm({
  eventId,
  defaults,
}: {
  eventId: string;
  defaults: EventSettingsDefaults;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    updateEventDetailsAction,
    null,
  );

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />

      <Field label="Event name" className="sm:col-span-2">
        <Input name="name" defaultValue={defaults.name} required />
      </Field>
      <Field label="Event type">
        <Select name="type" defaultValue={defaults.type} required>
          {EVENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {type[0].toUpperCase() + type.slice(1)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="City">
        <Input name="city" defaultValue={defaults.city} />
      </Field>
      <Field label="Start date">
        <Input name="startDate" type="date" defaultValue={defaults.startDate} required />
      </Field>
      <Field label="End date">
        <Input name="endDate" type="date" defaultValue={defaults.endDate} />
      </Field>
      <Field label="Location / venue">
        <Input name="locationName" defaultValue={defaults.locationName} />
      </Field>
      <Field label="Host name">
        <Input name="hostName" defaultValue={defaults.hostName} />
      </Field>
      <Field label="Contact number">
        <Input name="contactNumber" defaultValue={defaults.contactNumber} />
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
          {pending ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
