"use client";

import { useActionState, useRef } from "react";
import { voidPaymentAction, type VendorFormState } from "../actions";

export function VoidPaymentButton({
  eventId,
  eventVendorId,
  paymentId,
}: {
  eventId: string;
  eventVendorId: string;
  paymentId: string;
}) {
  const [state, formAction, pending] = useActionState<VendorFormState, FormData>(
    voidPaymentAction,
    null,
  );
  const reasonRef = useRef<HTMLInputElement>(null);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const reason = window.prompt(
          "Why are you voiding this payment?",
          "Entered by mistake",
        );
        if (reason === null) {
          event.preventDefault();
          return;
        }
        if (reasonRef.current) reasonRef.current.value = reason;
      }}
    >
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="eventVendorId" value={eventVendorId} />
      <input type="hidden" name="paymentId" value={paymentId} />
      <input type="hidden" name="reason" ref={reasonRef} defaultValue="" />
      <button
        type="submit"
        disabled={pending}
        className="text-xs text-slate-500 underline disabled:opacity-50"
      >
        {pending ? "Voiding…" : "Void"}
      </button>
      {state?.error && (
        <p className="mt-1 text-xs text-red-600">{state.error}</p>
      )}
    </form>
  );
}
