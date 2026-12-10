import { describe, expect, it } from "vitest";
import {
  CHILD_MAX_AGE,
  isAlbumOpen,
  normalizeAttendees,
  normalizeTravelLegs,
  splitAttendees,
} from "@/lib/types/guestTravel";

describe("guest attendees", () => {
  it("splits children at the age boundary", () => {
    expect(
      splitAttendees([
        { name: "Adult", age: CHILD_MAX_AGE + 1 },
        { name: "Child", age: CHILD_MAX_AGE },
      ]),
    ).toEqual({ adults: 1, children: 1 });
  });

  it("drops nameless or ageless rows and de-duplicates", () => {
    expect(
      normalizeAttendees([
        { name: " Asha ", age: "34" },
        { name: "Asha", age: 34 },
        { name: "", age: 10 },
        { name: "No age" },
        { name: "Too old", age: 140 },
      ]),
    ).toEqual([{ name: "Asha", age: 34 }]);
  });

  it("caps the list at 50 people", () => {
    const rows = Array.from({ length: 60 }, (_, index) => ({
      name: `Guest ${index}`,
      age: 30,
    }));
    expect(normalizeAttendees(rows)).toHaveLength(50);
  });
});

describe("travel legs", () => {
  it("normalises codes and defaults a missing traveller count to one", () => {
    const legs = normalizeTravelLegs([
      {
        direction: "arrival",
        city: "Kolkata",
        airportCode: "ccu",
        flightNumber: " 6E 234 ",
        at: "2026-12-10T08:30",
        pickup: true,
      },
    ]);
    expect(legs).toHaveLength(1);
    expect(legs[0]).toMatchObject({
      direction: "arrival",
      city: "Kolkata",
      airportCode: "CCU",
      flightNumber: "6E 234",
      travellers: 1,
      pickup: true,
      drop: false,
    });
  });

  it("drops legs without a place or a time", () => {
    expect(
      normalizeTravelLegs([
        { direction: "arrival", city: "", at: "2026-12-10T08:30" },
        { direction: "arrival", city: "Delhi", at: "" },
      ]),
    ).toEqual([]);
  });

  it("caps travellers at 50 and keeps each ticket", () => {
    const legs = normalizeTravelLegs([
      {
        direction: "departure",
        city: "Delhi",
        at: "2026-12-12T20:00",
        travellers: 99,
        ticketUrl: "https://files.example/t.pdf",
      },
    ]);
    expect(legs[0].travellers).toBe(50);
    expect(legs[0].ticketUrl).toBe("https://files.example/t.pdf");
  });
});

describe("album gating", () => {
  const event = { startDate: new Date("2026-12-10T00:00:00") };

  it("stays closed before the event starts", () => {
    expect(isAlbumOpen(event, {}, new Date("2026-12-09T23:59:00"))).toBe(false);
  });

  it("opens on the first event day", () => {
    expect(isAlbumOpen(event, {}, new Date("2026-12-10T00:00:00"))).toBe(true);
  });

  it("respects the organiser switching the album off", () => {
    expect(
      isAlbumOpen(event, { guestAlbum: false }, new Date("2026-12-11T00:00:00")),
    ).toBe(false);
  });
});
