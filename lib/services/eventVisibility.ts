/**
 * Public visibility policy for guest invitations.
 *
 * An invitation is live only when BOTH the event is published and the
 * invitation record itself has been published. Keeping this in one place stops
 * the invitation page, RSVP page/action and gallery uploads from drifting apart.
 */
export function isGuestInvitationLive(event: {
  status: string;
  invitation: { published: boolean } | null | undefined;
}): boolean {
  return event.status === "published" && event.invitation?.published === true;
}
