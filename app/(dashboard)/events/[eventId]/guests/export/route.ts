import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getEventDetail } from "@/lib/services/events";
import { listEventGuests } from "@/lib/services/eventGuests";
import { buildGuestCsv, type GuestExportRow } from "@/lib/services/export/guestCsv";
import { normalizeAttendees, normalizeTravelLegs } from "@/lib/types/guestTravel";
import { getRequestOrigin } from "@/lib/utils/origin";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { eventId } = await params;

  let event;
  try {
    event = await getEventDetail(userId, eventId);
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }

  const guests = await listEventGuests(userId, eventId);
  const functionNames = event.functions.map((fn) => fn.name);
  const questions = event.questions.map((q) => ({ id: q.id, label: q.label }));
  const base = await getRequestOrigin();

  const rows: GuestExportRow[] = guests.map((guest) => ({
    name: guest.contact.name,
    mobile: guest.contact.mobileNormalized,
    email: guest.contact.email,
    organisation: guest.contact.organisation,
    designation: guest.contact.designation,
    city: guest.contact.city,
    group: guest.group?.name ?? null,
    isVip: guest.isVip,
    partySize: guest.partySize,
    rsvpStatus: guest.rsvp?.status ?? "",
    adults: guest.rsvp?.adultCount ?? 0,
    children: guest.rsvp?.childCount ?? 0,
    attendees: normalizeAttendees(guest.rsvp?.attendees),
    dietaryPreference: guest.rsvp?.dietaryPreference ?? null,
    accommodation: guest.rsvp?.accommodationRequired ?? null,
    travel: guest.rsvp?.travelRequired ?? null,
    travelLegs: normalizeTravelLegs(guest.rsvp?.travelLegs),
    travelArrival: guest.rsvp?.travelArrival ?? null,
    travelDeparture: guest.rsvp?.travelDeparture ?? null,
    travelFlightNumber: guest.rsvp?.travelFlightNumber ?? null,
    travelTravellers: guest.rsvp?.travelTravellers ?? null,
    travelPickup: guest.rsvp?.travelPickup ?? null,
    travelDrop: guest.rsvp?.travelDrop ?? null,
    travelTicketUrl: guest.rsvp?.travelTicketUrl ?? null,
    travelNotes: guest.rsvp?.travelNotes ?? null,
    functionsAttended: (guest.rsvp?.attendance ?? [])
      .filter((a) => a.attending)
      .map((a) => a.eventFunction.name),
    answers: guest.rsvp?.answers ?? [],
    opened: guest.firstOpenedAt !== null,
    openCount: guest.openCount,
    inviteLink: `${base}/e/${event.slug}/${guest.guestToken}`,
  }));

  const csv = buildGuestCsv(rows, functionNames, questions);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug}-guests.csv"`,
    },
  });
}
