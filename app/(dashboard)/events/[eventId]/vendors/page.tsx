import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { requireUserId } from "@/lib/session";
import { getEventDetail } from "@/lib/services/events";
import {
  listEventVendors,
  listVendors,
  summariseEngagements,
} from "@/lib/services/vendors";
import { formatPaise } from "@/lib/utils/money";
import { AddVendorForm } from "./AddVendorForm";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  quoted: "bg-amber-50 text-amber-700",
  confirmed: "bg-green-50 text-green-700",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-50 text-red-700",
};

export default async function VendorsPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const userId = await requireUserId();
  const event = await getEventDetail(userId, eventId);

  const [engagements, directory] = await Promise.all([
    listEventVendors(userId, eventId),
    listVendors(userId),
  ]);
  const summary = summariseEngagements(engagements);

  const availableVendors = directory.map((vendor) => ({
    id: vendor.id,
    name: vendor.name,
    category: vendor.category,
  }));

  return (
    <div className="space-y-6">
      <Link href={`/events/${eventId}`} className="text-sm text-slate-500 underline">
        ← Back to event
      </Link>

      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Vendors &amp; payments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Quotations, commitments and money paid for {event.name}.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard label="Committed" value={formatPaise(summary.committed)} />
        <MetricCard label="Paid" value={formatPaise(summary.paid)} tone="green" />
        <MetricCard
          label="Outstanding"
          value={formatPaise(summary.due)}
          tone={summary.due > 0 ? "amber" : "green"}
          sub={
            summary.unpaidCount > 0
              ? `${summary.unpaidCount} vendor${summary.unpaidCount === 1 ? "" : "s"} with balance`
              : "All settled"
          }
        />
        <MetricCard label="Cash paid" value={formatPaise(summary.cashPaid)} tone="indigo" />
        <MetricCard label="Bank paid" value={formatPaise(summary.bankPaid)} tone="indigo" />
      </div>

      <Card>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Add a vendor</h3>
        <AddVendorForm
          eventId={eventId}
          vendors={availableVendors}
          functions={event.functions.map((fn) => ({ id: fn.id, name: fn.name }))}
        />
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Vendor</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3 text-right">Agreed</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-right">Due</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {engagements.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No vendors yet. Add one above to start tracking quotations and payments.
                </td>
              </tr>
            )}
            {engagements.map((row) => (
              <tr key={row.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link
                    href={`/events/${eventId}/vendors/${row.id}`}
                    className="font-medium text-slate-900 underline"
                  >
                    {row.vendor.name}
                  </Link>
                  <div className="text-xs capitalize text-slate-400">
                    {row.vendor.category}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {row.role ?? "—"}
                  {row.function ? (
                    <div className="text-xs text-slate-400">{row.function.name}</div>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-right font-medium text-slate-900">
                  {formatPaise(row.agreedAmount)}
                </td>
                <td className="px-4 py-3 text-right text-slate-700">
                  {formatPaise(row.paid)}
                  <div className="text-xs text-slate-400">
                    {formatPaise(row.cashPaid)} cash · {formatPaise(row.bankPaid)} bank
                  </div>
                </td>
                <td
                  className={`px-4 py-3 text-right font-medium ${
                    row.due > 0 ? "text-amber-700" : "text-green-700"
                  }`}
                >
                  {row.due > 0 ? formatPaise(row.due) : formatPaise(0)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                      STATUS_STYLES[row.status] ?? "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
