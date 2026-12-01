import { prisma } from "@/lib/db";
import { getEventForUser } from "@/lib/services/events";
import { generateGuestToken } from "@/lib/utils/token";
import { normalizeMobile } from "@/lib/utils/phone";
import type { ImportRow } from "./analyze";

export type CommitImportResult = { imported: number; skipped: number };

/**
 * Bulk-import analysed rows in a bounded number of queries.
 *
 * The previous implementation called `addEventGuest` per row, each of which
 * re-checked event ownership, upserted the contact, looked for an existing
 * guest and created it — roughly five round-trips per row. This version does
 * the same work in a handful of set-based statements, so a 2,000-row sheet
 * costs a handful of queries instead of ~10,000.
 */
export async function commitGuestImport(
  userId: string,
  eventId: string,
  rows: ImportRow[],
): Promise<CommitImportResult> {
  const event = await getEventForUser(userId, eventId);
  const { workspaceId } = event;

  // Validate + de-duplicate within the file (first occurrence wins).
  const seen = new Set<string>();
  const clean: { row: ImportRow; mobile: string; mobileNormalized: string }[] = [];
  for (const row of rows) {
    const mobile = (row.mobile || row.mobileNormalized || "").trim();
    const mobileNormalized = normalizeMobile(mobile);
    if (!row.name?.trim() || !mobileNormalized) continue;
    if (seen.has(mobileNormalized)) continue;
    seen.add(mobileNormalized);
    clean.push({ row, mobile, mobileNormalized });
  }

  if (clean.length === 0) return { imported: 0, skipped: rows.length };

  return prisma.$transaction(
    async (tx) => {
      const mobiles = clean.map((c) => c.mobileNormalized);

    // 1. Existing contacts for these numbers.
    const existingContacts = await tx.contact.findMany({
      where: { workspaceId, mobileNormalized: { in: mobiles } },
      select: { id: true, mobileNormalized: true },
    });
    const contactIdByMobile = new Map(
      existingContacts.map((c) => [c.mobileNormalized, c.id]),
    );

    // 2. Create the missing contacts in one statement.
    const missing = clean.filter((c) => !contactIdByMobile.has(c.mobileNormalized));
    if (missing.length > 0) {
      await tx.contact.createMany({
        data: missing.map(({ row, mobile, mobileNormalized }) => ({
          workspaceId,
          name: row.name.trim(),
          mobile,
          mobileNormalized,
          email: row.email,
          organisation: row.organisation,
          designation: row.designation,
          city: row.city,
        })),
        skipDuplicates: true,
      });
      const created = await tx.contact.findMany({
        where: {
          workspaceId,
          mobileNormalized: { in: missing.map((m) => m.mobileNormalized) },
        },
        select: { id: true, mobileNormalized: true },
      });
      for (const contact of created) {
        contactIdByMobile.set(contact.mobileNormalized, contact.id);
      }
    }

    // 3. Which of these contacts are already guests of this event?
    const alreadyGuests = await tx.eventGuest.findMany({
      where: {
        eventId,
        contactId: { in: [...contactIdByMobile.values()] },
      },
      select: { contactId: true },
    });
    const alreadyGuest = new Set(alreadyGuests.map((g) => g.contactId));

    // 4. Resolve each distinct group once.
    const groupIds = new Map<string, string>();
    for (const { row } of clean) {
      const name = row.group?.trim();
      if (!name || groupIds.has(name)) continue;
      const group = await tx.guestGroup.upsert({
        where: { eventId_name: { eventId, name } },
        update: {},
        create: { eventId, name },
        select: { id: true },
      });
      groupIds.set(name, group.id);
    }

    // 5. Insert all new guests in one statement.
    const toCreate = clean
      .map(({ row, mobileNormalized }) => {
        const contactId = contactIdByMobile.get(mobileNormalized);
        if (!contactId || alreadyGuest.has(contactId)) return null;
        const groupName = row.group?.trim();
        return {
          eventId,
          contactId,
          groupId: groupName ? (groupIds.get(groupName) ?? null) : null,
          isVip: row.isVip,
          partySize: row.partySize,
          guestToken: generateGuestToken(),
        };
      })
      .filter((guest): guest is NonNullable<typeof guest> => guest !== null);

    if (toCreate.length > 0) {
      await tx.eventGuest.createMany({ data: toCreate });
    }

    return {
      imported: toCreate.length,
      skipped: rows.length - toCreate.length,
    };
    },
    // A 2,000-row sheet is a handful of statements, but give it headroom.
    { maxWait: 10_000, timeout: 30_000 },
  );
}
