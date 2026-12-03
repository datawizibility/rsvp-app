import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { requireUserId } from "@/lib/session";
import { getEventDetail } from "@/lib/services/events";
import { getEventVendor } from "@/lib/services/vendors";
import { formatPaise, paiseToRupees } from "@/lib/utils/money";
import { deleteQuoteAction, selectQuoteAction } from "../actions";
import { AddQuoteForm } from "./AddQuoteForm";
import { EditEngagementForm } from "./EditEngagementForm";
import { RecordPaymentForm } from "./RecordPaymentForm";
import { RemoveVendorButton } from "./RemoveVendorButton";
import { VoidPaymentButton } from "./VoidPaymentButton";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  quoted: "bg-amber-50 text-amber-700",
  confirmed: "bg-green-50 text-green-700",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-50 text-red-700",
  received: "bg-slate-100 text-slate-600",
  selected: "bg-green-50 text-green-700",
  rejected: "bg-red-50 text-red-700",
};

const MODE_LABELS: Record<string, string> = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  upi: "UPI",
  cheque: "Cheque",
  card: "Card",
  other: "Other",
};

function toDateInput(date: Date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export default async function VendorDetailPage({
  params,
}: {
  params: Promise<{ eventId: string; eventVendorId: string }>;
}) {
  const { eventId, eventVendorId } = await params;
  const userId = await requireUserId();
  const event = await getEventDetail(userId, eventId);
  const row = await getEventVendor(userId, eventId, eventVendorId);

  const today = toDateInput(new Date());
  const functions = event.functions.map((fn) => ({ id: fn.id, name: fn.name }));
  const progress =
    row.agreedAmount > 0
      ? Math.min(100, Math.round((row.paid / row.agreedAmount) * 100))
      : 0;
  const suggestedAmount =
    row.due > 0 ? String(paiseToRupees(row.due)) : "";

  return (
    <div className="space-y-6">
      <Link
        href={`/events/${eventId}/vendors`}
        className="text-sm text-slate-500 underline"
      >
        ← All vendors
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {row.vendor.name}
          </h1>
          <p className="mt-1 text-sm capitalize text-slate-500">
            {row.vendor.category}
            {row.role ? ` · ${row.role}` : ""}
            {row.function ? ` · ${row.function.name}` : ""}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {[row.vendor.contactName, row.vendor.mobile, row.vendor.gstin]
              .filter(Boolean)
              .join(" · ") || "No contact details recorded"}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${
            STATUS_STYLES[row.status] ?? "bg-slate-100 text-slate-600"
          }`}
        >
          {row.status}
        </span>
      </div>

      <Card>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Agreed</div>
            <div className="text-xl font-semibold text-slate-900">
              {formatPaise(row.agreedAmount)}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Paid</div>
            <div className="text-xl font-semibold text-green-700">
              {formatPaise(row.paid)}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Due</div>
            <div
              className={`text-xl font-semibold ${
                row.due > 0 ? "text-amber-700" : "text-green-700"
              }`}
            >
              {row.due > 0 ? formatPaise(row.due) : formatPaise(0)}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Split</div>
            <div className="text-sm text-slate-700">
              {formatPaise(row.cashPaid)} cash
              <br />
              {formatPaise(row.bankPaid)} bank
            </div>
          </div>
        </div>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-green-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="mt-1 text-xs text-slate-400">{progress}% of the agreed amount paid</p>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Quotations</h3>
          <span className="text-xs text-slate-400">
            {row.quotes.length} recorded
          </span>
        </div>

        {row.quotes.length === 0 ? (
          <p className="text-sm text-slate-400">No quotations yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {row.quotes.map((quote) => (
              <li key={quote.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-slate-900">
                      {formatPaise(quote.amount)}
                    </span>
                    <span className="ml-2 text-slate-500">
                      {quote.quoteDate.toLocaleDateString()}
                      {quote.reference ? ` · ${quote.reference}` : ""}
                    </span>
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                        STATUS_STYLES[quote.status] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {quote.status}
                    </span>
                    {quote.documentUrl ? (
                      <a
                        href={quote.documentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-xs text-slate-500 underline"
                      >
                        View file
                      </a>
                    ) : null}
                    {quote.notes ? (
                      <div className="text-xs text-slate-400">{quote.notes}</div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-3">
                    {quote.status !== "selected" && (
                      <form action={selectQuoteAction}>
                        <input type="hidden" name="eventId" value={eventId} />
                        <input
                          type="hidden"
                          name="eventVendorId"
                          value={eventVendorId}
                        />
                        <input type="hidden" name="quoteId" value={quote.id} />
                        <button
                          type="submit"
                          className="text-xs font-medium text-slate-900 underline"
                        >
                          Select this quote
                        </button>
                      </form>
                    )}
                    {quote.status !== "selected" && (
                      <ConfirmActionButton
                        action={deleteQuoteAction}
                        fields={{ eventId, eventVendorId, quoteId: quote.id }}
                        label="Delete"
                        message="Delete this quotation?"
                      />
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-slate-500">
            Add a quotation
          </summary>
          <div className="mt-3 border-t border-slate-100 pt-3">
            <AddQuoteForm
              eventId={eventId}
              eventVendorId={eventVendorId}
              today={today}
            />
          </div>
        </details>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Payments</h3>
          <span className="text-xs text-slate-400">
            {row.payments.filter((p) => !p.voidedAt).length} recorded
          </span>
        </div>

        {row.payments.length === 0 ? (
          <p className="text-sm text-slate-400">No payments recorded yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {row.payments.map((payment) => (
              <li
                key={payment.id}
                className={`py-3 ${payment.voidedAt ? "opacity-60" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span
                      className={`font-medium ${
                        payment.voidedAt
                          ? "text-slate-400 line-through"
                          : "text-slate-900"
                      }`}
                    >
                      {formatPaise(payment.amount)}
                    </span>
                    <span className="ml-2 text-slate-500">
                      {payment.paidAt.toLocaleDateString()} ·{" "}
                      {MODE_LABELS[payment.mode] ?? payment.mode}
                    </span>
                    {payment.reference ? (
                      <span className="ml-2 text-xs text-slate-400">
                        {payment.reference}
                      </span>
                    ) : null}
                    {payment.accountLabel ? (
                      <span className="ml-2 text-xs text-slate-400">
                        {payment.accountLabel}
                      </span>
                    ) : null}
                    {payment.paidTo ? (
                      <div className="text-xs text-slate-400">
                        Paid to {payment.paidTo}
                      </div>
                    ) : null}
                    {payment.notes ? (
                      <div className="text-xs text-slate-400">{payment.notes}</div>
                    ) : null}
                    {payment.voidedAt ? (
                      <div className="text-xs text-red-500">
                        Voided{payment.voidedReason ? `: ${payment.voidedReason}` : ""}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-3">
                    {payment.receiptUrl ? (
                      <a
                        href={payment.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-slate-500 underline"
                      >
                        Receipt
                      </a>
                    ) : null}
                    {!payment.voidedAt && (
                      <VoidPaymentButton
                        eventId={eventId}
                        eventVendorId={eventVendorId}
                        paymentId={payment.id}
                      />
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-slate-500">
            Record a payment
          </summary>
          <div className="mt-3 border-t border-slate-100 pt-3">
            <RecordPaymentForm
              eventId={eventId}
              eventVendorId={eventVendorId}
              today={today}
              suggestedAmount={suggestedAmount}
            />
          </div>
        </details>
      </Card>

      <Card>
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-slate-900">
            Edit vendor engagement
          </summary>
          <div className="mt-3 border-t border-slate-100 pt-3">
            <EditEngagementForm
              eventId={eventId}
              eventVendorId={eventVendorId}
              functions={functions}
              initial={{
                role: row.role ?? "",
                functionId: row.functionId ?? "",
                status: row.status,
                notes: row.notes ?? "",
                agreedAmount:
                  row.agreedAmount > 0 ? String(paiseToRupees(row.agreedAmount)) : "",
              }}
            />
          </div>
        </details>
      </Card>

      <div>
        <RemoveVendorButton
          eventId={eventId}
          eventVendorId={eventVendorId}
          vendorName={row.vendor.name}
        />
      </div>
    </div>
  );
}
