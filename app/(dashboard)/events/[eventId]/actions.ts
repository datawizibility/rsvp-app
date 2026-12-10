"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/session";
import {
  deleteEvent,
  getEventDetail,
  setEventStatus,
  updateEvent,
} from "@/lib/services/events";
import {
  createFunction,
  deleteFunction,
  updateFunction,
} from "@/lib/services/functions";
import {
  addEventGuest,
  deleteEventGuest,
  getEventGuestDetail,
  setGuestFunctionInvites,
  updateEventGuest,
  visibleFunctions,
} from "@/lib/services/eventGuests";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  createQuestion,
  deleteQuestion,
  updateQuestion,
} from "@/lib/services/questions";
import { parseOptionsText } from "@/lib/utils/options";
import {
  eventSchema,
  eventStatusSchema,
  functionSchema,
  guestSchema,
  manualRsvpSchema,
} from "@/lib/validation/schemas";
import { recordManualRsvp } from "@/lib/services/rsvp";

export type FormState = { error?: string; success?: string } | null;

function field(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/**
 * One attendee per line, "Name, age". Empty input means "leave the guest's
 * existing list alone" rather than "nobody is coming".
 */
function parseAttendeeLines(value: string | null) {
  if (!value) return undefined;
  const rows = value
    .split(/\r?\n/)
    .map((line) => {
      const [name, age] = line.split(",").map((part) => part.trim());
      const parsedAge = Number(age);
      if (!name || !Number.isFinite(parsedAge)) return null;
      return { name: name.slice(0, 120), age: Math.round(parsedAge) };
    })
    .filter((row): row is { name: string; age: number } => row !== null);
  return rows.length > 0 ? rows : undefined;
}

export async function addGuestAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));

  const parsed = guestSchema.safeParse({
    name: field(formData, "name") ?? "",
    mobile: field(formData, "mobile") ?? "",
    email: field(formData, "email"),
    organisation: field(formData, "organisation"),
    designation: field(formData, "designation"),
    city: field(formData, "city"),
    isVip: formData.get("isVip") === "on",
    partySize: field(formData, "partySize") ?? 1,
  });
  if (!parsed.success) {
    return { error: "Please check the guest name and mobile number." };
  }

  try {
    await addEventGuest(
      userId,
      eventId,
      {
        name: parsed.data.name,
        mobile: parsed.data.mobile,
        email: parsed.data.email,
        organisation: parsed.data.organisation,
        designation: parsed.data.designation,
        city: parsed.data.city,
      },
      {
        groupName: field(formData, "groupName"),
        isVip: parsed.data.isVip,
        partySize: parsed.data.partySize,
      },
    );
  } catch (error) {
    if (error instanceof ValidationError || error instanceof ForbiddenError) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath(`/events/${eventId}/guests`);
  return { success: "Guest added." };
}

export async function createFunctionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));

  const parsed = functionSchema.safeParse({
    name: field(formData, "name") ?? "",
    date: field(formData, "date") ?? "",
    startTime: field(formData, "startTime"),
    endTime: field(formData, "endTime"),
    venueName: field(formData, "venueName"),
    venueAddress: field(formData, "venueAddress"),
    description: field(formData, "description"),
    dressCode: field(formData, "dressCode"),
    capacity: field(formData, "capacity"),
    rsvpRequired: formData.get("rsvpRequired") === "on",
  });
  if (!parsed.success) {
    return { error: "Please provide a function name and date." };
  }

  try {
    await createFunction(userId, eventId, parsed.data);
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }

  revalidatePath(`/events/${eventId}/functions`);
  revalidatePath(`/events/${eventId}`);
  return { success: "Function added." };
}

export async function deleteFunctionAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const functionId = String(formData.get("functionId"));
  await deleteFunction(userId, eventId, functionId);
  revalidatePath(`/events/${eventId}/functions`);
  revalidatePath(`/events/${eventId}`);
}

export async function setEventStatusAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const status = eventStatusSchema.parse(formData.get("status"));
  await setEventStatus(userId, eventId, status);
  revalidatePath(`/events/${eventId}`);
}

export async function updateEventDetailsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));

  const parsed = eventSchema.safeParse({
    name: field(formData, "name") ?? "",
    type: field(formData, "type") ?? "",
    startDate: field(formData, "startDate") ?? "",
    endDate: field(formData, "endDate"),
    locationName: field(formData, "locationName"),
    city: field(formData, "city"),
    hostName: field(formData, "hostName"),
    contactNumber: field(formData, "contactNumber"),
  });
  if (!parsed.success) {
    return { error: "Please check the event name, type and start date." };
  }

  try {
    await updateEvent(userId, eventId, {
      name: parsed.data.name,
      type: parsed.data.type,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate ?? null,
      locationName: parsed.data.locationName ?? null,
      city: parsed.data.city ?? null,
      hostName: parsed.data.hostName ?? null,
      contactNumber: parsed.data.contactNumber ?? null,
    });
  } catch (error) {
    if (
      error instanceof ValidationError ||
      error instanceof ForbiddenError ||
      error instanceof NotFoundError
    ) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/settings`);
  revalidatePath("/dashboard");
  return { success: "Event details updated." };
}

export async function deleteEventAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  await deleteEvent(userId, eventId);
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function updateGuestAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const guestId = String(formData.get("guestId"));

  const parsed = guestSchema.safeParse({
    name: field(formData, "name") ?? "",
    mobile: field(formData, "mobile") ?? "",
    email: field(formData, "email"),
    organisation: field(formData, "organisation"),
    designation: field(formData, "designation"),
    city: field(formData, "city"),
    isVip: formData.get("isVip") === "on",
    partySize: field(formData, "partySize") ?? 1,
  });
  if (!parsed.success) {
    return { error: "Please check the guest name and mobile number." };
  }

  try {
    await updateEventGuest(userId, eventId, guestId, {
      name: parsed.data.name,
      mobile: parsed.data.mobile,
      email: parsed.data.email,
      organisation: parsed.data.organisation,
      designation: parsed.data.designation,
      city: parsed.data.city,
      groupName: field(formData, "groupName"),
      isVip: parsed.data.isVip,
      partySize: parsed.data.partySize,
    });
  } catch (error) {
    if (
      error instanceof ValidationError ||
      error instanceof ForbiddenError ||
      error instanceof NotFoundError
    ) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath(`/events/${eventId}/guests`);
  revalidatePath(`/events/${eventId}/guests/${guestId}`);
  return { success: "Guest updated." };
}

export async function recordManualRsvpAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const guestId = String(formData.get("guestId"));

  const parsed = manualRsvpSchema.safeParse({
    status: field(formData, "status") ?? "",
    adultCount: field(formData, "adultCount") ?? 0,
    childCount: field(formData, "childCount") ?? 0,
    functions: formData.getAll("functions").map(String),
    accommodationRequired: formData.get("accommodationRequired") === "on",
    travelRequired: formData.get("travelRequired") === "on",
    dietaryPreference: field(formData, "dietaryPreference") ?? undefined,
    message: field(formData, "message") ?? undefined,
    plannerNote: field(formData, "plannerNote") ?? undefined,
    attendees: parseAttendeeLines(field(formData, "attendeesText")),
    travelArrival: field(formData, "travelArrival") ?? undefined,
    travelDeparture: field(formData, "travelDeparture") ?? undefined,
    travelFlightNumber: field(formData, "travelFlightNumber") ?? undefined,
    travelTravellers: field(formData, "travelTravellers") ?? undefined,
    travelPickup: formData.get("travelPickup") === "on",
    travelDrop: formData.get("travelDrop") === "on",
    travelNotes: field(formData, "travelNotes") ?? undefined,
  });
  if (!parsed.success) {
    return { error: "Please choose a status and valid headcounts." };
  }

  try {
    await recordManualRsvp(userId, eventId, guestId, parsed.data);
  } catch (error) {
    if (
      error instanceof ValidationError ||
      error instanceof ForbiddenError ||
      error instanceof NotFoundError
    ) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath(`/events/${eventId}/guests/${guestId}`);
  revalidatePath(`/events/${eventId}/guests`);
  revalidatePath(`/events/${eventId}`);
  return { success: "RSVP saved (recorded by organiser)." };
}

/**
 * One-tap confirmation for the pending-guest call list. Records a yes for the
 * planned party size and stamps a private planner note; the guest still sees
 * only their own RSVP page, never this note.
 */
export async function confirmByCallAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const guestId = String(formData.get("guestId"));

  const [guest, event] = await Promise.all([
    getEventGuestDetail(userId, eventId, guestId),
    getEventDetail(userId, eventId),
  ]);
  if (!guest) throw new NotFoundError("Guest not found");

  const offered = visibleFunctions({
    functionIds: event.functions.map((fn) => fn.id),
    invitedFunctionIds: guest.functionInvites.map((i) => i.eventFunctionId),
  });

  const stamp = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
  const note = `Confirmed over call on ${stamp}`;

  await recordManualRsvp(userId, eventId, guestId, {
    status: "yes",
    adultCount: Math.max(1, guest.partySize),
    childCount: 0,
    functions: offered,
    accommodationRequired: guest.rsvp?.accommodationRequired ?? undefined,
    travelRequired: guest.rsvp?.travelRequired ?? undefined,
    dietaryPreference: guest.rsvp?.dietaryPreference ?? undefined,
    plannerNote: guest.rsvp?.plannerNote
      ? `${guest.rsvp.plannerNote} · ${note}`
      : note,
  });

  revalidatePath(`/events/${eventId}/calls`);
  revalidatePath(`/events/${eventId}/guests/${guestId}`);
  revalidatePath(`/events/${eventId}/guests`);
  revalidatePath(`/events/${eventId}`);
}

export async function updateGuestInvitesAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const guestId = String(formData.get("guestId"));
  const functionIds = formData.getAll("invitedFunctions").map(String);

  await setGuestFunctionInvites(userId, eventId, guestId, functionIds);
  revalidatePath(`/events/${eventId}/guests/${guestId}`);
  revalidatePath(`/events/${eventId}/guests`);
}

export async function deleteGuestAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const guestId = String(formData.get("guestId"));
  await deleteEventGuest(userId, eventId, guestId);
  revalidatePath(`/events/${eventId}/guests`);
  redirect(`/events/${eventId}/guests`);
}

export async function updateFunctionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const functionId = String(formData.get("functionId"));

  const parsed = functionSchema.safeParse({
    name: field(formData, "name") ?? "",
    date: field(formData, "date") ?? "",
    startTime: field(formData, "startTime"),
    endTime: field(formData, "endTime"),
    venueName: field(formData, "venueName"),
    venueAddress: field(formData, "venueAddress"),
    description: field(formData, "description"),
    dressCode: field(formData, "dressCode"),
    capacity: field(formData, "capacity"),
    rsvpRequired: formData.get("rsvpRequired") === "on",
  });
  if (!parsed.success) {
    return { error: "Please provide a function name and date." };
  }

  try {
    await updateFunction(userId, eventId, functionId, parsed.data);
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }

  revalidatePath(`/events/${eventId}/functions`);
  revalidatePath(`/events/${eventId}`);
  return { success: "Function updated." };
}

export async function createQuestionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const label = field(formData, "label");
  if (!label) return { error: "Please enter a question." };

  try {
    await createQuestion(userId, eventId, {
      label,
      type: field(formData, "type") ?? "text",
      options: parseOptionsText(String(formData.get("options") ?? "")),
    });
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }

  revalidatePath(`/events/${eventId}/questions`);
  return { success: "Question added." };
}

export async function updateQuestionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const questionId = String(formData.get("questionId"));
  const label = field(formData, "label");
  if (!label) return { error: "Please enter a question." };

  try {
    await updateQuestion(userId, eventId, questionId, {
      label,
      type: field(formData, "type") ?? "text",
      options: parseOptionsText(String(formData.get("options") ?? "")),
    });
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }

  revalidatePath(`/events/${eventId}/questions`);
  return { success: "Question updated." };
}

export async function deleteQuestionAction(formData: FormData) {
  const userId = await requireUserId();
  const eventId = String(formData.get("eventId"));
  const questionId = String(formData.get("questionId"));
  await deleteQuestion(userId, eventId, questionId);
  revalidatePath(`/events/${eventId}/questions`);
}
