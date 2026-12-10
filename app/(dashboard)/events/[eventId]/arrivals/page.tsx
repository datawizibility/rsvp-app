import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { requireUserId } from "@/lib/session";
import { getEventDetail } from "@/lib/services/events";
import { listEventGuests } from "@/lib/services/eventGuests";
import { normalizeTravelLegs, type TravelLeg } from "@/lib/types/guestTravel";

export const dynamic = "force-dynamic";

type ArrivalRow = {
  guestName: string;
  mobile: string;
  contactCity: string | null;
  leg: TravelLeg;
  ticketUrl: string | null;
};

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDateKey(key: string) {
  const date = new Date(`${key}T00:00:00`);
  if (Number.isNaN(date.getTime())) return key;
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export default async function ArrivalsPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const userId = await requireUserId();
  const event = await getEventDetail(userId, eventId);
  const guests = await listEventGuests(userId, eventId);

  const rows: ArrivalRow[] = [];
  for (const guest of guests) {
    if (guest.rsvp?.status !== "yes") continue;
    for (const leg of normalizeTravelLegs(guest.rsvp.travelLegs)) {
      if (leg.direction !== "arrival") continue;
      rows.push({
        guestName: guest.contact.name,
        mobile: guest.contact.mobileNormalized,
        contactCity: guest.contact.city,
        leg,
        ticketUrl: leg.ticketUrl ?? null,
      });
    }
  }
  rows.sort((a, b) => a.leg.at.localeCompare(b.leg.at));

  // date -> airport -> arrivals
  const grouped = new Map<string, Map<string, ArrivalRow[]>>();
  for (const row of rows) {
    const dateKey = row.leg.at.slice(0, 10) || "unscheduled";
    const airportKey = row.leg.airportCode || row.leg.city || "Not specified";
    const byAirport =
      grouped.get(dateKey) ?? new Map<string, ArrivalRow[]>();
    const list = byAirport.get(airportKey) ?? [];
    list.push(row);
    byAirport.set(airportKey, list);
    grouped.set(dateKey, byAirport);
  }
  const dateKeys = [...grouped.keys()].sort();
  const totalTravellers = rows.reduce((sum, row) => sum + row.leg.travellers, 0);
  const pickupCount = rows.filter((row) => row.leg.pickup).length;

  return (
    <div className="space-y-6">
      <Link href={`/events/${eventId}`} className="text-sm text-slate-500 underline">
        ← Back to event
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Arrivals board</h1>
          <p className="mt-1 text-sm text-slate-500">
            {event.name} · every confirmed arrival flight, grouped by date and
            airport.
          </p>
        </div>
        <div className="flex gap-2 text-center">
          <div className="rounded-xl bg-slate-100 px-4 py-2">
            <p className="text-lg font-semibold text-slate-900">{rows.length}</p>
            <p className="text-xs text-slate-500">flights</p>
          </div>
          <div className="rounded-xl bg-slate-100 px-4 py-2">
            <p className="text-lg font-semibold text-slate-900">{totalTravellers}</p>
            <p className="text-xs text-slate-500">travellers</p>
          </div>
          <div className="rounded-xl bg-amber-50 px-4 py-2">
            <p className="text-lg font-semibold text-amber-800">{pickupCount}</p>
            <p className="text-xs text-amber-700">pickups</p>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-500">
            No arrival flights recorded yet. Guests add them in the travel step
            of their RSVP.
          </p>
          <Link
            href={`/events/${eventId}/guests`}
            className="mt-3 inline-block text-sm text-slate-700 underline"
          >
            Open guest list →
          </Link>
        </Card>
      ) : (
        <div className="space-y-6">
          {dateKeys.map((dateKey) => {
            const byAirport = grouped.get(dateKey);
            if (!byAirport) return null;
            const dayRows = [...byAirport.values()].flat();
            return (
              <section key={dateKey} className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-lg font-semibold text-slate-900">
                    {dateKey === "unscheduled" ? "Date not given" : formatDateKey(dateKey)}
                  </h2>
                  <span className="text-xs text-slate-500">
                    {dayRows.length} flight{dayRows.length === 1 ? "" : "s"} ·{" "}
                    {dayRows.reduce((sum, row) => sum + row.leg.travellers, 0)}{" "}
                    travellers
                  </span>
                </div>

                {[...byAirport.entries()].map(([airport, list]) => (
                  <Card key={`${dateKey}-${airport}`} className="overflow-hidden p-0">
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2">
                      <p className="text-sm font-semibold text-slate-800">
                        {airport}
                        {list[0]?.leg.city ? ` · ${list[0].leg.city}` : ""}
                      </p>
                      <p className="text-xs text-slate-500">
                        {list.reduce((sum, row) => sum + row.leg.travellers, 0)}{" "}
                        travellers
                      </p>
                    </div>
                    <ul className="divide-y divide-slate-100">
                      {list.map((row, index) => (
                        <li
                          key={`${row.guestName}-${row.leg.flightNumber}-${index}`}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900">
                              {row.leg.flightNumber || "Flight not given"}{" "}
                              <span className="font-normal text-slate-500">
                                · {formatWhen(row.leg.at)}
                              </span>
                            </p>
                            <p className="truncate text-slate-600">
                              {row.guestName}
                              {row.contactCity ? ` · from ${row.contactCity}` : ""}
                              {row.leg.notes ? ` · ${row.leg.notes}` : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">
                              {row.leg.travellers} pax
                            </span>
                            {row.leg.pickup && (
                              <span className="rounded-full bg-amber-100 px-2 py-1 font-medium text-amber-800">
                                pickup
                              </span>
                            )}
                            <a
                              href={`tel:${row.mobile}`}
                              className="rounded-full border border-slate-200 px-2 py-1 text-slate-700 hover:bg-slate-50"
                            >
                              Call
                            </a>
                            {row.ticketUrl && (
                              <a
                                href={row.ticketUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-full border border-slate-200 px-2 py-1 text-slate-700 hover:bg-slate-50"
                              >
                                Ticket
                              </a>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </Card>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
