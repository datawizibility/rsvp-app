# Independent QC & Technical Audit Report — RSVP App

**Audit Date:** 2026-12-01  
**Auditor Role:** Independent Senior Product Architect, Principal Software Engineer, QA Lead, Cybersecurity Auditor, Database Architect & DevOps Engineer  
**Target Repository:** `RSVP_App` (`branch: feat/mvp`, commit `9338e64`)  
**Audit Method:** Full codebase inspection (frontend, backend, services, schema, migrations, validation, config, tests) + live execution of ESLint, TypeScript (`tsc --noEmit`), Vitest (89 tests), Next.js production build, Playwright E2E (2 tests), and `npm audit`. No source code or production data was modified during this audit.

---

## A. Executive Summary

- **Overall Product Quality:** Moderate-to-Good foundation with a clean service-layer architecture, strong multi-tenant isolation in `lib/services/*`, and working core happy paths. However, several recently added V2 features are incomplete or disconnected from the UI, and multiple security, data-integrity, and UX defects block production release.
- **Current Development Maturity:** Late-stage MVP / Early V2. Core flows (auth, event creation, guest CRUD, CSV import/export, invitation editor, public invitation + RSVP, WhatsApp queue) work end-to-end, while several edge cases, V2 UI integrations, and production hardening measures remain unfinished.
- **Production Readiness:** **NOT READY** — Major security, functional, and UX defects exist (detailed in Sections C, D, and H).
- **Major Concerns:**
  1. **Security (Critical/High):** `next@16.3.6` has critical/high advisories (`npm audit --omit=dev` reports 12 vulnerabilities: 1 critical, 11 high); file upload endpoints accept `image/svg+xml` without magic-byte checks (Stored XSS risk); production invite/export links hardcode `http://` instead of `https://`; CSV export is vulnerable to formula injection; auth endpoints lack rate limiting.
  2. **Broken/Incomplete V2 Features (High):** Custom RSVP question answers are collected and stored in `RsvpAnswer` but **never displayed** to the organiser in the UI or CSV export; 4 of 13 invitation section toggles (`accommodation`, `travel`, `giftRegistry`, `agenda`) are dead checkboxes; CSV `City` column is mapped in the wizard but silently dropped on import; `Event` details cannot be edited or deleted from the UI.
  3. **State & Lifecycle Mismatch (High):** `Event.status` and `Invitation.published` are tracked independently and checked inconsistently; guests can submit RSVPs on draft/unpublished/archived events via `/rsvp`.
  4. **UI/UX & Accessibility (High/Medium):** OS dark mode (`prefers-color-scheme: dark`) sets `body` background to `#0a0a0a` while components hardcode `text-slate-900`, causing unreadable dark-on-dark text; mobile dashboard (`< 640px`) hides the sidebar with no fallback navigation menu.

---

## B. Module-wise QC Matrix

| Module | Test Performed | Result | Severity | Evidence |
|---|---|---|---|---|
| **Auth & Session** | Code review + Playwright sign-in + Vitest | Partial Pass | HIGH | `app/(auth)/actions.ts`, `lib/auth.ts`: login/signup work, but no rate limiting and email enumeration on signup. |
| **Tenant Isolation** | Vitest `tenant-isolation.test.ts` (9 tests) + code review | Pass | — | 9/9 tests passed; `getEventForUser` enforced across `lib/services/*`. |
| **Event Management** | Code review + Playwright dashboard + `tsc` | Partial Pass | MEDIUM | `lib/services/events.ts`: `createEvent` works, but `updateEvent` & `deleteEvent` have no UI/actions; `createEvent` loads all slugs into memory. |
| **Functions** | Code review + Vitest | Partial Pass | MEDIUM | `app/(dashboard)/events/[eventId]/functions/page.tsx`: CRUD works, but Delete has no confirmation dialog. |
| **Guests & Contacts** | Code review + Vitest `guest-edit.test.ts` | Partial Pass | MEDIUM | `lib/services/contacts.ts`: `upsertContact` overwrites workspace contact name across events; no pagination. |
| **CSV Import** | Code review + Vitest `import.test.ts` (5 tests) | Fail | HIGH | `lib/services/import/analyze.ts` & `app/(dashboard)/events/[eventId]/guests/import/actions.ts`: `city` field is silently dropped; sequential DB writes per row. |
| **CSV Export** | Code review + Vitest `guest-csv.test.ts` (6 tests) | Partial Pass | MEDIUM | `lib/services/export/guestCsv.ts`: works, but no CSV formula-injection neutralization and omits custom question answers; hardcodes `http://`. |
| **Invitation Editor & Templates** | Code review + `next build` | Fail | HIGH | `InvitationEditor.tsx`, `RoyalTemplate.tsx`, `MinimalTemplate.tsx`: 4 section toggles (`accommodation`, `travel`, `giftRegistry`, `agenda`) do nothing; `http://` hardcoded; `Invitation.published` vs `Event.status` desync. |
| **Public Invitation & RSVP** | Playwright E2E + code review | Partial Pass | HIGH | `app/e/[eventSlug]/[guestToken]/rsvp/actions.ts` & `lib/services/rsvp.ts`: E2E RSVP passes, but `RsvpPage` accepts RSVPs on unpublished/archived events; `questionId` not validated against `eventId`; stale travel fields on status change. |
| **Custom RSVP Questions** | Code review + Vitest `questions.test.ts` (4 tests) | Fail | HIGH | `app/(dashboard)/events/[eventId]/guests/[guestId]/page.tsx`: answers are stored in DB but never rendered in UI or exported in CSV. |
| **Guest Gallery** | Code review + Vitest `gallery.test.ts` (8 tests) | Partial Pass | HIGH | `lib/services/gallery.ts`: SVG accepted via `image/*`; `deleteGalleryItem` orphans files on disk/Blob; `published` check mismatch with `PublicInvitationPage`. |
| **File Upload API** | Code review | Fail | HIGH | `app/api/upload/route.ts`: accepts `image/svg+xml` without magic-byte verification (Stored XSS risk). |
| **WhatsApp Bulk Sender** | Code review + Vitest `messaging.test.ts`, `send-tracking.test.ts` | Partial Pass | MEDIUM | `app/(dashboard)/events/[eventId]/guests/send/actions.ts`: hardcodes `http://` in generated links; `listRecipients` loads all guests in memory. |
| **Dashboard & Metrics** | Code review + Vitest `metrics.test.ts` (5 tests) | Partial Pass | LOW | `lib/services/metrics.ts`: `tentativeGuests`/`tentativePeople` per-function logic is unreachable dead code. |
| **UI/UX & Layout** | Code review + `globals.css` + `layout.tsx` | Fail | HIGH | `app/globals.css` breaks contrast in OS dark mode; `app/(dashboard)/layout.tsx` has no mobile nav; `Field` `<label>` lacks `htmlFor`. |
| **Build, Lint & Tests** | `npm run lint`, `tsc --noEmit`, `npm test`, `npm run build`, `npm run test:e2e`, `npm audit` | Partial Pass | CRITICAL | Lint (0), `tsc` (0), Vitest (89/89), Build (pass), E2E (2/2) all pass; `npm audit --omit=dev` fails with 12 vulnerabilities (1 critical, 11 high). |

---

## C. Defect Register

### DEF-001: Vulnerable Dependencies (`next@16.3.6` Critical/High Advisories)
- **Module:** Dependencies / Infrastructure
- **Description:** `npm audit --omit=dev` reports 12 vulnerabilities (1 critical, 11 high) in production dependencies, including `next@16.3.6` (multiple advisories: Server Actions DoS, Image Optimization RCE with SVG, cache poisoning, SSRF), `undici`, `zod`, `sharp`, `prisma`/`deepmerge-ts`/`effect`.
- **Steps to reproduce:** Run `npm audit --omit=dev` in project root.
- **Expected result:** Zero critical/high unpatched vulnerabilities in production dependencies.
- **Actual result:** Exit code 1; 12 vulnerabilities reported (1 critical, 11 high).
- **Root cause:** Pinned/outdated package versions in `package.json` / `package-lock.json`.
- **Severity:** **CRITICAL**
- **Recommended fix:** Upgrade `next` to `>= 16.4.6` (or latest patched 16.x), run `npm audit fix` for `undici`, `sharp`, `source-map-js`, and evaluate `zod` / `@vercel/blob` / `prisma` upgrades. Re-run full test suite and build.
- **Evidence:** `package.json` (`"next": "16.3.6"`), `npm audit --omit=dev` output.

### DEF-002: Stored XSS Risk via Unvalidated SVG File Uploads
- **Module:** Media Upload / Guest Gallery / RSVP Ticket Upload
- **Description:** All three upload handlers check only the client-supplied `file.type.startsWith("image/")` without rejecting `image/svg+xml` or verifying file magic bytes. An authenticated organiser (or an unauthenticated guest with a valid `guestToken` on a published event) can upload a malicious `.svg` containing `<script>` tags to `public/uploads/<uuid>.svg` (or Vercel Blob), which executes JavaScript if opened directly on the same origin.
- **Steps to reproduce:**
  1. Upload a `.svg` file with `Content-Type: image/svg+xml` containing `<svg onload="alert(1)">` via `POST /api/upload`, `uploadGuestPhotoAction`, or `submitRsvpAction` (`ticket`).
  2. Navigate directly to the returned `/uploads/<uuid>.svg` URL.
- **Expected result:** Only raster image formats (JPEG, PNG, WebP, GIF) and PDFs (for tickets) are accepted, verified by magic bytes; SVG is rejected.
- **Actual result:** File is saved with `.svg` extension and served as `image/svg+xml`.
- **Root cause:** Permissive `file.type.startsWith("image/")` check and extension extraction from `file.name` without allowlist or magic-byte inspection.
- **Severity:** **HIGH**
- **Recommended fix:** Enforce an explicit MIME + extension allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, plus `application/pdf` for tickets) and validate magic bytes of the `Buffer` before calling `saveUpload`.
- **Evidence:** `app/api/upload/route.ts:20`, `lib/services/gallery.ts:24`, `app/e/[eventSlug]/[guestToken]/rsvp/actions.ts:76-77`, `lib/storage/media.ts:14-41`.

### DEF-003: Hardcoded `http://` Protocol in Generated Invite, RSVP, and Export Links
- **Module:** Messaging / CSV Export / Guest Links
- **Description:** Six server files construct absolute URLs using `` `http://${host}` `` instead of reading `x-forwarded-proto` (or `https` in production). In production (Vercel/HTTPS), all WhatsApp invite links, CSV export links, and RSVP links are generated with `http://`.
- **Steps to reproduce:** Deploy behind HTTPS reverse proxy (e.g. Vercel) and open `/events/[eventId]/guests`, `/events/[eventId]/guests/send`, `/events/[eventId]/guests/export`, or `/e/[slug]/[token]`.
- **Expected result:** Generated URLs use `https://` when `x-forwarded-proto` is `https` (or in production).
- **Actual result:** Generated URLs always use `http://`.
- **Root cause:** Missing shared `getOrigin()` helper reading `x-forwarded-proto` header.
- **Severity:** **HIGH**
- **Recommended fix:** Create a shared helper `getRequestOrigin()` in `lib/utils/origin.ts` using `(await headers()).get("x-forwarded-proto") ?? "http"` and replace all 6 occurrences.
- **Evidence:** `app/(dashboard)/events/[eventId]/guests/export/route.ts:31-32`, `app/(dashboard)/events/[eventId]/guests/send/actions.ts:75-76`, `app/(dashboard)/events/[eventId]/guests/send/page.tsx:24-25`, `app/(dashboard)/events/[eventId]/guests/page.tsx:44-45`, `app/(dashboard)/events/[eventId]/guests/[guestId]/page.tsx:27-28`, `app/(dashboard)/events/[eventId]/invitation/page.tsx:21-22`, `app/e/[eventSlug]/[guestToken]/page.tsx:56-57`.

### DEF-004: Custom RSVP Question Answers Never Displayed or Exported
- **Module:** Custom RSVP Questions / Guest Detail / CSV Export
- **Description:** Organisers can create custom RSVP questions (`EventQuestion`), and guests can answer them on `/rsvp` (stored in `RsvpAnswer`). `getEventGuestDetail` even fetches `answers: true`, but `GuestDetailPage` never renders `guest.rsvp.answers` and `buildGuestCsv` never exports them.
- **Steps to reproduce:**
  1. Create a custom question on `/events/[eventId]/questions`.
  2. Submit an RSVP as a guest answering that question.
  3. Open `/events/[eventId]/guests/[guestId]` or download CSV from `/events/[eventId]/guests/export`.
- **Expected result:** The guest's answers are visible on the Guest Detail page and included in the CSV export.
- **Actual result:** Answers are invisible in the organiser UI and omitted from CSV export.
- **Root cause:** Rendering and export logic were not updated when `EventQuestion` / `RsvpAnswer` was implemented.
- **Severity:** **HIGH**
- **Recommended fix:** Render `guest.rsvp.answers` (mapped by `event.questions`) on `GuestDetailPage` and include question columns in `export/route.ts` + `buildGuestCsv`.
- **Evidence:** `app/(dashboard)/events/[eventId]/guests/[guestId]/page.tsx:166-193`, `lib/services/export/guestCsv.ts:31-58`, `lib/services/eventGuests.ts:81`.

### DEF-005: Four Invitation Section Toggles Are Non-Functional Dead Controls
- **Module:** Invitation Editor & Templates
- **Description:** `InvitationEditor` and `invitationSchema` expose 13 section checkboxes (`accommodation`, `travel`, `giftRegistry`, `agenda`, etc.), but `RoyalTemplate` and `MinimalTemplate` never reference `sections.accommodation`, `sections.travel`, `sections.giftRegistry`, or `sections.agenda`.
- **Steps to reproduce:** Toggle `Accommodation`, `Travel`, `Gift registry`, or `Agenda` in `/events/[eventId]/invitation` and observe the live preview or public invitation.
- **Expected result:** Either the sections render corresponding content/blocks, or unimplemented toggles are not exposed in the UI.
- **Actual result:** Toggling these 4 checkboxes has zero visual or functional effect.
- **Root cause:** Section keys were defined in schema/editor without template implementations or content fields.
- **Severity:** **HIGH**
- **Recommended fix:** Either implement content fields and template blocks for those 4 sections, or remove the unimplemented toggles from `InvitationEditor` until built.
- **Evidence:** `app/(dashboard)/events/[eventId]/invitation/InvitationEditor.tsx:17-31`, `components/invitation-templates/RoyalTemplate.tsx`, `components/invitation-templates/MinimalTemplate.tsx`.

### DEF-006: `Event.status` vs `Invitation.published` Desync & Unpublished RSVP Bypass
- **Module:** Public Invitation & RSVP Lifecycle
- **Description:**
  1. `PublicInvitationPage` only checks `if (invitation && !invitation.published)`. If `invitation` is `null` (event is `draft`, invitation never opened), the page renders anyway.
  2. If an organiser sets `Event.status` to `published` on Event Overview without clicking "Save & publish" in Invitation Editor, `invitation.published` stays `false` (blocking guests). Conversely, setting `Event.status` to `draft`/`archived` leaves `invitation.published = true`, so `PublicInvitationPage` stays live and shows the guest photo upload form, which then fails on submit because `addGuestGalleryItem` checks `event.status !== "published"`.
  3. `RsvpPage` and `submitRsvpAction` do not check `invitation.published` or `event.status` at all — anyone with a token can submit RSVPs for draft/archived events.
- **Steps to reproduce:** Create a new event (status `draft`), add a guest, and visit `/e/<slug>/<token>` and `/e/<slug>/<token>/rsvp`.
- **Expected result:** Draft/archived/unpublished events block public invitation viewing, gallery uploads, and RSVP submissions consistently.
- **Actual result:** Both `/e/<slug>/<token>` (when `invitation` is `null`) and `/e/<slug>/<token>/rsvp` render and accept submissions.
- **Root cause:** Split publication state between `Event.status` and `Invitation.published` with inconsistent guards across pages/services.
- **Severity:** **HIGH**
- **Recommended fix:** Enforce a single source of truth (require `event.status === "published"` AND `invitation?.published === true`, or unify them) across `PublicInvitationPage`, `RsvpPage`, `submitRsvpAction`, and `addGuestGalleryItem`.
- **Evidence:** `app/e/[eventSlug]/[guestToken]/page.tsx:91-108`, `app/e/[eventSlug]/[guestToken]/rsvp/page.tsx:9-17`, `app/e/[eventSlug]/[guestToken]/rsvp/actions.ts:28-37`, `lib/services/gallery.ts:21-23`.

### DEF-007: `City` Column Silently Dropped During CSV Import
- **Module:** Guest CSV Import
- **Description:** `template/route.ts` includes `City`, `map.ts` includes `city` in `CanonicalField`, and `ImportWizard.tsx` displays a `City` mapping dropdown. However, `ImportRow` and `analyzeImport` in `lib/services/import/analyze.ts` never extract `city`, and `commitImportAction` never passes `city` to `addEventGuest`.
- **Steps to reproduce:** Download the import template, fill in `City`, upload and import via `/events/[eventId]/guests/import`, then inspect the imported guest's `City` field on `/events/[eventId]/guests/[guestId]`.
- **Expected result:** `City` is saved to `Contact.city`.
- **Actual result:** `Contact.city` is always `null` for imported guests.
- **Root cause:** `city` was omitted from `ImportRow`, `analyzeImport`, and `commitImportAction`.
- **Severity:** **HIGH**
- **Recommended fix:** Add `city: string | null` to `ImportRow`, populate `get(row, "city") || null` in `analyzeImport`, and pass `city: row.city` in `commitImportAction`.
- **Evidence:** `lib/services/import/analyze.ts:4-16, 53-65`, `app/(dashboard)/events/[eventId]/guests/import/actions.ts:55-61`, `lib/services/import/map.ts:10`.

### DEF-008: OS Dark Mode Renders Unreadable Dark-on-Dark Text
- **Module:** Global CSS / UI & UX
- **Description:** `app/globals.css` defines `@media (prefers-color-scheme: dark)` setting `--background: #0a0a0a`, while `DashboardLayout`, `SignInPage`, `SignUpPage`, `RsvpPage`, and `MetricCard` do not set a light background on `body`/wrappers and hardcode dark text (`text-slate-900`, `text-slate-500`). On any device with OS dark mode enabled, headings and links outside `<Card>` become dark-slate on `#0a0a0a` black.
- **Steps to reproduce:** Enable OS/browser `prefers-color-scheme: dark` and open `/signin`, `/dashboard`, or `/events/[eventId]`.
- **Expected result:** Either full dark-mode support or a consistent light theme (`bg-slate-50 text-slate-900`).
- **Actual result:** Dark text on near-black background.
- **Root cause:** Default Next.js starter `globals.css` dark media query left in place alongside light-only Tailwind classes.
- **Severity:** **HIGH**
- **Recommended fix:** Remove the `prefers-color-scheme: dark` override in `app/globals.css` (or set explicit `bg-slate-50 text-slate-900` on `body`) unless full dark mode is implemented.
- **Evidence:** `app/globals.css:15-25`, `app/(dashboard)/layout.tsx:16`.

### DEF-009: No Mobile Navigation in Dashboard Layout
- **Module:** Dashboard Layout / Responsive UX
- **Description:** `DashboardLayout` uses `hidden w-48 shrink-0 sm:block` on the `<aside>` navigation sidebar and provides no mobile header, hamburger menu, or sign-out button below `640px`. Mobile organisers cannot navigate to Dashboard, New Event, or Sign Out.
- **Steps to reproduce:** Open `/dashboard` or `/events/new` at a 375px mobile viewport.
- **Expected result:** Accessible mobile navigation bar/drawer with links to Dashboard, New Event, and Sign Out.
- **Actual result:** Sidebar disappears completely with no replacement controls.
- **Root cause:** Responsive mobile header was omitted from `DashboardLayout`.
- **Severity:** **HIGH**
- **Recommended fix:** Add a mobile top bar (`sm:hidden`) in `app/(dashboard)/layout.tsx` with links to Dashboard, New event, and Sign out.
- **Evidence:** `app/(dashboard)/layout.tsx:17-39`.

### DEF-010: Unvalidated `questionId` in `applyRsvp` Allows Cross-Event Answer Injection / 500 Errors
- **Module:** RSVP Submission / Backend Data Integrity
- **Description:** `applyRsvp` (`lib/services/rsvp.ts`) inserts `input.answers` into `rsvpAnswer` without verifying that each `questionId` belongs to `eventId`. A crafted request with a `questionId` from another event links the answer across events; a non-existent `questionId` triggers an unhandled Prisma FK error (HTTP 500).
- **Steps to reproduce:** Submit `POST` to `submitRsvpAction` with a `q_<otherEventQuestionId>` field.
- **Expected result:** Only `questionId`s belonging to `eventId` are accepted; unknown IDs are ignored or rejected cleanly.
- **Actual result:** Cross-event `RsvpAnswer` row created or unhandled Prisma `P2003` exception thrown.
- **Root cause:** Missing `EventQuestion` ownership check against `eventId` in `applyRsvp`.
- **Severity:** **MEDIUM**
- **Recommended fix:** Query `prisma.eventQuestion.findMany({ where: { eventId }, select: { id: true } })` in `applyRsvp` and filter `input.answers` to valid question IDs for that event.
- **Evidence:** `lib/services/rsvp.ts:152-162`.

### DEF-011: CSV Export Vulnerable to Formula Injection
- **Module:** Guest CSV Export
- **Description:** `buildGuestCsv` escapes commas/quotes/newlines in `esc()`, but does not neutralize cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r`. A guest name, organisation, or travel note starting with `=cmd|...` will execute as a formula when opened in Excel/Google Sheets.
- **Steps to reproduce:** Add a guest with name `=1+1` or travel note `=HYPERLINK(...)`, export CSV, and open in Excel.
- **Expected result:** Formula-triggering prefixes are neutralized (e.g. prefixed with `'`).
- **Actual result:** Raw formula string is written to the CSV cell.
- **Root cause:** `esc()` only checks `/[",\n\r]/`.
- **Severity:** **MEDIUM**
- **Recommended fix:** Prefix string values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a leading single quote `'` inside `esc()` (keeping `asText` for `mobile` if desired, or using `'${mobile}`).
- **Evidence:** `lib/services/export/guestCsv.ts:59-64`.

### DEF-012: Missing Rate Limiting on Auth & Unbounded In-Memory Rate Limiter on Public Actions
- **Module:** Security / Auth & Public Endpoints
- **Description:** `signInAction` and `signUpAction` have no rate limiting (allowing brute-force password guessing and email enumeration via `"That email is already registered."`). Meanwhile, `submitRsvpAction` and `uploadGuestPhotoAction` use an in-memory `Map` (`buckets`) that is ineffective across serverless instances (Vercel) and never evicts expired entries (memory leak).
- **Steps to reproduce:** Send repeated requests to `/signin` or `submitRsvpAction`.
- **Expected result:** Shared/persistent rate limiting (e.g. Upstash Redis / DB) or at minimum bounded LRU/TTL cleanup, plus rate limiting on auth.
- **Actual result:** No rate limiting on auth; unbounded in-memory `Map` on public actions.
- **Root cause:** Prototype in-memory bucket implementation.
- **Severity:** **MEDIUM**
- **Recommended fix:** Add rate limiting on `signInAction` / `signUpAction`, and replace in-memory `Map` with a bounded/evicting store or Redis-backed rate limiter for production.
- **Evidence:** `app/(auth)/actions.ts:12-68`, `app/e/[eventSlug]/[guestToken]/rsvp/actions.ts:14-26`, `lib/actions/gallery.ts:8-20`.

### DEF-013: Stale Travel/Accommodation Fields When Changing RSVP from `yes` to `no`/`maybe`
- **Module:** RSVP Business Logic
- **Description:** In `applyRsvp` (`lib/services/rsvp.ts:87-102`), when `status !== "yes"`, `adultCount`, `childCount`, `functions`, and travel date/flight fields are cleared, but `accommodationRequired`, `travelRequired`, and `travelTicketUrl` are NOT cleared.
- **Steps to reproduce:** Submit RSVP as `yes` with accommodation, travel assistance, and a ticket file; re-submit as `no`.
- **Expected result:** Accommodation, travel assistance, and ticket reference are cleared (or explicitly reset) when declining.
- **Actual result:** `accommodationRequired: true`, `travelRequired: true`, and `travelTicketUrl` remain on the declined RSVP record.
- **Root cause:** Omitted fields in the `status !== "yes"` normalization branch.
- **Severity:** **MEDIUM**
- **Recommended fix:** Explicitly set `accommodationRequired: null`, `travelRequired: null`, `travelTicketUrl: null` when `input.status !== "yes"`.
- **Evidence:** `lib/services/rsvp.ts:90-102, 129-131`.

### DEF-014: `upsertContact` Silently Overwrites Workspace Contact Name Across Events
- **Module:** Contacts / Multi-Event CRM
- **Description:** `upsertContact` (`lib/services/contacts.ts:24-30`) updates `name` whenever a contact with the same `mobileNormalized` is added to another event in the same workspace. Adding a guest to Event B with a nickname or typo renames them in Event A.
- **Steps to reproduce:** Add `+919800000001` as `"Rajesh Sharma"` in Event A, then add `+919800000001` as `"Raj"` in Event B.
- **Expected result:** Existing contact name is preserved (or user is prompted/warned), not silently overwritten.
- **Actual result:** Event A now displays `"Raj"`.
- **Root cause:** Unconditional `name: data.name` in `prisma.contact.upsert` `update` clause.
- **Severity:** **MEDIUM**
- **Recommended fix:** Preserve existing `Contact.name` on upsert (or only update blank fields), and let `updateEventGuest` handle intentional edits.
- **Evidence:** `lib/services/contacts.ts:20-31`.

### DEF-015: No UI to Edit Event Details or Delete an Event
- **Module:** Event Management
- **Description:** `updateEvent` and `deleteEvent` exist in `lib/services/events.ts`, but neither has a Server Action or UI form/button. Organisers cannot fix a typo in an event's name, date, city, venue, or contact number, nor delete a test/cancelled event.
- **Steps to reproduce:** Create an event and look for Edit or Delete controls on `/dashboard` or `/events/[eventId]`.
- **Expected result:** Organiser can edit event metadata and delete an event (with confirmation).
- **Actual result:** Only `status` can be changed.
- **Root cause:** UI and actions for `updateEvent`/`deleteEvent` were never built.
- **Severity:** **MEDIUM**
- **Recommended fix:** Add an Event Settings / Edit section (or `/events/[eventId]/settings`) and Delete Event button with confirmation.
- **Evidence:** `lib/services/events.ts:65-88`, `app/(dashboard)/events/[eventId]/page.tsx:58-83`.

### DEF-016: Orphaned Uploaded Files on Gallery Delete & Ticket Replacement
- **Module:** Media Storage / Gallery / RSVP
- **Description:** `deleteGalleryItem` removes the `GalleryItem` database record without deleting the underlying file from `public/uploads` or Vercel Blob. Similarly, replacing a travel ticket or removing an image from `InvitationEditor` leaves the old file orphaned in storage.
- **Steps to reproduce:** Upload a guest photo, then click Delete in `/events/[eventId]/gallery`.
- **Expected result:** Underlying file is removed from storage (or scheduled for cleanup).
- **Actual result:** File remains in `public/uploads/` or Vercel Blob indefinitely.
- **Root cause:** `lib/storage/media.ts` only implements `saveUpload()`, with no `deleteUpload()`.
- **Severity:** **LOW**
- **Recommended fix:** Add `deleteUpload(url)` to `lib/storage/media.ts` (using `unlink` locally and `del` from `@vercel/blob` in production) and invoke it in `deleteGalleryItem`.
- **Evidence:** `lib/services/gallery.ts:102-109`, `lib/storage/media.ts:14-41`.

### DEF-017: Destructive Function Delete Has No Confirmation Prompt
- **Module:** Functions Management
- **Description:** Deleting a function on `/events/[eventId]/functions` immediately submits `deleteFunctionAction` (which cascades and deletes `RsvpAttendance` and `FunctionInvite` rows) without a confirmation prompt, unlike `DeleteGuestButton` and `ConfirmActionButton` on Questions.
- **Steps to reproduce:** Click `Delete` next to a function on `/events/[eventId]/functions`.
- **Expected result:** Confirmation dialog warning about cascading attendance data removal.
- **Actual result:** Immediate deletion on single click.
- **Root cause:** Plain `<form><button>` used instead of `ConfirmActionButton`.
- **Severity:** **LOW**
- **Recommended fix:** Replace the inline form with `<ConfirmActionButton>`.
- **Evidence:** `app/(dashboard)/events/[eventId]/functions/page.tsx:59-63`.

### DEF-018: Form `<Label>` Not Associated with Inputs (`htmlFor` Missing)
- **Module:** UI Components / Accessibility
- **Description:** `Field` in `components/ui/Card.tsx` renders `<Label>{label}</Label>{children}` without `htmlFor` or `id` association. Screen readers cannot announce field labels and clicking labels does not focus inputs.
- **Steps to reproduce:** Inspect DOM on any form (`/signin`, `/events/new`, `/rsvp`) or click a field label.
- **Expected result:** `<label htmlFor={id}>` paired with `<input id={id}>` (or wrapping `<label>`).
- **Actual result:** Unlinked `<label>` sibling.
- **Root cause:** `Field` wrapper does not pass an `id` or wrap the control.
- **Severity:** **LOW**
- **Recommended fix:** Use `useId()` in `Field` or pass `htmlFor` / wrap controls consistently.
- **Evidence:** `components/ui/Card.tsx:30-45`.

### DEF-019: Dead `tentativeGuests` / `tentativePeople` Per-Function Metrics Logic
- **Module:** Dashboard Metrics
- **Description:** `computeEventMetrics` (`lib/services/metrics.ts:71-80`) calculates `tentativeGuests` and `tentativePeople` per function when `status === "maybe"` and `functions` is non-empty. However, `RsvpForm` hides function checkboxes when `status !== "yes"`, and `applyRsvp` forces `functions: []` when `status !== "yes"`. Thus `Maybe` per-function counts are always `0 / 0`.
- **Steps to reproduce:** Submit a `maybe` RSVP; view "Attendance by function" on `/events/[eventId]`.
- **Expected result:** Either allow `maybe` guests to select functions or remove the misleading `Maybe` column from the per-function table.
- **Actual result:** Column always shows `0 / 0`.
- **Root cause:** Business rule mismatch between `metrics.ts` and `rsvp.ts`/`RsvpForm.tsx`.
- **Severity:** **LOW**
- **Recommended fix:** Either allow `maybe` guests to pick tentative functions or remove the dead `Maybe` column.
- **Evidence:** `lib/services/metrics.ts:71-80`, `lib/services/rsvp.ts:87-95`, `app/e/[eventSlug]/[guestToken]/rsvp/RsvpForm.tsx:93`.

---

## D. Security Assessment

### Confirmed Vulnerabilities
1. **Critical/High Dependency CVEs (`DEF-001`):** `next@16.3.6` (1 critical, multiple high advisories), `undici`, `zod`, `sharp`, `prisma`/`deepmerge-ts`.
2. **SVG Stored XSS Upload Vector (`DEF-002`):** `POST /api/upload`, `uploadGuestPhotoAction`, and `submitRsvpAction` allow `image/svg+xml` uploads without magic-byte verification.
3. **Insecure `http://` Link Generation (`DEF-003`):** All invite, RSVP, and CSV export links hardcode `http://`, exposing guest tokens to plaintext transit if not HSTS-redirected.
4. **CSV Formula Injection (`DEF-011`):** User-controlled strings in `guestCsv.ts` are not neutralized against Excel/Sheets formula execution.
5. **Cross-Event `questionId` Injection (`DEF-010`):** `applyRsvp` does not verify `questionId` belongs to `eventId`.

### Potential Risks
1. **No Auth Rate Limiting & Account Enumeration (`DEF-012`):** `signInAction` allows unlimited brute-force attempts; `signUpAction` reveals registered emails.
2. **Ineffective Serverless Rate Limiting (`DEF-012`):** In-memory `Map` in `submitRsvpAction` and `uploadGuestPhotoAction` resets per serverless cold start and grows unboundedly.
3. **Public Disk/Blob Exhaustion:** Unauthenticated guests with a valid `guestToken` can upload up to 4 MB per request with no per-event storage quota and no cleanup on delete (`DEF-016`).
4. **No Security Headers:** `next.config.ts` defines no `CSP`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, or `Referrer-Policy` headers (especially important when serving user uploads from `public/uploads`).

### Positive Security Controls Verified
- **Tenant Isolation:** `getEventForUser(userId, eventId)` is consistently enforced in `lib/services/*` and verified by 9 integration tests in `tests/unit/tenant-isolation.test.ts`.
- **Password Hashing:** `bcryptjs` with cost factor 10 (`app/(auth)/actions.ts:30`).
- **Guest Tokens:** 26-character CSPRNG tokens (~130 bits entropy) via `crypto.randomInt` (`lib/utils/token.ts`).
- **Parameterized Queries:** All DB access goes through Prisma ORM (no raw SQL injection vectors).

---

## E. Performance Assessment

### Measured Results
- **ESLint (`npm run lint`):** Exited 0 (0 errors, 0 warnings).
- **TypeScript (`npx tsc --noEmit`):** Exited 0.
- **Vitest (`npm test`):** 17 test files, 89/89 tests passed in 34.72s.
- **Next.js Production Build (`npm run build`):** Compiled in 9.2s, TypeScript check 31.0s, static page generation 609ms — exited 0.
- **Playwright E2E (`npm run test:e2e`):** 2/2 tests passed in 29.4s (Test 1: 5.8s, Test 2: 8.1s).

### Bottlenecks & Scalability Risks
1. **Sequential CSV Import (`app/(dashboard)/events/[eventId]/guests/import/actions.ts:49-65`):** `commitImportAction` loops `for (const row of rows) { await addEventGuest(...) }`, executing ~5 sequential DB queries per guest. Importing 500+ guests will cause ~2,500 sequential queries and risk Vercel serverless function timeouts (10s–60s).
2. **Full-Table Slug Scan (`lib/services/events.ts:30-33`):** `createEvent` fetches every `Event.slug` in the entire database into a `Set` to check uniqueness instead of querying `where: { slug: { startsWith: base } }`.
3. **In-Memory Recipient Filtering (`lib/services/messaging.ts:71-101`):** `listRecipients` fetches all `EventGuest` + `Contact` + `Group` + `Rsvp` rows for an event and filters in JS; `SendPage` also queries `prisma.eventGuest.findMany` a second time just for `guestToken` (N+1/duplicate query).
4. **No Pagination:** `GuestsPage` and `GalleryPage` load all rows unconditionally; large events (1,000+ guests or 500+ photos) will degrade SSR and client rendering.
5. **Missing Indexes (`prisma/schema.prisma`):** `GalleryItem` lacks `@@index([eventId, approved])` (used by `listApprovedGallery`), and `InvitationMedia` lacks `@@index([invitationId])`.

---

## F. Architecture Assessment

- **Strengths:** Clean monolith with a well-structured `lib/services/*` layer, Zod validation schemas in `lib/validation/schemas.ts`, typed domain errors (`lib/errors.ts`), and universal `Contact` + `EventGuest` CRM model proven adaptable to non-wedding verticals (`investor-schema.test.ts`).
- **Weaknesses & Technical Debt:**
  - **Duplicated URL Origin Logic:** `http://${host}` repeated across 7 files.
  - **Duplicated RSVP Forms & Schemas:** `rsvpSchema` / `manualRsvpSchema` and `RsvpForm` / `ManualRsvpForm` duplicate ~85% of their fields and markup.
  - **Unused Service Exports:** `updateEvent`, `deleteEvent` (`lib/services/events.ts`), and `listContacts` (`lib/services/contacts.ts`) exist without any UI or action callers.
  - **No Centralized Structured Logging or Healthcheck:** Errors in server actions are either swallowed or rethrown without structured logging; no `/api/health` endpoint exists for uptime monitoring.

---

## G. Missing Features

1. **Event Edit & Delete UI:** Service functions exist (`updateEvent`, `deleteEvent`), but no UI or actions are exposed.
2. **Custom Question Answers View & Export:** Collected on `/rsvp`, missing from `GuestDetailPage` and CSV export.
3. **4 Advertised Invitation Sections:** `accommodation`, `travel`, `giftRegistry`, and `agenda` toggles exist in `InvitationEditor` without any data fields or template rendering.
4. **Workspace Contacts CRM View:** `listContacts` exists in `lib/services/contacts.ts`, but there is no `/contacts` page to browse/manage workspace-level contacts across events.
5. **Guest Search & Pagination:** `GuestsPage` only has RSVP status filter pills, no search by name/mobile/group and no pagination.
6. **Observability:** No `/api/health` endpoint or error-tracking integration.

---

## H. Recommended Remediation Plan

### P0 — Must Fix Before Any Further Release
1. **Upgrade `next` (`>= 16.4.6`) & patch production dependencies** (`DEF-001`) via `npm audit fix` / targeted upgrades, then re-run `npm test`, `npm run build`, and `npm run test:e2e`.
2. **Block SVG uploads & add magic-byte validation** (`DEF-002`) in `app/api/upload/route.ts`, `lib/services/gallery.ts`, and `app/e/[eventSlug]/[guestToken]/rsvp/actions.ts`.
3. **Fix `http://` hardcoding** (`DEF-003`) across all 7 files using a shared `getRequestOrigin()` helper respecting `x-forwarded-proto`.

### P1 — Must Fix Before Production Deployment
4. **Display & export custom RSVP question answers** (`DEF-004`) on `GuestDetailPage` and `guestCsv.ts`.
5. **Unify `Event.status` & `Invitation.published` guards** (`DEF-006`) across `PublicInvitationPage`, `RsvpPage`, `submitRsvpAction`, and `addGuestGalleryItem`.
6. **Fix `City` CSV import drop** (`DEF-007`) in `analyze.ts` and `commitImportAction`.
7. **Fix OS dark-mode contrast regression** (`DEF-008`) in `app/globals.css` and **add mobile navigation** (`DEF-009`) in `app/(dashboard)/layout.tsx`.
8. **Neutralize CSV formula injection** (`DEF-011`) in `lib/services/export/guestCsv.ts`.
9. **Validate `questionId` belongs to `eventId` in `applyRsvp`** (`DEF-010`) and clear stale travel/accommodation fields when status != `"yes"` (`DEF-013`).
10. **Add auth rate limiting** (`DEF-012`) and `X-Content-Type-Options: nosniff` / security headers in `next.config.ts`.
11. **Either implement or remove the 4 dead Invitation section toggles** (`DEF-005`).

### P2 — Important Improvements
12. **Optimize `commitImportAction`** (batch DB operations / transaction) and `createEvent` slug lookup (`startsWith` query).
13. **Preserve existing `Contact.name` in `upsertContact`** (`DEF-014`).
14. **Add Event Edit & Delete UI** (`DEF-015`) and **Delete Function confirmation** (`DEF-017`).
15. **Clean up orphaned files on `deleteGalleryItem`** (`DEF-016`) and fix `<Field>` label `htmlFor` accessibility (`DEF-018`).
16. **Add missing DB indexes** (`GalleryItem(eventId, approved)`, `InvitationMedia(invitationId)`) and remove duplicate `eventGuest` query in `SendPage`.

### P3 — Future Enhancements
17. **Expand Playwright E2E coverage** (CSV import, custom questions, gallery moderation, function invites, dark mode, mobile viewport).
18. **Add guest search & pagination** on `GuestsPage`, workspace Contacts page, `/api/health` endpoint, and remove/enable `Maybe` per-function metrics (`DEF-019`).

---

## I. Production Readiness Score

| Category | Max | Score | Basis |
|---|---|---|---|
| **Functional correctness** | 25 | **16** | Core flows & 89 unit tests pass, but custom question answers aren't shown/exported, 4 invitation toggles are dead, CSV import drops `city`, event edit/delete UI missing, and `/rsvp` bypasses draft/unpublished status. |
| **Security** | 20 | **10** | Strong tenant isolation & bcrypt/CSPRNG tokens, but `next@16.3.6` has critical/high CVEs, SVG upload Stored XSS risk, `http://` hardcoding, CSV formula injection, no auth rate limiting, and cross-event `questionId` acceptance. |
| **Data integrity** | 15 | **10** | Solid Prisma schema with cascades & transactions, but unvalidated `questionId` in `applyRsvp`, stale travel/accommodation flags on decline, `upsertContact` overwriting names across events, and orphaned files on delete. |
| **Performance** | 10 | **6** | Fast SSR & clean build, but sequential N×5 DB calls in CSV import, full-table slug scan in `createEvent`, no pagination, and missing composite gallery index. |
| **UI/UX** | 10 | **5** | Clean layout & helpful tours, but OS dark mode breaks text contrast (`globals.css`), mobile sidebar disappears with no nav fallback, `<Field>` labels lack `htmlFor`, and function delete lacks confirmation. |
| **Architecture & maintainability** | 10 | **7** | Clean service layer & Zod validation, with minor debt from duplicated origin URLs, duplicated RSVP forms/schemas, and unused service exports. |
| **Testing & deployment readiness** | 10 | **6** | Lint, `tsc`, 89 Vitest tests, `next build`, and 2 Playwright tests pass, but E2E coverage is thin, `npm audit` fails with 12 advisories, and production `http://` + in-memory rate limits are unsafe. |
| **TOTAL** | **100** | **60** | **Verdict: NOT READY** — Critical/high security advisories, upload XSS vector, `http://` hardcoding, and incomplete V2 features must be resolved before production deployment. |
