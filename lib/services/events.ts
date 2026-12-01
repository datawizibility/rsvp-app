import type { EventStatus, EventType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { slugify } from "@/lib/utils/slug";
import { DEFAULT_CONTENT, DEFAULT_SECTIONS } from "./invitationDefaults";
import { requireWorkspace } from "./workspaces";

export type EventInput = {
  name: string;
  type: EventType;
  startDate: Date;
  endDate?: Date | null;
  locationName?: string | null;
  city?: string | null;
  coverImageUrl?: string | null;
  hostName?: string | null;
  contactNumber?: string | null;
};

export async function listEventsForUser(userId: string) {
  return prisma.event.findMany({
    where: { workspace: { ownerId: userId } },
    orderBy: { startDate: "asc" },
    include: { _count: { select: { eventGuests: true } } },
  });
}

export async function createEvent(userId: string, input: EventInput) {
  const workspace = await requireWorkspace(userId);

  // Resolve a free slug with indexed point lookups instead of loading every
  // slug in the platform into memory.
  const base = slugify(input.name);
  let slug = base;
  let suffix = 2;
  while (
    await prisma.event.findUnique({ where: { slug }, select: { id: true } })
  ) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }

  return prisma.event.create({
    data: { workspaceId: workspace.id, ...input, slug },
  });
}

export async function getEventForUser(userId: string, eventId: string) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, workspace: { ownerId: userId } },
  });
  if (!event) {
    throw new ForbiddenError("Event does not belong to this user");
  }
  return event;
}

export async function getEventDetail(userId: string, eventId: string) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, workspace: { ownerId: userId } },
    include: {
      functions: { orderBy: { sortOrder: "asc" } },
      invitation: { include: { media: { orderBy: { sortOrder: "asc" } } } },
      questions: { orderBy: { sortOrder: "asc" } },
      groups: true,
      galleryItems: true,
    },
  });
  if (!event) throw new NotFoundError("Event not found");
  return event;
}

export async function updateEvent(
  userId: string,
  eventId: string,
  input: Partial<EventInput> & { status?: EventStatus },
) {
  await getEventForUser(userId, eventId);
  return prisma.event.update({ where: { id: eventId }, data: input });
}

export async function setEventStatus(
  userId: string,
  eventId: string,
  status: EventStatus,
) {
  await getEventForUser(userId, eventId);
  const data: Prisma.EventUpdateInput = { status };
  if (status === "published") data.publishedAt = new Date();

  const isLive = status === "published";

  // Keep `Event.status` and `Invitation.published` in lockstep: publishing the
  // event publishes the invitation, and moving it out of "published" closes
  // guest links and RSVPs.
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.update({ where: { id: eventId }, data });
    await tx.invitation.upsert({
      where: { eventId },
      update: { published: isLive },
      create: {
        eventId,
        published: isLive,
        templateKey: "royal",
        content: DEFAULT_CONTENT,
        sections: DEFAULT_SECTIONS,
      },
    });
    return event;
  });
}

export async function deleteEvent(userId: string, eventId: string) {
  await getEventForUser(userId, eventId);

  // Collect stored photo URLs before the cascade removes the rows, so we can
  // clean the underlying Blob/disk objects afterwards (best-effort).
  const gallery = await prisma.galleryItem.findMany({
    where: { eventId },
    select: { url: true },
  });

  const event = await prisma.event.delete({ where: { id: eventId } });

  const { deleteUpload } = await import("@/lib/storage/media");
  await Promise.all(gallery.map((item) => deleteUpload(item.url)));

  return event;
}
