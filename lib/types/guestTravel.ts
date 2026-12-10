/**
 * Guest-declared attendees and travel legs.
 *
 * These are stored as JSON on Rsvp (form data captured per family), while the
 * adult/child counts stay on the row so existing metrics and exports keep
 * working. Keep this module free of Prisma imports so both client and server
 * code can use it.
 */

export type RsvpAttendee = {
  name: string;
  age: number;
};

export type TravelDirection = "arrival" | "departure";

export type TravelLeg = {
  direction: TravelDirection;
  /** City the guest is arriving from / departing to. */
  city: string;
  /** IATA code, or a free-text code for "other" airports. */
  airportCode: string;
  flightNumber: string;
  /** Local datetime, ISO-ish ("2026-12-10T08:30") as captured by the form. */
  at: string;
  travellers: number;
  pickup: boolean;
  drop: boolean;
  ticketUrl?: string | null;
  notes?: string | null;
};

/** Children are below this age for room and ticket planning. */
export const CHILD_MAX_AGE = 12;

export function splitAttendees(attendees: RsvpAttendee[]) {
  let adults = 0;
  let children = 0;
  for (const attendee of attendees) {
    if (attendee.age <= CHILD_MAX_AGE) children += 1;
    else adults += 1;
  }
  return { adults, children };
}

function asString(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function asAge(value: unknown): number | null {
  const age = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(age) || age < 0 || age > 120) return null;
  return Math.round(age);
}

export function normalizeAttendees(value: unknown): RsvpAttendee[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const attendees: RsvpAttendee[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const record = raw as Record<string, unknown>;
    const name = asString(record.name, 120);
    const age = asAge(record.age);
    if (!name || age === null) continue;
    const key = `${name.toLowerCase()}|${age}`;
    if (seen.has(key)) continue;
    seen.add(key);
    attendees.push({ name, age });
  }
  return attendees.slice(0, 50);
}

export function normalizeTravelLegs(value: unknown): TravelLeg[] {
  if (!Array.isArray(value)) return [];
  const legs: TravelLeg[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const record = raw as Record<string, unknown>;
    const direction: TravelDirection =
      record.direction === "departure" ? "departure" : "arrival";
    const city = asString(record.city, 80);
    const airportCode = asString(record.airportCode, 16).toUpperCase();
    const flightNumber = asString(record.flightNumber, 40);
    const at = asString(record.at, 40);
    const travellersRaw = Number(record.travellers);
    const travellers =
      Number.isFinite(travellersRaw) && travellersRaw > 0
        ? Math.min(50, Math.round(travellersRaw))
        : 1;
    const pickup = record.pickup === true;
    const drop = record.drop === true;
    const ticketUrl = asString(record.ticketUrl, 500) || null;
    const notes = asString(record.notes, 300) || null;

    // A leg without a place or a time is noise, not data.
    if (!city || !at) continue;
    legs.push({
      direction,
      city,
      airportCode,
      flightNumber,
      at,
      travellers,
      pickup,
      drop,
      ticketUrl,
      notes,
    });
  }
  return legs.slice(0, 20);
}

/** True when the album should be visible to guests: on/after the event start,
 * unless the organiser has switched the section off. */
export function isAlbumOpen(
  event: { startDate: Date | string },
  sections: { guestAlbum?: boolean },
  now: Date = new Date(),
): boolean {
  if (sections.guestAlbum === false) return false;
  const start = new Date(event.startDate);
  if (Number.isNaN(start.getTime())) return false;
  // Compare calendar days in the event's local sense: the album opens at
  // 00:00 on the first event day.
  return now.getTime() >= start.getTime();
}
