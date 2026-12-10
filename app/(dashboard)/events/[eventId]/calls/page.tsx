import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { requireUserId } from "@/lib/session";
import { getEventDetail } from "@/lib/services/events";
import { listEventGuests } from "@/lib/services/eventGuests";
import { getRequestOrigin } from "@/lib/utils/origin";
import { confirmByCallAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function CallsPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const userId = await requireUserId();
  const event = await getEventDetail(userId, eventId);
  const guests = await listEventGuests(userId, eventId);
  const origin = await getRequestOrigin();

  const pending = guests
    .filter((guest) => !guest.rsvp || guest.rsvp.status === "maybe")
    .sort((a, b) => {
      const aOpen = a.firstOpenedAt ? 1 : 0;
      const bOpen = b.firstOpenedAt ? 1 : 0;
      if (aOpen !== bOpen) return aOpen - bOpen;
      return a.contact.name.localeCompare(b.contact.name);
    });

  const notOpened = pending.filter((guest) => !guest.firstOpenedAt).length;
  const maybe = pending.filter((guest) => guest.rsvp?.status === "maybe").length;

  return (
    <div className="space-y-6">
      <Link href={`/events/${eventId}`} className="text-sm text-slate-500 underline">
        ← Back to event
      </Link>

      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Call list</h1>
        <p className="mt-1 text-sm text-slate-500">
          Guests who haven&apos;t confirmed yet. Most families confirm over a
          call — tap to dial, then mark them confirmed.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-100 px-4 py-3">
          <p className="text-lg font-semibold text-slate-900">{pending.length}</p>
          <p className="text-xs text-slate-500">pending guests</p>
        </div>
        <div className="rounded-xl bg-slate-100 px-4 py-3">
          <p className="text-lg font-semibold text-slate-900">{notOpened}</p>
          <p className="text-xs text-slate-500">haven&apos;t opened the invite</p>
        </div>
        <div className="rounded-xl bg-amber-50 px-4 py-3">
          <p className="text-lg font-semibold text-amber-800">{maybe}</p>
          <p className="text-xs text-amber-700">said maybe</p>
        </div>
      </div>

      {pending.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-500">
            Everyone has confirmed. Nothing left to chase.
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-slate-100">
            {pending.map((guest) => {
              const inviteUrl = `${origin}/e/${event.slug}/${guest.guestToken}`;
              const whatsappUrl = `https://wa.me/${guest.contact.mobileNormalized.replace(
                "+",
                "",
              )}?text=${encodeURIComponent(
                `Hi ${guest.contact.name}, we'd love to know if you can join us for ${event.name}. RSVP here: ${inviteUrl}`,
              )}`;
              return (
                <li key={guest.id} className="px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">
                        {guest.contact.name}{" "}
                        <span className="text-xs font-normal capitalize text-slate-500">
                          · {guest.rsvp?.status ?? "no response"}
                        </span>
                      </p>
                      <p className="text-sm text-slate-500">
                        {guest.contact.mobileNormalized}
                        {guest.group?.name ? ` · ${guest.group.name}` : ""}
                        {` · party of ${guest.partySize}`}
                        {guest.firstOpenedAt ? "" : " · invite not opened"}
                      </p>
                      {guest.rsvp?.plannerNote && (
                        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-800">
                          Private note: {guest.rsvp.plannerNote}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <a
                        href={`tel:${guest.contact.mobileNormalized}`}
                        className="rounded-full bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-700"
                      >
                        Call
                      </a>
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full bg-green-600 px-3 py-1.5 font-medium text-white hover:bg-green-500"
                      >
                        WhatsApp
                      </a>
                      <form action={confirmByCallAction}>
                        <input type="hidden" name="eventId" value={eventId} />
                        <input type="hidden" name="guestId" value={guest.id} />
                        <button
                          type="submit"
                          className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-800 hover:bg-emerald-100"
                        >
                          Confirmed by call
                        </button>
                      </form>
                      <Link
                        href={`/events/${eventId}/guests/${guest.id}`}
                        className="rounded-full border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
