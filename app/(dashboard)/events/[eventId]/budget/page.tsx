import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { requireUserId } from "@/lib/session";
import { getEventDetail } from "@/lib/services/events";
import { getBudgetOverview } from "@/lib/services/budget";
import { formatPaise, paiseToRupees } from "@/lib/utils/money";
import { vendorCategoryLabel } from "@/lib/utils/vendorCategories";
import { deleteCustomLineAction } from "./actions";
import { AllocationForm } from "./AllocationForm";
import { AddCustomLineForm } from "./AddCustomLineForm";
import { BudgetTotalForm } from "./BudgetTotalForm";
import {
  deleteDueAction,
  setDueStatusAction,
} from "../vendors/actions";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700",
  settled: "bg-green-50 text-green-700",
  waived: "bg-slate-100 text-slate-600",
};

function rupees(paise: number) {
  return paise > 0 ? String(paiseToRupees(paise)) : "";
}

export default async function BudgetPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const userId = await requireUserId();
  const event = await getEventDetail(userId, eventId);
  const budget = await getBudgetOverview(userId, eventId);

  const { totals, dueSummary } = budget;
  const allLines = [...budget.rows, ...budget.customLines];
  const initialAllocations = Object.fromEntries(
    budget.rows.map((row) => [row.category, rupees(row.allocated)]),
  );

  return (
    <div className="space-y-6">
      <Link href={`/events/${eventId}`} className="text-sm text-slate-500 underline">
        ← Back to event
      </Link>

      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Budget &amp; payments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Plan the envelope, watch commitments land in each category, and keep an
          eye on what is due for {event.name}.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard label="Total budget" value={formatPaise(budget.totalAmount)} />
        <MetricCard
          label="Allocated"
          value={formatPaise(totals.allocated)}
          sub={
            budget.totalAmount === 0
              ? "Set a budget first"
              : totals.unallocated === 0
                ? "Fully allocated"
                : `${formatPaise(Math.abs(totals.unallocated))} ${
                    totals.unallocated > 0 ? "unallocated" : "over-allocated"
                  }`
          }
          tone={totals.unallocated < 0 ? "amber" : "slate"}
        />
        <MetricCard
          label="Committed"
          value={formatPaise(totals.committed)}
          sub={totals.overBudget ? "Over budget" : `${formatPaise(totals.paid)} paid`}
          tone={totals.overBudget ? "red" : "slate"}
        />
        <MetricCard
          label="Paid"
          value={formatPaise(totals.paid)}
          sub={`${formatPaise(totals.cashPaid)} cash · ${formatPaise(totals.bankPaid)} bank`}
          tone="green"
        />
        <MetricCard
          label="Left in budget"
          value={formatPaise(totals.budgetRemaining)}
          sub={
            budget.totalAmount === 0
              ? "Set a budget to compare"
              : totals.budgetRemaining >= 0
                ? "Still uncommitted"
                : "Committed beyond budget"
          }
          tone={totals.budgetRemaining < 0 ? "red" : "indigo"}
        />
      </div>

      <Card>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">
          Set the total budget
        </h3>
        <BudgetTotalForm
          eventId={eventId}
          initialAmount={rupees(budget.totalAmount)}
          initialNotes={budget.notes ?? ""}
        />
      </Card>

      <Card className="overflow-x-auto p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">Where the money goes</h3>
          <span className="text-xs text-slate-400">
            Allocated vs committed, by vendor category
          </span>
        </div>
        <table className="mt-3 w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Allocated</th>
              <th className="px-4 py-3 text-right">Committed</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-right">Left</th>
              <th className="w-32 px-4 py-3">Used</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {allLines.map((row) => {
              const ratio =
                row.allocated > 0
                  ? Math.min(100, Math.round((row.committed / row.allocated) * 100))
                  : 0;
              const unbudgeted = row.allocated === 0 && row.committed > 0;
              return (
                <tr key={row.key} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-900">
                      {row.category ? vendorCategoryLabel(row.category) : row.label}
                    </span>
                    {!row.category && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                        Custom
                      </span>
                    )}
                    {unbudgeted && (
                      <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                        Unbudgeted
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {row.allocated > 0 ? formatPaise(row.allocated) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900">
                    {row.committed > 0 ? formatPaise(row.committed) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {row.paid > 0 ? formatPaise(row.paid) : "—"}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-medium ${
                      row.remaining < 0
                        ? "text-red-600"
                        : row.remaining === 0 && row.allocated > 0
                          ? "text-amber-700"
                          : "text-green-700"
                    }`}
                  >
                    {row.allocated > 0 ? formatPaise(row.remaining) : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          ratio >= 100 ? "bg-red-500" : "bg-slate-900"
                        }`}
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {row.allocated > 0 ? `${ratio}%` : "No allocation"}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-slate-50 text-sm">
            <tr>
              <td className="px-4 py-3 font-semibold text-slate-900">Total</td>
              <td className="px-4 py-3 text-right font-semibold text-slate-900">
                {formatPaise(totals.allocated)}
              </td>
              <td className="px-4 py-3 text-right font-semibold text-slate-900">
                {formatPaise(totals.committed)}
              </td>
              <td className="px-4 py-3 text-right font-semibold text-slate-900">
                {formatPaise(totals.paid)}
              </td>
              <td
                className={`px-4 py-3 text-right font-semibold ${
                  totals.allocated - totals.committed < 0
                    ? "text-red-600"
                    : "text-green-700"
                }`}
              >
                {formatPaise(totals.allocated - totals.committed)}
              </td>
              <td className="px-4 py-3" />
            </tr>
          </tfoot>
        </table>
      </Card>

      <Card>
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-slate-900">
            Set category allocations
          </summary>
          <div className="mt-3 border-t border-slate-100 pt-3">
            <AllocationForm eventId={eventId} initial={initialAllocations} />
          </div>
        </details>
      </Card>

      <Card>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">
          Custom budget lines
        </h3>
        {budget.customLines.length > 0 && (
          <ul className="mb-4 divide-y divide-slate-100 text-sm">
            {budget.customLines.map((line) => (
              <li key={line.key} className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-900">{line.label}</span>
                <div className="flex items-center gap-4">
                  <span className="text-slate-700">{formatPaise(line.allocated)}</span>
                  <ConfirmActionButton
                    action={deleteCustomLineAction}
                    fields={{ eventId, lineId: line.lineId ?? "" }}
                    label="Delete"
                    message={`Delete the "${line.label}" budget line?`}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mb-3 text-xs text-slate-400">
          Use these for costs with no vendor record — gifts, priest, contingency.
        </p>
        <AddCustomLineForm eventId={eventId} />
      </Card>

      <Card className="overflow-x-auto p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">Scheduled payments</h3>
          <span
            className={`text-xs ${
              dueSummary.overdue > 0 ? "font-medium text-red-600" : "text-slate-400"
            }`}
          >
            {dueSummary.overdue > 0
              ? `${dueSummary.overdue} overdue · ${formatPaise(dueSummary.overdueAmount)}`
              : dueSummary.pending > 0
                ? `${formatPaise(dueSummary.pendingAmount)} across ${dueSummary.pending} scheduled`
                : "Nothing scheduled"}
          </span>
        </div>

        {budget.dues.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-400">
            No payment schedule yet. Add advances and balances from a{" "}
            <Link href={`/events/${eventId}/vendors`} className="underline">
              vendor page
            </Link>
            .
          </p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">What</th>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {budget.dues.map((due) => (
                <tr key={due.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/events/${eventId}/vendors/${due.eventVendorId}`}
                      className="font-medium text-slate-900 underline"
                    >
                      {due.vendorName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{due.label ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className={due.overdue ? "font-medium text-red-600" : "text-slate-600"}>
                      {due.dueDate.toLocaleDateString()}
                    </span>
                    {due.overdue && (
                      <div className="text-xs text-red-500">Overdue</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900">
                    {formatPaise(due.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                        STATUS_STYLES[due.status] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {due.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3 text-xs">
                      {due.status === "pending" ? (
                        <>
                          <form action={setDueStatusAction}>
                            <input type="hidden" name="eventId" value={eventId} />
                            <input
                              type="hidden"
                              name="eventVendorId"
                              value={due.eventVendorId}
                            />
                            <input type="hidden" name="dueId" value={due.id} />
                            <input type="hidden" name="status" value="settled" />
                            <button type="submit" className="text-slate-900 underline">
                              Mark settled
                            </button>
                          </form>
                          <form action={setDueStatusAction}>
                            <input type="hidden" name="eventId" value={eventId} />
                            <input
                              type="hidden"
                              name="eventVendorId"
                              value={due.eventVendorId}
                            />
                            <input type="hidden" name="dueId" value={due.id} />
                            <input type="hidden" name="status" value="waived" />
                            <button type="submit" className="text-slate-500 underline">
                              Waive
                            </button>
                          </form>
                        </>
                      ) : (
                        <form action={setDueStatusAction}>
                          <input type="hidden" name="eventId" value={eventId} />
                          <input
                            type="hidden"
                            name="eventVendorId"
                            value={due.eventVendorId}
                          />
                          <input type="hidden" name="dueId" value={due.id} />
                          <input type="hidden" name="status" value="pending" />
                          <button type="submit" className="text-slate-500 underline">
                            Reopen
                          </button>
                        </form>
                      )}
                      <ConfirmActionButton
                        action={deleteDueAction}
                        fields={{
                          eventId,
                          eventVendorId: due.eventVendorId,
                          dueId: due.id,
                        }}
                        label="Delete"
                        message="Delete this scheduled payment?"
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
