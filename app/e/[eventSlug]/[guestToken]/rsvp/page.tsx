import Link from "next/link";
import { notFound } from "next/navigation";
import { getEventGuestByToken, visibleFunctions } from "@/lib/services/eventGuests";
import { isGuestInvitationLive } from "@/lib/services/eventVisibility";
import {
  normalizeAttendees,
  normalizeTravelLegs,
  type TravelLeg,
} from "@/lib/types/guestTravel";
import { RsvpForm } from "./RsvpForm";

export const dynamic = "force-dynamic";

export default async function RsvpPage({
  params,
}: {
  params: Promise<{ eventSlug: string; guestToken: string }>;
}) {
  const { eventSlug, guestToken } = await params;
  const guest = await getEventGuestByToken(eventSlug, guestToken);
  if (!guest) notFound();

  if (!isGuestInvitationLive(guest.event)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold text-slate-900">{guest.event.name}</h1>
        <p className="mt-2 text-sm text-slate-500">
          This invitation isn&apos;t live yet, so RSVPs are closed. Please check
          back soon.
        </p>
      </main>
    );
  }

  const functionIds =
    guest.rsvp?.attendance.filter((a) => a.attending).map((a) => a.eventFunctionId) ?? [];
  const answers: Record<string, string> = {};
  for (const answer of guest.rsvp?.answers ?? []) {
    answers[answer.questionId] = answer.answer;
  }

  const visibleFunctionIds = new Set(
    visibleFunctions({
      functionIds: guest.event.functions.map((fn) => fn.id),
      invitedFunctionIds: guest.functionInvites.map((i) => i.eventFunctionId),
    }),
  );
  const offeredFunctions = guest.event.functions.filter((fn) =>
    visibleFunctionIds.has(fn.id),
  );

  const storedAttendees = normalizeAttendees(guest.rsvp?.attendees);
  const attendees =
    storedAttendees.length > 0
      ? storedAttendees
      : [{ name: guest.contact.name, age: null }];

  const storedLegs = normalizeTravelLegs(guest.rsvp?.travelLegs);
  const travelLegs: TravelLeg[] =
    storedLegs.length > 0
      ? storedLegs
      : legacyTravelLegs(guest.rsvp);

  return (
    <main className="min-h-screen bg-[#fbf3e4] px-4 py-10">
      <div className="mx-auto max-w-md">
        <Link
          href={`/e/${eventSlug}/${guestToken}`}
          className="text-sm text-amber-800 underline"
        >
          ← Back to invitation
        </Link>
        <div className="mt-4 rounded-3xl border border-amber-200 bg-[#fffdf8] p-6 shadow-[0_20px_60px_-30px_rgba(74,29,31,0.45)]">
          <p className="text-center text-[11px] uppercase tracking-[0.3em] text-amber-700">
            {guest.event.name}
          </p>
          <div className="mt-5">
            <RsvpForm
              eventSlug={eventSlug}
              guestToken={guestToken}
              guestName={guest.contact.name}
              functions={offeredFunctions.map((fn) => ({ id: fn.id, name: fn.name }))}
              questions={guest.event.questions.map((q) => ({
                id: q.id,
                label: q.label,
                type: q.type,
                options: q.options,
              }))}
              initial={{
                status: guest.rsvp?.status ?? null,
                attendees,
                functionIds,
                dietaryPreference: guest.rsvp?.dietaryPreference ?? null,
                accommodationRequired: guest.rsvp?.accommodationRequired ?? null,
                travelRequired: guest.rsvp?.travelRequired ?? null,
                message: guest.rsvp?.message ?? null,
                answers,
                travelLegs,
              }}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

/**
 * Older RSVPs stored a single trip in flat columns. Fold it into one leg so the
 * wizard can show and edit it without a migration backfill.
 */
function legacyTravelLegs(
  rsvp:
    | {
        travelArrival: Date | null;
        travelDeparture: Date | null;
        travelFlightNumber: string | null;
        travelTravellers: number | null;
        travelPickup: boolean | null;
        travelDrop: boolean | null;
        travelNotes: string | null;
      }
    | null
    | undefined,
): TravelLeg[] {
  if (!rsvp) return [];
  const legs: TravelLeg[] = [];
  const pad = (n: number) => String(n).padStart(2, "0");
  const toLocal = (date: Date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
      date.getHours(),
    )}:${pad(date.getMinutes())}`;

  if (rsvp.travelArrival) {
    legs.push({
      direction: "arrival",
      city: "",
      airportCode: "",
      flightNumber: rsvp.travelFlightNumber ?? "",
      at: toLocal(rsvp.travelArrival),
      travellers: rsvp.travelTravellers ?? 1,
      pickup: rsvp.travelPickup ?? false,
      drop: false,
      ticketUrl: null,
      notes: rsvp.travelNotes ?? null,
    });
  }
  if (rsvp.travelDeparture) {
    legs.push({
      direction: "departure",
      city: "",
      airportCode: "",
      flightNumber: rsvp.travelFlightNumber ?? "",
      at: toLocal(rsvp.travelDeparture),
      travellers: rsvp.travelTravellers ?? 1,
      pickup: false,
      drop: rsvp.travelDrop ?? false,
      ticketUrl: null,
      notes: null,
    });
  }
  return legs;
}
