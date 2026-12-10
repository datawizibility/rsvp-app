"use client";

import { useActionState, useMemo, useState } from "react";
import { AIRPORTS, AIRPORT_CITIES } from "@/lib/data/airports";
import {
  CHILD_MAX_AGE,
  splitAttendees,
  type TravelDirection,
  type TravelLeg,
} from "@/lib/types/guestTravel";
import { submitRsvpAction, type RsvpState } from "./actions";

type FunctionOption = { id: string; name: string };
type Question = { id: string; label: string; type: string; options: unknown };

type AttendeeDraft = { name: string; age: string };

const OTHER_CITY = "__other";

const DIETS = [
  { value: "veg", label: "Vegetarian" },
  { value: "nonveg", label: "Non-veg" },
  { value: "jain", label: "Jain" },
  { value: "other", label: "Other" },
];

function toDraftAge(age: number | null) {
  return age === null ? "" : String(age);
}

function questionOptions(options: unknown): string[] {
  if (Array.isArray(options)) {
    return options.filter((value): value is string => typeof value === "string");
  }
  if (typeof options === "string") {
    return options
      .split(/\r?\n|,/)
      .map((value) => value.trim())
      .filter(Boolean);
  }
  return [];
}

function emptyLeg(): TravelLeg {
  return {
    direction: "arrival",
    city: "",
    airportCode: "",
    flightNumber: "",
    at: "",
    travellers: 1,
    pickup: false,
    drop: false,
    ticketUrl: null,
    notes: null,
  };
}

export function RsvpForm({
  eventSlug,
  guestToken,
  guestName,
  functions,
  questions,
  initial,
}: {
  eventSlug: string;
  guestToken: string;
  guestName: string;
  functions: FunctionOption[];
  questions: Question[];
  initial: {
    status: string | null;
    attendees: { name: string; age: number | null }[];
    functionIds: string[];
    dietaryPreference: string | null;
    accommodationRequired: boolean | null;
    travelRequired: boolean | null;
    message: string | null;
    answers: Record<string, string>;
    travelLegs: TravelLeg[];
  };
}) {
  const [state, formAction, pending] = useActionState<RsvpState, FormData>(
    submitRsvpAction,
    null,
  );

  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<"yes" | "maybe" | "no" | null>(
    (initial.status as "yes" | "maybe" | "no" | null) ?? null,
  );
  const [attendees, setAttendees] = useState<AttendeeDraft[]>(
    initial.attendees.length > 0
      ? initial.attendees.map((person) => ({
          name: person.name,
          age: toDraftAge(person.age),
        }))
      : [{ name: guestName, age: "" }],
  );
  const [functionIds, setFunctionIds] = useState<string[]>(initial.functionIds);
  const [diet, setDiet] = useState(initial.dietaryPreference ?? "");
  const [accommodation, setAccommodation] = useState(
    initial.accommodationRequired === true,
  );
  const [travelRequired, setTravelRequired] = useState(
    initial.travelRequired === true || initial.travelLegs.length > 0,
  );
  const [legs, setLegs] = useState<TravelLeg[]>(
    initial.travelLegs.length > 0 ? initial.travelLegs : [emptyLeg()],
  );
  const [message, setMessage] = useState(initial.message ?? "");
  const [answers, setAnswers] = useState<Record<string, string>>(initial.answers);
  const [stepError, setStepError] = useState<string | null>(null);

  const yesFlow = status === "yes";
  const totalSteps = yesFlow ? 4 : 2;
  const currentIndex = !yesFlow && step === 3 ? 1 : step;
  const progress = ((currentIndex + 1) / totalSteps) * 100;

  const validAttendees = useMemo(
    () =>
      attendees
        .map((person) => ({
          name: person.name.trim(),
          age: person.age.trim() === "" ? Number.NaN : Number(person.age),
        }))
        .filter(
          (person) =>
            person.name !== "" &&
            Number.isInteger(person.age) &&
            person.age >= 0 &&
            person.age <= 120,
        ),
    [attendees],
  );
  const counts = splitAttendees(
    validAttendees.length > 0
      ? validAttendees
      : [{ name: guestName, age: 30 }],
  );
  const cleanLegs = legs.filter(
    (leg) => leg.at.trim() !== "" && leg.city.trim() !== "",
  );

  function goNext() {
    setStepError(null);
    if (step === 0) {
      if (!status) {
        setStepError("Please choose one option so we can plan.");
        return;
      }
      setStep(status === "yes" ? 1 : 3);
      return;
    }
    if (step === 1) {
      if (validAttendees.length === 0) {
        setStepError("Add a name and age for at least one person.");
        return;
      }
      if (validAttendees.length !== attendees.length) {
        setStepError("Every person needs a name and an age.");
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
  }

  function goBack() {
    setStepError(null);
    if (step === 3) {
      setStep(status === "yes" ? 2 : 0);
      return;
    }
    setStep(Math.max(0, step - 1));
  }

  function updateLeg(index: number, patch: Partial<TravelLeg>) {
    setLegs((current) =>
      current.map((leg, i) => (i === index ? { ...leg, ...patch } : leg)),
    );
  }

  const stepTitles = yesFlow
    ? ["Will you join us?", "Who is coming?", "Which functions?", "Travel plans"]
    : ["Will you join us?", "A note for the hosts"];

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="eventSlug" value={eventSlug} />
      <input type="hidden" name="guestToken" value={guestToken} />
      <input type="hidden" name="status" value={status ?? ""} />
      <input
        type="hidden"
        name="attendees"
        value={JSON.stringify(validAttendees)}
      />
      <input type="hidden" name="adultCount" value={counts.adults} />
      <input type="hidden" name="childCount" value={counts.children} />
      {diet && (
        <input type="hidden" name="dietaryPreference" value={diet} />
      )}
      {functionIds.map((id) => (
        <input key={id} type="hidden" name="functions" value={id} />
      ))}
      {Object.entries(answers).map(([questionId, answer]) =>
        answer ? (
          <input
            key={questionId}
            type="hidden"
            name={`q_${questionId}`}
            value={answer}
          />
        ) : null,
      )}
      {accommodation && (
        <input type="hidden" name="accommodationRequired" value="on" />
      )}
      {travelRequired && (
        <input type="hidden" name="travelRequired" value="on" />
      )}
      <input
        type="hidden"
        name="travelLegs"
        value={JSON.stringify(
          travelRequired
            ? cleanLegs.map((leg) => ({
                ...leg,
                travellers: Number(leg.travellers) || 1,
              }))
            : [],
        )}
      />

      <header className="text-center">
        <p className="text-[11px] uppercase tracking-[0.3em] text-amber-700">
          {guestName ? `Dear ${guestName}` : "RSVP"}
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold text-[#4a1d1f]">
          {stepTitles[currentIndex]}
        </h1>
        <p className="mt-1 text-xs text-stone-500">
          Step {currentIndex + 1} of {totalSteps}
        </p>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-amber-100">
          <div
            className="h-full rounded-full bg-[#8a1c2b] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </header>

      {state?.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {stepError && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {stepError}
        </p>
      )}

      {step === 0 && (
        <div className="space-y-3">
          <p className="text-center text-sm text-stone-600">
            One tap is all we need. You can change this later.
          </p>
          <div className="grid gap-3">
            {[
              {
                value: "yes" as const,
                title: "Yes, I'll be there",
                hint: "Count me in",
                mark: "✓",
              },
              {
                value: "maybe" as const,
                title: "Maybe",
                hint: "I'll confirm soon",
                mark: "~",
              },
              {
                value: "no" as const,
                title: "Can't make it",
                hint: "Sending my love",
                mark: "✕",
              },
            ].map((option) => {
              const selected = status === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setStatus(option.value);
                    setStepError(null);
                  }}
                  aria-pressed={selected}
                  className={`flex items-center gap-4 rounded-2xl border-2 px-4 py-4 text-left transition ${
                    selected
                      ? "border-[#8a1c2b] bg-[#8a1c2b] text-amber-50"
                      : "border-amber-200 bg-white text-stone-800 hover:border-[#8a1c2b]/50"
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-semibold ${
                      selected
                        ? "bg-amber-200/20 text-amber-100"
                        : "bg-amber-50 text-[#8a1c2b]"
                    }`}
                  >
                    {option.mark}
                  </span>
                  <span>
                    <span className="block font-semibold">{option.title}</span>
                    <span
                      className={`block text-xs ${
                        selected ? "text-amber-100/80" : "text-stone-500"
                      }`}
                    >
                      {option.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <p className="text-sm text-stone-600">
            Tell us who is coming, with an age for each person. This is how we
            plan rooms, seats and tickets.
          </p>
          <div className="space-y-3">
            {attendees.map((person, index) => (
              <div
                key={index}
                className="rounded-xl border border-amber-200 bg-white p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
                    Person {index + 1}
                  </span>
                  {attendees.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setAttendees((current) =>
                          current.filter((_, i) => i !== index),
                        )
                      }
                      className="text-xs text-stone-400 underline hover:text-red-600"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-[1fr_5rem] gap-2">
                  <input
                    value={person.name}
                    onChange={(event) =>
                      setAttendees((current) =>
                        current.map((item, i) =>
                          i === index ? { ...item, name: event.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Full name"
                    maxLength={120}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-[#8a1c2b] focus:outline-none"
                  />
                  <input
                    value={person.age}
                    onChange={(event) =>
                      setAttendees((current) =>
                        current.map((item, i) =>
                          i === index ? { ...item, age: event.target.value } : item,
                        ),
                      )
                    }
                    inputMode="numeric"
                    placeholder="Age"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-[#8a1c2b] focus:outline-none"
                  />
                </div>
                {person.age !== "" && Number(person.age) <= CHILD_MAX_AGE && (
                  <p className="mt-1 text-xs text-amber-700">
                    Child rate · under {CHILD_MAX_AGE + 1}
                  </p>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              setAttendees((current) => [
                ...current,
                { name: "", age: "" },
              ])
            }
            className="w-full rounded-xl border border-dashed border-[#8a1c2b]/40 px-4 py-3 text-sm font-medium text-[#8a1c2b] hover:bg-amber-50"
          >
            + Add another person
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
              Functions you&apos;ll attend
            </p>
            {functions.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {functions.map((fn) => {
                  const active = functionIds.includes(fn.id);
                  return (
                    <button
                      key={fn.id}
                      type="button"
                      onClick={() =>
                        setFunctionIds((current) =>
                          active
                            ? current.filter((id) => id !== fn.id)
                            : [...current, fn.id],
                        )
                      }
                      aria-pressed={active}
                      className={`rounded-full border px-4 py-2 text-sm transition ${
                        active
                          ? "border-[#8a1c2b] bg-[#8a1c2b] text-amber-50"
                          : "border-stone-300 bg-white text-stone-700"
                      }`}
                    >
                      {fn.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="mt-1 text-sm text-stone-500">
                No individual functions to pick — you&apos;re invited to the
                whole celebration.
              </p>
            )}
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
              Food preference
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {DIETS.map((option) => {
                const active = diet === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDiet(active ? "" : option.value)}
                    aria-pressed={active}
                    className={`rounded-full border px-4 py-2 text-sm transition ${
                      active
                        ? "border-[#8a1c2b] bg-[#8a1c2b] text-amber-50"
                        : "border-stone-300 bg-white text-stone-700"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <input
              type="checkbox"
              checked={accommodation}
              onChange={(event) => setAccommodation(event.target.checked)}
              className="mt-1 h-4 w-4 accent-[#8a1c2b]"
            />
            <span>
              <span className="block text-sm font-medium text-stone-800">
                We&apos;d like a room
              </span>
              <span className="block text-xs text-stone-500">
                Stay details are on the invitation.
              </span>
            </span>
          </label>

          {questions.length > 0 && (
            <div className="space-y-3">
              {questions.map((question) => {
                const options = questionOptions(question.options);
                return (
                  <label key={question.id} className="block">
                    <span className="text-sm font-medium text-stone-700">
                      {question.label}
                    </span>
                    {options.length > 0 ? (
                      <select
                        value={answers[question.id] ?? ""}
                        onChange={(event) =>
                          setAnswers((current) => ({
                            ...current,
                            [question.id]: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      >
                        <option value="">—</option>
                        {options.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={answers[question.id] ?? ""}
                        onChange={(event) =>
                          setAnswers((current) => ({
                            ...current,
                            [question.id]: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          {status === "yes" ? (
            <>
              <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <input
                  type="checkbox"
                  checked={travelRequired}
                  onChange={(event) => {
                    setTravelRequired(event.target.checked);
                    if (event.target.checked && legs.length === 0) {
                      setLegs([emptyLeg()]);
                    }
                  }}
                  className="mt-1 h-4 w-4 accent-[#8a1c2b]"
                />
                <span>
                  <span className="block text-sm font-medium text-stone-800">
                    We need help with flights, trains or pickup
                  </span>
                  <span className="block text-xs text-stone-500">
                    Add each flight separately — families often arrive on
                    different ones.
                  </span>
                </span>
              </label>

              {travelRequired && (
                <div className="space-y-3">
                  {legs.map((leg, index) => {
                    const knownCity = AIRPORT_CITIES.includes(leg.city);
                    const otherCity = leg.city !== "" && !knownCity;
                    const cityValue = knownCity ? leg.city : otherCity ? OTHER_CITY : "";
                    const airports = knownCity
                      ? AIRPORTS.filter((airport) => airport.city === leg.city)
                      : [];
                    return (
                      <div
                        key={index}
                        className="space-y-3 rounded-xl border border-stone-200 bg-white p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
                            {leg.direction === "arrival" ? "Arrival" : "Departure"}{" "}
                            {index + 1}
                          </span>
                          {legs.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setLegs((current) =>
                                  current.filter((_, i) => i !== index),
                                )
                              }
                              className="text-xs text-stone-400 underline hover:text-red-600"
                            >
                              Remove
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="block text-xs text-stone-500">
                            Direction
                            <select
                              value={leg.direction}
                              onChange={(event) =>
                                updateLeg(index, {
                                  direction: event.target.value as TravelDirection,
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-stone-300 px-2 py-2 text-sm"
                            >
                              <option value="arrival">Arriving</option>
                              <option value="departure">Departing</option>
                            </select>
                          </label>
                          <label className="block text-xs text-stone-500">
                            City
                            <select
                              value={cityValue}
                              onChange={(event) => {
                                const value = event.target.value;
                                if (value === OTHER_CITY) {
                                  updateLeg(index, { city: "", airportCode: "" });
                                } else {
                                  updateLeg(index, {
                                    city: value,
                                    airportCode: "",
                                  });
                                }
                              }}
                              className="mt-1 w-full rounded-lg border border-stone-300 px-2 py-2 text-sm"
                            >
                              <option value="">Choose city</option>
                              {AIRPORT_CITIES.map((city) => (
                                <option key={city} value={city}>
                                  {city}
                                </option>
                              ))}
                              <option value={OTHER_CITY}>Other city</option>
                            </select>
                          </label>
                        </div>

                        {cityValue === OTHER_CITY && (
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block text-xs text-stone-500">
                              City name
                              <input
                                value={leg.city}
                                onChange={(event) =>
                                  updateLeg(index, { city: event.target.value })
                                }
                                placeholder="e.g. Kota"
                                className="mt-1 w-full rounded-lg border border-stone-300 px-2 py-2 text-sm"
                              />
                            </label>
                            <label className="block text-xs text-stone-500">
                              Airport code
                              <input
                                value={leg.airportCode}
                                onChange={(event) =>
                                  updateLeg(index, {
                                    airportCode: event.target.value.toUpperCase(),
                                  })
                                }
                                placeholder="e.g. KTU"
                                maxLength={4}
                                className="mt-1 w-full rounded-lg border border-stone-300 px-2 py-2 text-sm uppercase"
                              />
                            </label>
                          </div>
                        )}

                        {knownCity && (
                          <label className="block text-xs text-stone-500">
                            Airport
                            <select
                              value={leg.airportCode}
                              onChange={(event) =>
                                updateLeg(index, {
                                  airportCode: event.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-stone-300 px-2 py-2 text-sm"
                            >
                              <option value="">Any / not sure</option>
                              {airports.map((airport) => (
                                <option key={airport.code} value={airport.code}>
                                  {airport.code} — {airport.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}

                        <div className="space-y-2">
                          <label className="block text-xs text-stone-500">
                            Date &amp; time
                            <input
                              type="datetime-local"
                              value={leg.at}
                              onChange={(event) =>
                                updateLeg(index, { at: event.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                            />
                          </label>
                          <label className="block text-xs text-stone-500">
                            Flight / train
                            <input
                              value={leg.flightNumber}
                              onChange={(event) =>
                                updateLeg(index, { flightNumber: event.target.value })
                              }
                              placeholder="e.g. AI 806"
                              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="block text-xs text-stone-500">
                            Travellers
                            <input
                              type="number"
                              min={1}
                              max={50}
                              value={leg.travellers}
                              onChange={(event) =>
                                updateLeg(index, {
                                  travellers: Number(event.target.value) || 1,
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-stone-300 px-2 py-2 text-sm"
                            />
                          </label>
                          <div className="flex items-end gap-3 pb-2 text-sm">
                            <label className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={leg.pickup}
                                onChange={(event) =>
                                  updateLeg(index, { pickup: event.target.checked })
                                }
                                className="h-4 w-4 accent-[#8a1c2b]"
                              />
                              Pickup
                            </label>
                            <label className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={leg.drop}
                                onChange={(event) =>
                                  updateLeg(index, { drop: event.target.checked })
                                }
                                className="h-4 w-4 accent-[#8a1c2b]"
                              />
                              Drop
                            </label>
                          </div>
                        </div>

                        <label className="block text-xs text-stone-500">
                          Ticket (optional)
                          <input
                            type="file"
                            name={`legTicket_${index}`}
                            accept="image/*,application/pdf"
                            className="mt-1 block w-full text-xs text-stone-500 file:mr-2 file:rounded-md file:border-0 file:bg-amber-100 file:px-2 file:py-1 file:text-xs file:text-[#8a1c2b]"
                          />
                        </label>
                        {leg.ticketUrl && (
                          <p className="text-xs text-stone-500">
                            A ticket is already saved.{" "}
                            <a
                              href={leg.ticketUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#8a1c2b] underline"
                            >
                              View it
                            </a>{" "}
                            or upload a new one to replace it.
                          </p>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      setLegs((current) => [
                        ...current,
                        {
                          ...emptyLeg(),
                          travellers: current[0]?.travellers ?? 1,
                        },
                      ])
                    }
                    className="w-full rounded-xl border border-dashed border-[#8a1c2b]/40 px-4 py-3 text-sm font-medium text-[#8a1c2b] hover:bg-amber-50"
                  >
                    + Add another flight
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-stone-600">
              Thank you for letting us know. Leave a note below if you&apos;d like.
            </p>
          )}

          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
              Message for the hosts (optional)
            </span>
            <textarea
              name="message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Wishes, dietary notes, anything we should know…"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
        </div>
      )}

      <div className="flex items-center gap-3 pt-1">
        {currentIndex > 0 && (
          <button
            type="button"
            onClick={goBack}
            className="rounded-full border border-stone-300 px-5 py-2.5 text-sm font-medium text-stone-600 hover:bg-stone-50"
          >
            Back
          </button>
        )}
        {currentIndex < totalSteps - 1 ? (
          <button
            key="continue"
            type="button"
            onClick={goNext}
            className="flex-1 rounded-full bg-[#8a1c2b] px-5 py-2.5 text-sm font-semibold text-amber-50 hover:bg-[#721723]"
          >
            Continue
          </button>
        ) : (
          <button
            key="submit"
            type="submit"
            disabled={pending}
            className="flex-1 rounded-full bg-[#8a1c2b] px-5 py-2.5 text-sm font-semibold text-amber-50 hover:bg-[#721723] disabled:opacity-60"
          >
            {pending ? "Sending…" : "Confirm RSVP"}
          </button>
        )}
      </div>
    </form>
  );
}
