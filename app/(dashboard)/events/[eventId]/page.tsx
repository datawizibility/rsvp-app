import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { PageTour } from "@/components/tour/PageTour";
import { requireUserId } from "@/lib/session";
import { getEventDetail } from "@/lib/services/events";
import { getEventMetrics } from "@/lib/services/dashboard";
import { getEventVendorSummary } from "@/lib/services/vendors";
import { formatPaise } from "@/lib/utils/money";
import { setEventStatusAction } from "./actions";

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "published", "completed", "archived"];

const EVENT_TOUR_STEPS = [
  {
    target: null,
    title: "Your event workspace",
    body: "Everything for this event lives here — guests, functions, invitation, RSVPs and the shared gallery. Here's the map.",
  },
  {
    target: "module-cards",
    title: "Six modules, one page",
    body: "Guests (CSV import + WhatsApp sender), Functions, RSVP questions, the Invitation editor, the moderated Guest gallery, and Vendors & payments for quotations and cash/bank spend.",
  },
  {
    target: "rsvp-overview",
    title: "Live RSVP analytics",
    body: "Invited → opened → responded → confirmed, with VIP tracking — refreshed the moment a guest acts.",
  },
  {
    target: "attendance",
    title: "Event-wise attendance",
    body: "Exactly what your caterer and venue team need: who is attending which function, with headcounts.",
  },
  {
    target: null,
    title: "Ready to run your event 🎊",
    body: "Guests RSVP from their personal links; you can record RSVPs for anyone who confirms over a call. The Tour button replays this anytime.",
  },
];

export default async function EventOverviewPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const userId = await requireUserId();
  const event = await getEventDetail(userId, eventId);
  const metrics = await getEventMetrics(userId, eventId);
  const vendorSummary = await getEventVendorSummary(userId, eventId);

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="text-sm text-slate-500 underline">
        ← All events
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{event.name}</h1>
          <p className="mt-1 text-sm text-slate-500 capitalize">
            {event.type} · {event.startDate.toLocaleDateString()}
            {event.city ? ` · ${event.city}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/events/${eventId}/settings`}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Event settings
          </Link>
          <form action={setEventStatusAction} className="flex items-center gap-2">
            <input type="hidden" name="eventId" value={eventId} />
            <select
              name="status"
              defaultValue={event.status}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status[0].toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
            <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
              Update status
            </button>
          </form>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-tour="module-cards">
        <Link href={`/events/${eventId}/guests`}>
          <Card className="h-full transition hover:border-slate-400">
            <h3 className="font-semibold text-slate-900">Guests</h3>
            <p className="mt-1 text-sm text-slate-500">
              Add, import and manage your guest list.
            </p>
          </Card>
        </Link>
        <Link href={`/events/${eventId}/functions`}>
          <Card className="h-full transition hover:border-slate-400">
            <h3 className="font-semibold text-slate-900">Functions</h3>
            <p className="mt-1 text-sm text-slate-500">
              {event.functions.length} function
              {event.functions.length === 1 ? "" : "s"} scheduled.
            </p>
          </Card>
        </Link>
        <Link href={`/events/${eventId}/questions`}>
          <Card className="h-full transition hover:border-slate-400">
            <h3 className="font-semibold text-slate-900">RSVP questions</h3>
            <p className="mt-1 text-sm text-slate-500">
              {event.questions.length} custom question
              {event.questions.length === 1 ? "" : "s"}.
            </p>
          </Card>
        </Link>
        <Link href={`/events/${eventId}/invitation`}>
          <Card className="h-full transition hover:border-slate-400">
            <h3 className="font-semibold text-slate-900">Invitation</h3>
            <p className="mt-1 text-sm text-slate-500">
              {event.invitation?.published ? "Published" : "Not published yet"}.
            </p>
          </Card>
        </Link>
        <Link href={`/events/${eventId}/gallery`}>
          <Card className="h-full transition hover:border-slate-400">
            <h3 className="font-semibold text-slate-900">Guest gallery</h3>
            <p className="mt-1 text-sm text-slate-500">
              {event.galleryItems.length === 0
                ? "No guest photos yet."
                : `${event.galleryItems.filter((i) => !i.approved).length} awaiting approval.`}
            </p>
          </Card>
        </Link>
        <Link href={`/events/${eventId}/vendors`}>
          <Card className="h-full transition hover:border-slate-400">
            <h3 className="font-semibold text-slate-900">Vendors &amp; payments</h3>
            <p className="mt-1 text-sm text-slate-500">
              {vendorSummary.vendorCount === 0
                ? "Track quotations and cash/bank payments."
                : `${vendorSummary.vendorCount} vendor${
                    vendorSummary.vendorCount === 1 ? "" : "s"
                  } · ${formatPaise(vendorSummary.due)} due`}
            </p>
          </Card>
        </Link>
      </div>

      <div data-tour="rsvp-overview">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">RSVP overview</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricCard label="Invited" value={metrics.invited} />
          <MetricCard label="Opened" value={metrics.opened} tone="indigo" />
          <MetricCard label="Responded" value={metrics.responded} />
          <MetricCard label="Pending" value={metrics.pending} tone="amber" />
          <MetricCard
            label="Confirmed"
            value={metrics.confirmed}
            sub={`${metrics.confirmedPeople.toLocaleString()} people`}
            tone="green"
          />
          <MetricCard
            label="Maybe"
            value={metrics.maybe}
            sub={`${metrics.tentativePeople.toLocaleString()} people tentative`}
            tone="amber"
          />
          <MetricCard label="Declined" value={metrics.declined} tone="red" />
          <MetricCard
            label={`VIP confirmed (${metrics.vipConfirmed}/${metrics.vipTotal})`}
            value={metrics.vipConfirmed}
            tone="indigo"
          />
        </div>
      </div>

      {metrics.perFunctionByName.length > 0 && (
        <Card data-tour="attendance">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            Attendance by function
          </h3>
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 text-left font-medium">Function</th>
                <th className="py-2 text-right font-medium">Guests</th>
                <th className="py-2 text-right font-medium">People</th>
                <th className="py-2 text-right font-medium">Maybe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.perFunctionByName.map((fn) => (
                <tr key={fn.name}>
                  <td className="py-2 text-slate-700">{fn.name}</td>
                  <td className="py-2 text-right font-medium text-slate-900">
                    {fn.guests}
                  </td>
                  <td className="py-2 text-right font-medium text-slate-900">
                    {fn.people.toLocaleString()}
                  </td>
                  <td className="py-2 text-right text-slate-500">
                    {fn.tentativeGuests} / {fn.tentativePeople.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Schedule</h3>
        {event.functions.length === 0 ? (
          <p className="text-sm text-slate-400">
            No functions yet.{" "}
            <Link href={`/events/${eventId}/functions`} className="underline">
              Add one
            </Link>
            .
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {event.functions.map((fn) => (
              <li key={fn.id} className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-900">{fn.name}</span>
                <span className="text-slate-500">
                  {fn.date.toLocaleDateString()}
                  {fn.startTime ? ` · ${fn.startTime}` : ""}
                  {fn.venueName ? ` · ${fn.venueName}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <PageTour tourId={`event_${eventId}`} steps={EVENT_TOUR_STEPS} />
    </div>
  );
}
