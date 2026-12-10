import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { getEventForUser } from "./events";
import { DEFAULT_CONTENT, DEFAULT_SECTIONS } from "./invitationDefaults";

export { DEFAULT_CONTENT, DEFAULT_SECTIONS };
export type { InvitationContent, InvitationSections } from "./invitationDefaults";

function mergeDefaults<T extends object>(value: unknown, defaults: T): T {
  if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;
  return { ...defaults, ...(value as Partial<T>) };
}

export async function getOrCreateInvitation(userId: string, eventId: string) {
  await getEventForUser(userId, eventId);

  const existing = await prisma.invitation.findUnique({
    where: { eventId },
    include: { media: { orderBy: { sortOrder: "asc" } } },
  });
  if (existing) {
    // Invitations saved before a section existed must still render the new
    // defaults instead of undefined/false surprises.
    return {
      ...existing,
      content: mergeDefaults(existing.content, DEFAULT_CONTENT),
      sections: mergeDefaults(existing.sections, DEFAULT_SECTIONS),
    };
  }

  return prisma.invitation.create({
    data: {
      eventId,
      templateKey: "royal",
      content: DEFAULT_CONTENT,
      sections: DEFAULT_SECTIONS,
    },
    include: { media: { orderBy: { sortOrder: "asc" } } },
  });
}

export type InvitationInput = {
  templateKey: string;
  content: Prisma.InputJsonValue;
  sections: Prisma.InputJsonValue;
  coverImageUrl?: string | null;
  media?: { url: string; type: string }[];
};

export async function updateInvitation(
  userId: string,
  eventId: string,
  input: InvitationInput,
) {
  await getEventForUser(userId, eventId);
  const invitation = await getOrCreateInvitation(userId, eventId);

  await prisma.$transaction(async (tx) => {
    await tx.invitation.update({
      where: { id: invitation.id },
      data: {
        templateKey: input.templateKey,
        content: input.content,
        sections: input.sections,
        coverImageUrl: input.coverImageUrl ?? null,
      },
    });

    if (input.media) {
      await tx.invitationMedia.deleteMany({ where: { invitationId: invitation.id } });
      if (input.media.length > 0) {
        await tx.invitationMedia.createMany({
          data: input.media.map((m, index) => ({
            invitationId: invitation.id,
            url: m.url,
            type: m.type,
            sortOrder: index,
          })),
        });
      }
    }
  });

  return getOrCreateInvitation(userId, eventId);
}

export async function publishInvitation(userId: string, eventId: string) {
  await getEventForUser(userId, eventId);
  const invitation = await getOrCreateInvitation(userId, eventId);
  if (!invitation) throw new NotFoundError("Invitation not found");

  await prisma.$transaction([
    prisma.invitation.update({
      where: { id: invitation.id },
      data: { published: true, version: { increment: 1 } },
    }),
    prisma.event.update({
      where: { id: eventId },
      data: { status: "published", publishedAt: new Date() },
    }),
  ]);
}
