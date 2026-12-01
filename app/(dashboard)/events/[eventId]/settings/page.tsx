import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { requireUserId } from "@/lib/session";
import { getEventDetail } from "@/lib/services/events";
import { deleteEventAction } from "../actions";
import { EventSettingsForm } from "./EventSettingsForm";

export const dynamic = "force-dynamic";

function toDateInput(date: Date | null) {
  if (!date) return "";
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export default async function EventSettingsPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const userId = await requireUserId();
  const event = await getEventDetail(userId, eventId);

  return (
    <div className="space-y-6">
      <Link href={`/events/${eventId}`} className="text-sm text-slate-500 underline">
        ← Back to event
      </Link>
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Event settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Update the event details guests see on their invitation.
        </p>
      </div>

      <Card>
        <EventSettingsForm
          eventId={eventId}
          defaults={{
            name: event.name,
            type: event.type,
            city: event.city ?? "",
            startDate: toDateInput(event.startDate),
            endDate: toDateInput(event.endDate),
            locationName: event.locationName ?? "",
            hostName: event.hostName ?? "",
            contactNumber: event.contactNumber ?? "",
          }}
        />
      </Card>

      <Card className="border-red-200">
        <h2 className="text-sm font-semibold text-red-700">Danger zone</h2>
        <p className="mt-1 text-sm text-slate-600">
          Deleting this event permanently removes its guests, RSVPs, functions,
          invitation, questions and gallery photos. This cannot be undone.
        </p>
        <div className="mt-3">
          <ConfirmActionButton
            action={deleteEventAction}
            fields={{ eventId }}
            label="Delete this event"
            message={`Delete "${event.name}" and all of its guests, RSVPs and photos? This cannot be undone.`}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
          />
        </div>
      </Card>
    </div>
  );
}
