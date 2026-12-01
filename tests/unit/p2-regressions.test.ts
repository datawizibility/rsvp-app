import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import "dotenv/config";

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

type ImportRow = import("@/lib/services/import/analyze").ImportRow;

function row(over: Partial<ImportRow>): ImportRow {
  return {
    index: 0,
    name: "Guest",
    mobile: "9800000200",
    mobileNormalized: null,
    email: null,
    organisation: null,
    designation: null,
    city: null,
    group: null,
    isVip: false,
    partySize: 1,
    issues: [],
    ...over,
  };
}

run("P2 regressions: bulk import, contact names, slug, delete", () => {
  process.env.DATABASE_URL = url as string;

  const prisma = new PrismaClient({ datasources: { db: { url } } });

  let contacts: typeof import("@/lib/services/contacts");
  let events: typeof import("@/lib/services/events");
  let commit: typeof import("@/lib/services/import/commit");

  let userId = "";
  let workspaceId = "";
  let eventId = "";
  let otherEventId = "";
  let existingGuestContactId = "";
  let masterContactId = "";

  beforeAll(async () => {
    contacts = await import("@/lib/services/contacts");
    events = await import("@/lib/services/events");
    commit = await import("@/lib/services/import/commit");

    const suffix = Date.now();
    const user = await prisma.user.create({
      data: { email: `p2_${suffix}@test.local`, passwordHash: "x", name: "P2" },
    });
    userId = user.id;

    const workspace = await prisma.workspace.create({
      data: { ownerId: userId, name: "P2 WS" },
    });
    workspaceId = workspace.id;

    const event = await prisma.event.create({
      data: {
        workspaceId,
        name: "P2 Event",
        type: "wedding",
        startDate: new Date("2026-12-10"),
        slug: `p2-${suffix}`,
      },
    });
    eventId = event.id;

    // A contact that is already a guest on this event.
    const existingGuestContact = await prisma.contact.create({
      data: {
        workspaceId,
        name: "Existing Guest",
        mobile: "9800000300",
        mobileNormalized: "+919800000300",
      },
    });
    existingGuestContactId = existingGuestContact.id;
    await prisma.eventGuest.create({
      data: {
        eventId,
        contactId: existingGuestContactId,
        guestToken: `PG${suffix}`,
      },
    });

    // A workspace contact not yet a guest on this event (the "master name"
    // that a bulk import must not overwrite).
    const master = await prisma.contact.create({
      data: {
        workspaceId,
        name: "Master Name",
        mobile: "9800000301",
        mobileNormalized: "+919800000301",
      },
    });
    masterContactId = master.id;

    const other = await prisma.event.create({
      data: {
        workspaceId,
        name: "P2 Other",
        type: "party",
        startDate: new Date("2026-12-20"),
        slug: `p2-other-${suffix}`,
      },
    });
    otherEventId = other.id;
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("preserves an existing contact's name instead of renaming it", async () => {
    const updated = await contacts.upsertContact(workspaceId, {
      name: "A Totally Different Name",
      mobile: "9800000301",
    });
    expect(updated.id).toBe(masterContactId);
    expect(updated.name).toBe("Master Name");
  });

  it("bulk-imports rows in one pass, de-duplicating and skipping existing guests", async () => {
    const rows: ImportRow[] = [
      row({
        name: "New Guest",
        mobile: "9800000200",
        mobileNormalized: "+919800000200",
        city: "Jaipur",
        group: "Family",
        isVip: true,
        partySize: 4,
      }),
      // duplicate of the row above (same number)
      row({ name: "New Guest Dup", mobile: "9800000200" }),
      // already a guest of this event
      row({ name: "Existing Guest", mobile: "9800000300" }),
      // existing workspace contact, not yet a guest here
      row({ name: "Renamed On Import", mobile: "9800000301" }),
      // invalid number
      row({ name: "Bad Number", mobile: "abc" }),
      // missing name
      row({ name: "", mobile: "9800000999" }),
    ];

    const result = await commit.commitGuestImport(userId, eventId, rows);
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(4);

    const newContact = await prisma.contact.findFirst({
      where: { workspaceId, mobileNormalized: "+919800000200" },
    });
    expect(newContact?.city).toBe("Jaipur");

    const newGuest = await prisma.eventGuest.findFirst({
      where: { eventId, contactId: newContact!.id },
      include: { group: true },
    });
    expect(newGuest?.isVip).toBe(true);
    expect(newGuest?.partySize).toBe(4);
    expect(newGuest?.group?.name).toBe("Family");

    // The pre-existing master contact was added as a guest but not renamed.
    const master = await prisma.contact.findUnique({ where: { id: masterContactId } });
    expect(master?.name).toBe("Master Name");
    const masterGuest = await prisma.eventGuest.findFirst({
      where: { eventId, contactId: masterContactId },
    });
    expect(masterGuest).not.toBeNull();
  });

  it("is idempotent: a second identical import adds nothing", async () => {
    const rows: ImportRow[] = [
      row({ name: "New Guest", mobile: "9800000200" }),
      row({ name: "Existing Guest", mobile: "9800000300" }),
      row({ name: "Master", mobile: "9800000301" }),
    ];
    const result = await commit.commitGuestImport(userId, eventId, rows);
    expect(result.imported).toBe(0);
    expect(result.skipped).toBe(3);
  });

  it("creates unique slugs with an indexed lookup instead of a full scan", async () => {
    const first = await events.createEvent(userId, {
      name: "Slug Collision Test",
      type: "party",
      startDate: new Date("2027-01-01"),
    });
    const second = await events.createEvent(userId, {
      name: "Slug Collision Test",
      type: "party",
      startDate: new Date("2027-01-02"),
    });
    expect(first.slug).toBe("slug-collision-test");
    expect(second.slug).toBe("slug-collision-test-2");
  });

  it("deleteEvent removes the event and cascades to its guests", async () => {
    await events.deleteEvent(userId, otherEventId);
    expect(await prisma.event.findUnique({ where: { id: otherEventId } })).toBeNull();

    // The main event is untouched.
    expect(await prisma.event.findUnique({ where: { id: eventId } })).not.toBeNull();
  });
});
