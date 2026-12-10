export type GuestExportRow = {
  name: string;
  mobile: string;
  email?: string | null;
  organisation?: string | null;
  designation?: string | null;
  city?: string | null;
  group?: string | null;
  isVip: boolean;
  partySize: number;
  rsvpStatus: string;
  adults: number;
  children: number;
  attendees?: { name: string; age: number }[];
  dietaryPreference?: string | null;
  accommodation?: boolean | null;
  travel?: boolean | null;
  travelLegs?: {
    direction: string;
    city: string;
    airportCode: string;
    flightNumber: string;
    at: string;
    travellers: number;
    pickup: boolean;
    drop: boolean;
    ticketUrl?: string | null;
  }[];
  travelArrival?: Date | null;
  travelDeparture?: Date | null;
  travelFlightNumber?: string | null;
  travelTravellers?: number | null;
  travelPickup?: boolean | null;
  travelDrop?: boolean | null;
  travelTicketUrl?: string | null;
  travelNotes?: string | null;
  functionsAttended: string[];
  answers?: { questionId: string; answer: string }[];
  opened: boolean;
  openCount: number;
  inviteLink: string;
};

export type GuestExportQuestion = { id: string; label: string };

const BASE_HEADER = [
  "Name",
  "Mobile",
  "Email",
  "Organisation",
  "Designation",
  "City",
  "Group",
  "VIP",
  "Party Size",
  "RSVP",
  "Adults",
  "Children",
  "Attendees",
  "Diet",
  "Accommodation",
  "Travel",
  "Travel Legs",
  "Arrival",
  "Departure",
  "Flight/Train",
  "Travellers",
  "Pickup",
  "Drop",
  "Ticket",
  "Travel Notes",
];

const TAIL_HEADER = ["Opened", "Opens", "Invite Link"];

function esc(value: string): string {
  // Neutralise spreadsheet formula injection: a cell that begins with =, +, -,
  // @, tab or CR would otherwise execute in Excel/Google Sheets.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Force a value to be read as text by Excel/Sheets (prevents scientific notation). */
function asText(value: string): string {
  return `="${value.replace(/[\r\n]/g, " ").replace(/"/g, '""')}"`;
}

function bool(value: boolean | null | undefined): string {
  if (value === true) return "yes";
  if (value === false) return "no";
  return "";
}

export function buildGuestCsv(
  rows: GuestExportRow[],
  functionNames: string[],
  questions: GuestExportQuestion[] = [],
): string {
  const header = [
    ...BASE_HEADER,
    ...functionNames,
    ...questions.map((q) => q.label),
    ...TAIL_HEADER,
  ];
  const lines = [header.map(esc).join(",")];

  for (const row of rows) {
    const cells = [
      esc(row.name),
      asText(row.mobile),
      esc(row.email ?? ""),
      esc(row.organisation ?? ""),
      esc(row.designation ?? ""),
      esc(row.city ?? ""),
      esc(row.group ?? ""),
      esc(bool(row.isVip)),
      esc(String(row.partySize)),
      esc(row.rsvpStatus),
      esc(String(row.adults)),
      esc(String(row.children)),
      esc(
        (row.attendees ?? [])
          .map((person) => `${person.name} (${person.age})`)
          .join("; "),
      ),
      esc(row.dietaryPreference ?? ""),
      esc(bool(row.accommodation)),
      esc(bool(row.travel)),
      esc(
        (row.travelLegs ?? [])
          .map((leg) => {
            const when = (() => {
              const date = new Date(leg.at);
              if (Number.isNaN(date.getTime())) return leg.at;
              return date.toLocaleString("en-IN", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              });
            })();
            return [
              leg.direction,
              leg.city,
              leg.airportCode,
              leg.flightNumber,
              when,
              `${leg.travellers} pax`,
              leg.pickup ? "pickup" : "",
              leg.drop ? "drop" : "",
            ]
              .filter(Boolean)
              .join(" ");
          })
          .join("; "),
      ),
      esc(
        row.travelArrival?.toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }) ?? "",
      ),
      esc(
        row.travelDeparture?.toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }) ?? "",
      ),
      esc(row.travelFlightNumber ?? ""),
      esc(row.travelTravellers != null ? String(row.travelTravellers) : ""),
      esc(bool(row.travelPickup)),
      esc(bool(row.travelDrop)),
      esc(row.travelTicketUrl ?? ""),
      esc(row.travelNotes ?? ""),
      ...functionNames.map((name) =>
        esc(row.functionsAttended.includes(name) ? "yes" : "no"),
      ),
      ...questions.map((q) =>
        esc(
          row.answers?.find((a) => a.questionId === q.id)?.answer ?? "",
        ),
      ),
      esc(bool(row.opened)),
      esc(String(row.openCount)),
      esc(row.inviteLink),
    ];
    lines.push(cells.join(","));
  }

  return lines.join("\n") + "\n";
}
