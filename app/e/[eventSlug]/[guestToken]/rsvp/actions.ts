"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ValidationError } from "@/lib/errors";
import { getEventGuestByToken } from "@/lib/services/eventGuests";
import { isGuestInvitationLive } from "@/lib/services/eventVisibility";
import { submitRsvp } from "@/lib/services/rsvp";
import { deleteUpload, saveUpload } from "@/lib/storage/media";
import { clientIpFromHeaders, rateLimit } from "@/lib/utils/rateLimit";
import { rsvpSchema } from "@/lib/validation/schemas";

export type RsvpState = { error?: string } | null;

export async function submitRsvpAction(
  _prev: RsvpState,
  formData: FormData,
): Promise<RsvpState> {
  const eventSlug = String(formData.get("eventSlug"));
  const guestToken = String(formData.get("guestToken"));

  const guest = await getEventGuestByToken(eventSlug, guestToken);
  if (!guest) return { error: "Invitation not found." };

  if (!isGuestInvitationLive(guest.event)) {
    return { error: "This invitation is not live yet." };
  }

  const headerList = await headers();
  const ip = clientIpFromHeaders(headerList);
  if (!rateLimit(`rsvp:${ip}:${guestToken}`, 5, 60_000).ok) {
    return { error: "Too many attempts. Please try again in a minute." };
  }

  const answers: { questionId: string; answer: string }[] = [];
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("q_") && typeof value === "string") {
      answers.push({ questionId: key.slice(2), answer: value });
    }
  }

  const parsed = rsvpSchema.safeParse({
    status: formData.get("status"),
    adultCount: formData.get("adultCount") ?? 0,
    childCount: formData.get("childCount") ?? 0,
    functions: formData.getAll("functions").map(String),
    accommodationRequired: formData.get("accommodationRequired") === "on" ? true : undefined,
    travelRequired: formData.get("travelRequired") === "on" ? true : undefined,
    dietaryPreference: formData.get("dietaryPreference") || undefined,
    message: formData.get("message") ? String(formData.get("message")) : undefined,
    travelArrival: formData.get("travelArrival") || undefined,
    travelDeparture: formData.get("travelDeparture") || undefined,
    travelFlightNumber: formData.get("travelFlightNumber") || undefined,
    travelTravellers: formData.get("travelTravellers") || undefined,
    travelPickup: formData.get("travelPickup") === "on" ? true : undefined,
    travelDrop: formData.get("travelDrop") === "on" ? true : undefined,
    travelNotes: formData.get("travelNotes") ? String(formData.get("travelNotes")) : undefined,
    answers,
  });

  if (!parsed.success) return { error: "Please check your response." };

  // Optional travel-ticket upload rides inside this same action's FormData.
  let travelTicketUrl: string | undefined;
  const ticket = formData.get("ticket");
  if (ticket instanceof File && ticket.size > 0) {
    try {
      // Magic-byte validated: images or PDF only, never SVG/HTML.
      travelTicketUrl = await saveUpload(ticket, {
        allow: ["image", "document"],
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        return { error: error.message };
      }
      return { error: "Ticket upload failed. Please try again." };
    }
  }

  await submitRsvp(guest.id, { ...parsed.data, travelTicketUrl });

  // If the guest replaced their ticket, remove the superseded file so storage
  // does not accumulate orphans.
  const previousTicket = guest.rsvp?.travelTicketUrl ?? null;
  if (travelTicketUrl && previousTicket && previousTicket !== travelTicketUrl) {
    await deleteUpload(previousTicket);
  }

  redirect(`/e/${eventSlug}/${guestToken}?submitted=1`);
}
