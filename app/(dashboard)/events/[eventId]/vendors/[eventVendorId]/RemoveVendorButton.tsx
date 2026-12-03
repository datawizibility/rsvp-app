"use client";

import { useActionState } from "react";
import { removeVendorAction, type VendorFormState } from "../actions";

export function RemoveVendorButton({
  eventId,
  eventVendorId,
  vendorName,
}: {
  eventId: string;
  eventVendorId: string;
  vendorName: string;
}) {
  const [state, formAction, pending] = useActionState<VendorFormState, FormData>(
    removeVendorAction,
    null,
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Remove "${vendorName}" from this event? Quotations are deleted; payments must be voided first.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="eventVendorId" value={eventVendorId} />
      <button
        type="submit"
        disabled={pending}
        className="text-xs text-red-600 underline disabled:opacity-50"
      >
        {pending ? "Removing…" : "Remove from event"}
      </button>
      {state?.error && (
        <p className="mt-1 text-xs text-red-600">{state.error}</p>
      )}
    </form>
  );
}
