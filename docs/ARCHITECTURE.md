# Crewcall: technical documentation

This document covers what Crewcall does, how it is built, why it is built that way, and what is still needed
before production. For installing and running the app, see the [README](../README.md).

**Contents**

1. [Purpose and scope](#1-purpose-and-scope)
2. [System overview](#2-system-overview)
3. [Technology stack](#3-technology-stack)
4. [Repository structure](#4-repository-structure)
5. [Front end](#5-front-end)
6. [Server and API](#6-server-and-api)
7. [Database](#7-database)
8. [Core flows](#8-core-flows)
9. [Matching algorithm](#9-matching-algorithm)
10. [Telegram integration](#10-telegram-integration)
11. [Security and privacy (GDPR)](#11-security-and-privacy-gdpr)
12. [Testing](#12-testing)
13. [Deployment and going live](#13-deployment-and-going-live)
14. [Scaling to thousands of students](#14-scaling-to-thousands-of-students)
15. [Known limitations of the demo](#15-known-limitations-of-the-demo)
16. [Architectural decisions](#16-architectural-decisions)
17. [Future features](#17-future-features)

---

## 1. Purpose and scope

Crewcall replaces the manual staffing loop of an event staffing agency in four steps:

1. find suitable people;
2. message them;
3. collect answers;
4. handle the people who answered too late and the last-minute cancellations.

The planner's work shrinks to "create shift, check suggestions, click invite".

**The loop in one sentence:** a planner creates a shift, Crewcall ranks everyone who fits, invites about twice as
many people as there are open places via Telegram, the first to accept get the places, everyone still waiting is
told "full" automatically, and if a place frees up again it is re-offered to them.

**Status:** this is a proof of concept with real persistence and a real Telegram bot. The seeded data is fictional.
Logins are simulated (see [§11](#11-security-and-privacy-gdpr)).

## 2. System overview

```mermaid
flowchart LR
  P[Planner browser<br/>desktop] -- HTTP / JSON --> S
  St[Student browser<br/>phone] -- HTTP / JSON --> S
  S[Nuxt server<br/>server/api] -- PostgREST, secret key --> DB[(Supabase Postgres<br/>tables + functions)]
  S -- Bot API: send / edit --> T[Telegram]
  T -- updates: polling locally,<br/>webhook in production --> S
  T <--> TA[Student's Telegram app]
```

- **One application:** the Nuxt app contains both the user interface and the API.
- **Browsers never talk to the database.** All reads and writes go through `server/api`, which uses the
  database's secret key.
- **Staff are reached on Telegram.** The server sends and edits messages. Answers come back as button taps
  ("callback queries").
- **Live updates use polling:** open pages ask `/api/live` every 4 seconds for changed invitations and
  requests.

## 3. Technology stack

| Layer | Technology | Version | Why |
|---|---|---|---|
| Framework | Nuxt (Vue 3, Nitro server) | 4.x | one codebase for UI and API; file-based routing; easy to deploy |
| Language | TypeScript | 6.x | shared types between browser, server and tests |
| Styling | Tailwind CSS | 4.x | design tokens from the Stitch designs; no component library needed |
| Database | Supabase (Postgres) | Postgres 17 | managed Postgres with an EU region; auth, realtime and storage available later |
| Messaging | Telegram Bot API | n/a | free, instant buttons, no approval process, widely used by students |
| Maps | OpenStreetMap tiles and routing links | n/a | free, no API key |
| Runtime | Node.js | 22.18+ (tested on 24) | runs `.ts` scripts and checks directly |

There are three runtime dependencies (`nuxt`, `vue`, `vue-router`). There is no UI kit, no state library, no
date library and no ORM. Fewer dependencies mean fewer updates, fewer security advisories and a smaller bundle.

## 4. Repository structure

```
app/
  pages/                 routes (see §5)
  components/            dialogs, team board, status pills, fit explanation, …
  composables/useCrew.ts app state, all reads and writes
  composables/useMe.ts   the student currently using the app (demo login)
  middleware/            planner login guard, ?als= demo login from Telegram links
  plugins/crew.client.ts loads the data before the first render, starts live polling
  layouts/               planner layout (sidebar) and student layout (bottom navigation)
  utils/format.ts        date and number formatting, generated demo contact details
server/
  api/                   one file per route (see §6)
  utils/db.ts            database helper, input validation, row → type mappers
  utils/telegram.ts      Telegram: send, edit, texts, buttons, update handling
  plugins/telegram-polling.ts   long polling in local development
shared/
  types/crewcall.ts      domain types (Student, Shift, Invitation, …)
  utils/match.ts         matching: filters, score, explanations
  utils/labels.ts        German labels for roles, trainings, statuses
  demo/data.ts           generator for the fictional demo data
supabase/
  migrations/            schema and functions, applied in order
  seed.sql               demo data, generated by scripts/seed-sql.ts
scripts/                 seed generator, Telegram webhook registration
tests/                   end-to-end checks (see §12)
```

## 5. Front end

**Rendering.** The app is a single-page application (`ssr: false`). It renders in the browser because it lives
behind a login and has no search-engine needs. This also keeps hosting simple.

**Routes.**

| Planner | Purpose |
|---|---|
| `/login` | demo login, prefilled |
| `/` | dashboard: week's open places, shifts that need attention, add client, create event |
| `/events`, `/events/:id` | event list (filter by city, status, search); event detail with shifts; edit, cancel, delete |
| `/shifts/:id` | staffing: suggestions, manual search, live status of invitations, shift-day team board |
| `/personal` | Personalpool: filters, sorting, profile drawer, deactivated list, GDPR erasure |
| `/kunden` | clients (placeholder, see §17) |

| Student (`/app`) | Purpose |
|---|---|
| `/app/login` | demo login: pick a person |
| `/app` | open invitations, confirmed shifts, cancelled and missed shifts |
| `/app/schichten/:id` | shift details, accept or decline, cancel with a reason, calendar file, route |
| `/app/verfuegbarkeit` | standard week plus single-week changes |
| `/app/profil` | profile, qualification requests, connect Telegram |

**State.** `useCrew()` keeps the shared state in module-level reactive arrays: events, shifts, students,
invitations, clients and so on.

- **Loading:** `crew.client.ts` loads everything once (`GET /api/crew`) before the first page renders, so pages
  can look things up synchronously.
- **Live updates:** `/api/live` is polled every 4 seconds while the tab is visible, and the results are merged
  into the state by id.
- **Writes:** every write calls a server route and merges the returned rows. If a write fails, a "Nicht
  gespeichert" banner shows the database's message.

**Interface.**
- Language: German (`de-AT`).
- Design: tokens from the Stitch designs (colours, type scale, status colours), Material Symbols icons.
- Dialogs use the native `<dialog>` element.
- Accessibility: labelled controls, keyboard support for table rows, `aria-sort` on sortable columns,
  `role="status"` and `role="alert"` for live messages.

## 6. Server and API

All routes are Nitro handlers under `server/api`. Each one does three things:

1. validates its input (`str`, `num`, `list`, `localDateTime` in `server/utils/db.ts`);
2. calls PostgREST or a database function;
3. returns domain objects mapped by `toStudent`, `toShift` and the other mappers.

Database errors become HTTP 400 with the database's message, and network errors become 503. Telegram messages are
sent **after** the response (`event.waitUntil`), so planners never wait for Telegram.

| Method and path | Purpose |
|---|---|
| `GET /api/crew` | everything the app needs on start |
| `GET /api/live` | invitations and qualification requests (polled) |
| `POST /api/events` · `PATCH /api/events/:id` · `DELETE /api/events/:id` | create; edit (a new date moves the shifts, confirmed people are notified); delete (only before any invitation) |
| `POST /api/events/:id/cancel` | cancel with all shifts and a reason; confirmed people are notified |
| `POST /api/shifts` · `PATCH /api/shifts/:id` · `DELETE /api/shifts/:id` | create; edit (role fixed after invitations, places ≥ confirmed, more places → re-offer); delete (only before any invitation) |
| `POST /api/shifts/:id/cancel` | cancel one shift |
| `POST /api/invitations` | invite people (duplicates ignored; refused for cancelled shifts and deactivated people) |
| `POST /api/invitations/respond` | accept or decline (database function, first come, first served) |
| `PATCH /api/invitations/:id` | shift day: on-site status, lateness, or last-minute cancellation (→ re-offer) |
| `POST /api/clients` | client with company address, billing address (if different) and locations |
| `POST /api/students` · `GET/PATCH /api/students/:id` | create a person; read one; availability, Telegram flag |
| `POST /api/students/:id/telegram-link` | one-time link to connect Telegram |
| `POST /api/students/:id/deactivate` · `reactivate` · `erase` | soft delete, undo, GDPR erasure |
| `POST /api/requests` · `POST /api/requests/:id` | qualification request; approve or reject |
| `POST /api/telegram/webhook` | Telegram updates in production (checked with a secret header) |

## 7. Database

Supabase Postgres 17. The schema is defined in `supabase/migrations/` and applied in order with
`npx supabase migration up`, which keeps the data.

### Tables

| Table | Holds |
|---|---|
| `team_members` | planners and team leads (contact person for events) |
| `clients` | client company: type, VAT id (UID, format `ATU` + 8 digits), company address (street, postcode, town), billing address only if different, contact person, source (manual or CRM) |
| `venues` · `client_venues` | locations with coordinates; which client books which locations |
| `students` | staff: name, city, coordinates, roles, trainings, rating, reliability, hours this month, standard week, Telegram chat, deactivated and erased timestamps |
| `student_week_availability` | single-week availability that overrides the standard week |
| `student_client_shifts` · `client_blocks` | experience per client (used in the score); clients that blocked a person |
| `events` | event per client and venue: date, dress code, meeting point, contact, cancellation, demo flag |
| `shifts` | role, start and end (with time zone), places, hourly pay, required trainings, cancellation |
| `invitations` | one per shift and person: status, timestamps, on-site status, lateness, cancellation reason, Telegram message id and shown status |
| `qualification_requests` | a student asks for a role or training; a planner approves or rejects |

**Enums.**
- Cities: `Wien`, `Salzburg`, `Linz`, `Graz`.
- Roles: service, bar, kitchen (`kueche`), reception (`empfang`), logistics (`logistik`).
- Trainings: hygiene, bar, wine (`wein`).
- Invitation status: `invited`, `accepted`, `declined`, `full`, `withdrawn` (cancelled by the student),
  `cancelled` (cancelled by the agency).

**Constraints in the database, not only in the app.**
- one invitation per shift and person;
- rating 0–5 and reliability 0–1;
- VAT id format, postcode format;
- the billing address must be complete if it differs from the company address;
- one Telegram chat per person.

### Functions (the critical business rules)

Every rule where two people could act at the same moment runs as a Postgres function that **locks the shift
row** first. Answers to the same shift are therefore processed strictly one after another. Two people tapping
"accept" for the last place at the same millisecond get exactly one `accepted` and one `full`; the tests
check this.

| Function | Guarantees |
|---|---|
| `respond_invitation` | accepts while places are free, otherwise `full`; when the shift fills up, all still-waiting invitations become `full`; changing your mind (declined → accepted) works while places are free; no effect on cancelled shifts or deactivated people |
| `cancel_shift` / `cancel_event` | marks the shift or event cancelled with a reason; open and confirmed invitations become `cancelled`; returns who was affected, for the notifications |
| `move_event` | moves an event and its shifts to a new date and keeps the Vienna wall-clock time across summer/winter time changes |
| `reoffer_places` | if places are free, every `full` invitation becomes `invited` again (first come, first served) |
| `deactivate_student` | soft delete; cancels invitations for shifts that haven't started, which frees those places |
| `erase_student` | GDPR erasure of a deactivated person (see [§11](#11-security-and-privacy-gdpr)) |
| `decide_request` | approves or rejects a qualification request and updates the person's roles or trainings |

Only the server's role may run these functions; they are revoked from `public`, `anon` and `authenticated`.

### Time and time zones

Start and end times are stored as `timestamptz`. The API accepts and returns local Vienna time
(`2027-04-02T18:00`). The server appends `Europe/Vienna` on input and converts back on output, so a shift at
18:00 stays at 18:00 when summer time starts or ends.

### Row-level security

RLS is enabled on every table with **no policies**. Without the secret key, nobody can read or write anything.
The server uses the secret key. Real logins will add policies per role (see [§13](#13-deployment-and-going-live)).

### Seed data

`scripts/seed-sql.ts` generates `supabase/seed.sql`: 200 fictional students, 8 clients, events in the coming
days marked `demo = true`. A fixed random seed gives the same people on every run; event dates are relative to
today, so the demo always looks current. `npm run db:seed` regenerates
the file and **resets** the database. Use it only on an empty or throwaway database.

## 8. Core flows

### Staffing a shift

1. The planner creates an event (client, venue, date, dress code, meeting point, contact) and its shifts (role,
   time, places, pay, trainings).
2. `/shifts/:id` shows the suggestions (see [§9](#9-matching-algorithm)). The best people who have Telegram
   connected are preselected: **2× the open places**.
3. **Einladen** creates the invitations, and the server sends a Telegram message with **Annehmen / Ablehnen**
   buttons to each person.
4. The first to accept get the places (`respond_invitation`). When the shift is full, everyone still waiting
   becomes `full`, and their message is edited to "voll besetzt".
5. The planner watches the live status (polling every 4 s).

**Why 2×:** not everyone answers in time. Inviting twice the open places fills shifts fast without spamming the
whole pool. Students who miss out are told immediately, so nobody waits for nothing.

### Changing your mind and "Platz frei geworden"

- **Declined, then changed their mind:** the student can still accept while places are free ("Doch annehmen").
- **A confirmed person cancels** (in the app, or recorded by the planner on the shift-day board), **is
  deactivated**, or **the planner adds places:** `reoffer_places` turns every `full` invitation back into
  `invited`.
- Those people get a **new** Telegram message, "🔔 Platz frei geworden!", with answer buttons. It is a new
  message on purpose: editing an old message doesn't notify the phone.
- The first to accept gets the place, and the rest go back to `full`.

### Editing and cancelling

- **Editing an event or shift:**
  - Confirmed people get a "✏️ Änderung bei deiner Schicht" message listing old and new values (date, venue,
    meeting point, dress code, contact, time, pay).
  - A new date moves all shifts along.
  - The role is fixed once invitations exist.
  - Places can't go below the number of confirmed people.
- **Cancelling** requires a reason:
  - Confirmed people get "❗ Schicht abgesagt" with the reason.
  - Open invitations lose their buttons.
  - Late taps change nothing.
- **Deleting** is allowed only while nobody has been invited. After that it's "cancel", because people already
  know about the shift.

### Shift day

The team board shows each confirmed person's status (on the way, late with minutes, arrived, working) with
phone and profile links. A last-minute cancellation is recorded with a reason. It frees the place, triggers the
re-offer, and shows **Ersatz finden**, which leads back to the suggestions.

### Staff lifecycle

- **Create:** a planner adds a person, who then connects Telegram from their profile.
- **Qualification requests:** a student asks for a new role or training, and a planner approves or rejects it
  in the Personalpool.
- **Deactivate:** the person is no longer suggested, invitable or listed. Upcoming invitations are cancelled,
  and confirmed people are told by Telegram. This can be undone.
- **GDPR erasure:** only for deactivated people, and the planner must type the name to confirm (see
  [§11](#11-security-and-privacy-gdpr)).

## 9. Matching algorithm

The matching is in `shared/utils/match.ts`. The same code runs in the browser for the planner and in the
checks, and it is plain rules: no AI.

**Step 1: hard filters.** A person is excluded if any of these fail:

| Rule | Check |
|---|---|
| Role | the shift's role is among the person's approved roles |
| Training | has every training the shift requires |
| Availability | the shift's weekday and time of day (morning, afternoon, evening, night) is in the person's week (single-week entry first, otherwise standard week) |
| Overlap | not confirmed for another shift at the same time |
| Client | not blocked by this client |
| Distance | at most 50 km from the venue |

**Step 2: score from 0 to 100.**

| Part | Points | Rule |
|---|---|---|
| Distance | up to 30 | 30 minus 1 per km |
| Experience with this client | up to 20 | 4 per earlier shift there, up to 5 shifts |
| Rating | up to 20 | rating / 5 × 20 |
| Reliability | up to 15 | share of shifts worked as agreed × 15 |
| Fair distribution | up to 15 | 15 minus 1 per 8 hours worked this month |

**Explainability.** Clicking a person shows every rule with its outcome and the score parts with their points
(`explainFit`). Planners can see exactly why someone is suggested or not.

**Why rule-based:** it's predictable, explainable, free to run, and identical for the same input. The weights
are constants and could be made configurable per agency.

## 10. Telegram integration

Telegram code lives in `server/utils/telegram.ts`, `server/plugins/telegram-polling.ts` and
`server/api/telegram/webhook.post.ts`.

**Connecting a person's chat.**
1. In the profile, "Telegram verbinden" creates a one-time token, valid for 1 hour, and opens
   `t.me/<bot>?start=<token>`.
2. Telegram sends `/start <token>` to the bot. The server stores the chat id with the person and deletes the
   token. A chat belongs to one person only.

**Receiving updates.**
- **Locally:** when a bot token is set and no webhook secret, the server uses long polling (`getUpdates`). No
  public URL is needed.
- **In production:** the server uses a webhook. `scripts/telegram-webhook.ts` registers it, and Telegram sends
  each update with a secret header that the server checks.

**Message lifecycle.**

| Event | Telegram action |
|---|---|
| Invitation | new message: shift details, Annehmen / Ablehnen buttons, links to details and profile |
| Answer, "full", cancellation of an open invitation | **edit** of that message (status line, buttons removed) |
| Shift changed or cancelled while confirmed | **new** message (edits don't notify) |
| Place freed | **new** message "Platz frei geworden" with buttons |
| Button tap | checked against the invitation's own chat, then `respond_invitation`, then messages updated |

**Details.**
- **Links** open the student app logged in as that person (`?als=<id>`, demo login). Telegram only allows
  `https` links on buttons, so a local `http` address becomes a text link.
- **Rate:** messages go out sequentially at about 25 per second (Telegram's limit is about 30 per second
  per bot).
- **Blocked bot:** if someone blocks the bot (HTTP 403), their chat is unlinked automatically.
- **Demo events:** on events marked `demo`, people **without** a real Telegram chat answer by simulation, so
  the demo plays out by itself. Real chats always answer themselves.

## 11. Security and privacy (GDPR)

### Current state (demo)

| Area | Now | Before production |
|---|---|---|
| Planner login | demo login (flag in the browser) | Supabase Auth (e-mail + password or SSO), roles per planner |
| Student login | pick a person, or the `?als=<id>` link | Telegram Login or magic link; signed one-time links from Telegram |
| API authorisation | none, every route is open | session check in every route; RLS policies per role |
| Database access | secret key on the server only; RLS on with no policies | unchanged, plus policies |
| Address and IBAN | generated for the demo, masked in the UI | real data only for permitted roles, access logged |

**Important:** the demo must not be exposed to the internet as it is, because anyone with the URL could read
and change data. Run it locally or behind a VPN until logins exist.

### GDPR

- **Data minimisation:** the app stores what staffing needs. IBAN and ID document data belong in HR and payroll
  and are shown masked.
- **Right to erasure** (`erase_student`, Art. 17):
  - **Deleted:** name, coordinates, roles, trainings, availability (standard and single weeks), client
    experience and blocks, qualification requests, the Telegram link, and free-text reasons on past shifts.
  - **Kept:** an anonymous row named "Gelöschte Person", so past shifts keep correct head counts. Who worked
    can no longer be known.
  - **Safeguards:** only possible for deactivated people, the planner must type the name, and it can't be undone.
- **Retention:** Austrian law (§ 132 BAO) requires keeping payroll and accounting records for 7 years. Once
  hours and payroll are in Crewcall, erasure must keep those records and remove everything else.
- **Telegram:** Telegram is a third-party service and processes the message content (first name, shift
  details). This needs a line in the staff privacy notice. Messages already delivered stay in the person's
  chat, and the bot can't delete them after 48 hours.
- **Hosting:** use the Supabase EU region (Frankfurt) and EU hosting for the app.
- **Still missing:** an audit trail (who erased whom, who viewed full addresses). It comes with real logins
  (Art. 5(2) accountability).

## 12. Testing

The checks run against a real server and a real database. Each one creates its own data and removes it
afterwards.

| Check | Covers |
|---|---|
| `npx nuxi typecheck` | types across app, server and shared code |
| `tests/match.check.ts` | filters, score, explanations (no server needed) |
| `tests/api.check.ts` | create client, event, shift; invite; **two people accept the last place at the same moment → exactly one wins**; withdraw → re-offer; requests; availability |
| `tests/edit.check.ts` | edit event (date move across a summer-time change, venue), edit shift rules, more places → re-offer, cancel shift and event, delete rules |
| `tests/deactivate.check.ts` | deactivate (invitations cancelled, freed place re-offered, no invites or answers afterwards), reactivate, GDPR erasure |
| `tests/telegram.check.ts` | bot flow without Telegram: linking with token, answer buttons, foreign chat refused, change of mind |

Run them with the commands listed in the [README](../README.md#checks).

## 13. Deployment and going live

**Recommended setup for a pilot:**

| Part | Option |
|---|---|
| Database | Supabase hosted, EU region (Frankfurt); a paid plan for daily backups |
| App | any Node host in the EU (a small VM with `node .output/server/index.mjs`, or a platform such as Render or Fly.io); behind HTTPS |
| Telegram | a bot created with @BotFather in the company's name; webhook registered once |

**Steps:**
1. Create the Supabase project. Link it (`npx supabase link`), then run `npx supabase db push` to apply the
   migrations. Do **not** seed.
2. Build the app with `npm run build` and set the environment variables on the host: Supabase URL and secret
   key, bot token, bot name, the `https` app URL, and the webhook secret.
3. Run `node --env-file=.env scripts/telegram-webhook.ts https://<domain>` once.
4. Add real logins and API authorisation before the first real staff member uses the app (see
   [§11](#11-security-and-privacy-gdpr)).

**Must-haves before real use** (decided, not built yet):
- logins and authorisation;
- shift-day reminders and check-in buttons (needs a scheduled job);
- the paging fix in [§14](#14-scaling-to-thousands-of-students);
- geocoding of addresses.

## 14. Scaling to thousands of students

| Part | Fine up to | Ceiling and next step |
|---|---|---|
| **Initial load (`/api/crew`)** | **1,000 rows per table** | The database returns at most 1,000 rows per request (`max_rows` in `supabase/config.jsonc`). Above that, lists are **cut off without an error**. A large staff pool and the invitations will pass this. Next step: page the loads, or load per view (students via search, invitations per shift or date range). **Needed before importing the real staff list.** |
| Live polling | dozens of open pages | `/api/live` returns all invitations every 4 s; next step: only changes since the last poll, or Supabase Realtime once logins exist |
| Matching in the browser | several thousand students | runs in milliseconds for several thousand people; move to the server if the pool grows much more |
| Telegram sending | ~25 messages/s | enough for 2× the places of many shifts; for broadcasts to the whole pool, an outbox table with a worker |
| Database | far beyond the pilot | Postgres handles millions of invitations; add indexes for new list queries as they appear |
| Distances | city centres | new people and venues get their city centre until addresses are geocoded (OpenStreetMap address lookup, ~1 request/s) |

## 15. Known limitations of the demo

Deliberate shortcuts, marked `ponytail:` in the code:

- **Logins:** demo planner login and demo student login (`?als=` links); the logged-in planner is fixed (`t1`).
- **API:** no authorisation in the API, so anyone who can reach the server can act for anyone.
- **Loading and updates:** everything loads in one request (1,000-row ceiling, see [§14](#14-scaling-to-thousands-of-students));
  live updates use polling.
- **Demo data:** phone, e-mail, address, IBAN and ID data are generated from the person's id for the demo.
- **Creating a client:** three separate inserts, not one transaction.
- **Matching:** one 50 km radius for everyone; fixed score weights.
- **Telegram:** messages go out one after another (no outbox).
- **No audit trail** for erasure or for viewing personal data.
- **Not built yet:** reminders and shift-day check-in by Telegram, planner alerts, hours confirmation and
  payroll export, statistics from real data, staff CSV import, weekly availability prompt, geocoding.

## 16. Architectural decisions

| # | Decision | Alternatives considered | Reason |
|---|---|---|---|
| 1 | One Nuxt app for UI and API | separate front end and back end | one codebase and deploy; types and matching shared; enough for the team size |
| 2 | Single-page app (no server rendering) | SSR | app behind a login, no SEO needs; simpler hosting and state |
| 3 | Database only via server routes with the secret key | Supabase client in the browser with RLS | secret stays on the server; one place to add logins and checks; RLS still on as a second wall |
| 4 | Race-critical rules as Postgres functions with row locks | app-level checks, queues, Redis locks | correct under concurrent taps with no extra infrastructure; tested |
| 5 | Telegram for staff communication | SMS, WhatsApp Business, own mobile app | free, instant buttons, bot API without approval; no app store; students already use it |
| 6 | Invite 2× the open places, first come, first served | invite one by one, or everyone | fills fast without spamming; late people told immediately; freed places re-offered |
| 7 | Rule-based matching with explanations | AI or ML ranking | predictable, explainable to planners and staff, no cost per request, no training data needed |
| 8 | Polling every 4 s | Supabase Realtime, WebSockets | simplest reliable option without logins; Realtime needs auth and RLS policies |
| 9 | Soft delete, then anonymising erasure | hard delete only | reactivation possible; erasure keeps past head counts; matches GDPR and record-keeping needs |
| 10 | Structured addresses (street, postcode, town) | one text field | filter and sort clients by city; clean data for invoices and geocoding |
| 11 | Times as `timestamptz`, API in Vienna local time | UTC strings in the UI | correct across summer/winter time; no time-zone maths in the UI |
| 12 | Minimal dependencies | UI kit, state library, ORM | fewer updates and advisories; smaller bundle; easier for a small team to maintain |
| 13 | Migrations as plain SQL | ORM migrations | full Postgres features (functions, enums, constraints); readable for any developer |

## 17. Future features

Planned features and their technical notes (to be filled in):

### Feature: …

- Goal:
- Data model changes:
- API:
- UI:
- Open questions:

### Feature: …

- Goal:
- Data model changes:
- API:
- UI:
- Open questions:

### Already prepared in the data model

- **Kunden page** (`/kunden` is a placeholder): addresses are stored as street, postcode and town, with an index
  on the company town, ready for city filters and sorting.
- **CRM import:** clients carry a `source` field (`manual` or `crm`).
- **Hours and payroll:** invitations keep timestamps and on-site status; shifts keep hourly pay.
