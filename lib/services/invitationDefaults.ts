/**
 * Default invitation content/sections live in their own module so both the
 * invitation service and the event service can use them without creating a
 * circular import.
 */
export const DEFAULT_CONTENT = {
  headline: "",
  welcome: "",
  about: "",
  hostMessage: "",
  rsvpMessage: "We would love to have you with us. Please confirm your attendance.",
  venueNote: "",
  accommodationNote: "",
  travelNote: "",
  giftNote: "",
  agendaNote: "",
};

export const DEFAULT_SECTIONS = {
  welcome: true,
  about: true,
  functions: true,
  gallery: true,
  venue: true,
  directions: true,
  dressCode: true,
  accommodation: false,
  travel: false,
  rsvp: true,
  contact: true,
  giftRegistry: false,
  agenda: false,
};

export type InvitationContent = typeof DEFAULT_CONTENT;
export type InvitationSections = typeof DEFAULT_SECTIONS;
