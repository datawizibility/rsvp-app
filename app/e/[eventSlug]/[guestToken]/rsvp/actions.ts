"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ValidationError } from "@/lib/errors";
import { getEventGuestByToken } from "@/lib/services/eventGuests";
import { isGuestInvitationLive } from "@/lib/services/eventVisibility";
import { submitRsvp } from "@/lib/services/rsvp";
import { deleteUpload, saveUpload } from "@/lib/storage/media";
import { normalizeTravelLegs } from "@/lib/types/guestTravel";
import { clientIpFromHeaders, rateLimit } from "@/lib/utils/rateLimit";
import { rsvpSchema } from "@/lib/validation/schemas";

export type RsvpState = { error?: string } | null;

function parseJsonArray(formData: FormData, key: string): unknown {
  const raw = formData.get(key);
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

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
    accommodationRequired:
      formData.get("accommodationRequired") === "on" ? true : undefined,
    travelRequired: formData.get("travelRequired") === "on" ? true : undefined,
    dietaryPreference: formData.get("dietaryPreference") || undefined,
    message: formData.get("message") ? String(formData.get("message")) : undefined,
    attendees: parseJsonArray(formData, "attendees"),
    travelLegs: parseJsonArray(formData, "travelLegs"),
    answers,
  });

  if (!parsed.success) return { error: "Please check your response." };

  // Every leg can carry its own ticket, so families on different flights can
  // upload each one instead of a single shared file.
  const legs = parsed.data.travelLegs ?? [];
  for (let index = 0; index < legs.length; index += 1) {
    const file = formData.get(`legTicket_${index}`);
    if (!(file instanceof File) || file.size === 0) continue;
    try {
      // Magic-byte validated: images or PDF only, never SVG/HTML.
      legs[index].ticketUrl = await saveUpload(file, {
        allow: ["image", "document"],
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        return { error: error.message };
      }
      return { error: "Ticket upload failed. Please try again." };
    }
  }
  if (legs.length > 0) parsed.data.travelLegs = legs;

  // Legacy single-ticket upload kept for older links still in circulation.
  let travelTicketUrl: string | undefined;
  const ticket = formData.get("ticket");
  if (ticket instanceof File && ticket.size > 0) {
    try {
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

  // Remove files the guest replaced (legacy ticket + any superseded legs) so
  // storage does not accumulate orphans. Files still referenced by the
  // submitted legs are kept.
  const referencedUrls = new Set<string>();
  if (travelTicketUrl) referencedUrls.add(travelTicketUrl);
  for (const leg of legs) {
    if (leg.ticketUrl) referencedUrls.add(leg.ticketUrl);
  }
  const previousUrls = new Set<string>();
  if (guest.rsvp?.travelTicketUrl) previousUrls.add(guest.rsvp.travelTicketUrl);
  for (const leg of normalizeTravelLegs(guest.rsvp?.travelLegs)) {
    if (leg.ticketUrl) previousUrls.add(leg.ticketUrl);
  }
  for (const url of previousUrls) {
    if (!referencedUrls.has(url)) await deleteUpload(url);
  }

  redirect(`/e/${eventSlug}/${guestToken}?submitted=1`);
}
