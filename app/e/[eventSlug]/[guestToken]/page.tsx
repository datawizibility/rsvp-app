import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvitationRenderer, type InvitationView } from "@/components/invitation-templates/InvitationRenderer";
import { getEventGuestByToken, recordOpen, visibleFunctions } from "@/lib/services/eventGuests";
import { isGuestInvitationLive } from "@/lib/services/eventVisibility";
import { listApprovedGallery } from "@/lib/services/gallery";
import type { InvitationContent, InvitationSections } from "@/lib/services/invitation";
import { DEFAULT_CONTENT, DEFAULT_SECTIONS } from "@/lib/services/invitation";
import { isAlbumOpen } from "@/lib/types/guestTravel";
import { getRequestOrigin } from "@/lib/utils/origin";

export const dynamic = "force-dynamic";

async function loadGuest(eventSlug: string, guestToken: string) {
  return getEventGuestByToken(eventSlug, guestToken);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventSlug: string; guestToken: string }>;
}): Promise<Metadata> {
  const { eventSlug, guestToken } = await params;
  const guest = await loadGuest(eventSlug, guestToken);
  if (!guest) return { title: "Invitation" };

  const content = guest.event.invitation?.content as unknown as InvitationContent | undefined;
  return {
    title: guest.event.name,
    description: content?.welcome || `You are invited to ${guest.event.name}.`,
    openGraph: {
      title: guest.event.name,
      description: content?.welcome || `You are invited to ${guest.event.name}.`,
      images: guest.event.invitation?.coverImageUrl
        ? [guest.event.invitation.coverImageUrl]
        : undefined,
    },
  };
}

export default async function PublicInvitationPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventSlug: string; guestToken: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  const { eventSlug, guestToken } = await params;
  const { submitted } = await searchParams;
  const guest = await loadGuest(eventSlug, guestToken);
  if (!guest) notFound();

  if (!isGuestInvitationLive(guest.event)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold text-slate-900">{guest.event.name}</h1>
        <p className="mt-2 text-sm text-slate-500">
          This invitation isn&apos;t live yet. Please check back soon.
        </p>
      </main>
    );
  }

  await recordOpen(guest.id);

  const invitation = guest.event.invitation;
  const content: InvitationContent = {
    ...DEFAULT_CONTENT,
    ...((invitation?.content ?? {}) as Partial<InvitationContent>),
  };
  const sections: InvitationSections = {
    ...DEFAULT_SECTIONS,
    ...((invitation?.sections ?? {}) as Partial<InvitationSections>),
  };

  const origin = await getRequestOrigin();
  const rsvpUrl = `${origin}/e/${eventSlug}/${guestToken}/rsvp`;

  const invitedIds = guest.functionInvites.map((i) => i.eventFunctionId);
  const visibleFunctionIds = visibleFunctions({
    functionIds: guest.event.functions.map((fn) => fn.id),
    invitedFunctionIds: invitedIds,
  });
  const invitedSet = new Set(visibleFunctionIds);
  const albumOpen = isAlbumOpen(guest.event, sections);
  const guestMedia = albumOpen
    ? (await listApprovedGallery(guest.eventId)).map((item) => ({ url: item.url }))
    : [];

  const view: InvitationView = {
    eventName: guest.event.name,
    eventType: guest.event.type,
    startDate: guest.event.startDate,
    endDate: guest.event.endDate,
    city: guest.event.city,
    locationName: guest.event.locationName,
    hostName: guest.event.hostName,
    contactNumber: guest.event.contactNumber,
    content,
    sections,
    functions: guest.event.functions
      .filter((fn) => invitedSet.has(fn.id))
      .map((fn) => ({
        id: fn.id,
        name: fn.name,
        date: fn.date,
        startTime: fn.startTime,
        venueName: fn.venueName,
        dressCode: fn.dressCode,
      })),
    media: invitation?.media.map((m) => ({ url: m.url, type: m.type })) ?? [],
    guestMedia,
    guestUpload: albumOpen ? { eventSlug, guestToken } : null,
    albumOpen,
    coverImageUrl: invitation?.coverImageUrl ?? guest.event.coverImageUrl,
    guest: { name: guest.contact.name, isVip: guest.isVip },
    rsvpUrl,
  };

  return (
    <main className="mx-auto min-h-screen max-w-md">
      {submitted === "1" && (
        <div className="bg-green-600 px-4 py-3 text-center text-sm text-white">
          Thank you! Your response has been recorded.
        </div>
      )}
      <InvitationRenderer templateKey={invitation?.templateKey ?? "royal"} view={view} />
    </main>
  );
}
