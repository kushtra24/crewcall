# Crewcall

Staffing app for event and gastronomy agencies. Planners create events and shifts, and Crewcall suggests the
best-fitting staff. It invites them on **Telegram**, and the first ones to accept get the places.

> **Demo status.** The seeded data is fictional: names, phone numbers, IBANs and `.example` e-mail addresses.
> Logins are simulated. Everything else is real: data is stored in Postgres, the matching runs on it, and the
> Telegram bot sends and receives real messages.
> Full technical documentation: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What it does

| Planner (desktop, `/`) | Student (phone, `/app`) |
|---|---|
| Dashboard: this week's open places and what needs attention | Open invitations: accept or decline, first come, first served |
| Events and shifts: create, edit, move, cancel, delete | My shifts: details, calendar file, route |
| Ranked staff suggestions, each with a plain-language "why" | Cancel a confirmed shift, with a reason |
| Invite about 2× the open places with one click | Weekly availability (standard week or a single week) |
| Live shift-day board: on the way, late, arrived, working, last-minute cancellations, "Ersatz finden" | Profile, qualification requests, connect Telegram |
| Personalpool: filters, profiles, masked documents, deactivate, GDPR erasure | |
| Clients with separate company and billing address | |

On Telegram the bot handles:
- invitations with answer buttons
- "full" updates
- "Platz frei geworden" re-offers
- notices when a shift changes or is cancelled
- links into the app (shift details and profile)

## Requirements

- Node.js 22.18 or newer (tested on 24). The scripts and checks run TypeScript directly.
- Docker, for the local Supabase database.
- Optional: a Telegram bot token

## Install

```bash
npm install
npm run db:start                      # starts local Supabase in Docker (the first run downloads images)
npx supabase status                   # shows the API URL and the secret key
cp .env.example .env                  # then fill in the values below
npx supabase migration up             # creates the schema
```

On a **fresh** database you can load the demo data with `npm run db:seed`.
This **resets the database**, so never run it on a database with data you want to keep.

### `.env`

| Variable | Required | Value |
|---|---|---|
| `NUXT_SUPABASE_URL` | yes | `http://127.0.0.1:54321` locally |
| `NUXT_SUPABASE_SECRET_KEY` | yes | secret key from `npx supabase status` (server only, never sent to the browser) |
| `NUXT_TELEGRAM_BOT_TOKEN` | for Telegram | token |
| `NUXT_PUBLIC_TELEGRAM_BOT` | for Telegram | bot username without `@` |
| `NUXT_PUBLIC_APP_URL` | for links in Telegram | address the phone opens, e.g. `http://192.168.178.20:3000` |
| `NUXT_TELEGRAM_WEBHOOK_SECRET` | production only | a long random string; leave it empty locally |
| `NUXT_DEMO_PASSWORD` | public demo only | one shared password for the whole app; leave it empty locally |

## Run

```bash
npm run dev          # http://localhost:3000, this computer only
npm run dev:phone    # also reachable from phones on the same Wi-Fi (needed for the Telegram links)
```

- **Planner view:** `http://localhost:3000`. The demo login is prefilled.
- **Student view:** `http://localhost:3000/app`. You can also open any person in the Personalpool and click
  "Demo: Als diese Person in der App ansehen".
- **Database UI (Supabase Studio):** `http://127.0.0.1:54323`
- **Telegram locally:** the bot polls Telegram itself, so you need no public URL or tunnel.

| Script | What it does |
|---|---|
| `npm run dev` / `dev:phone` | development server |
| `npm run build` / `preview` | production build / run that build locally |
| `npm run db:start` / `db:stop` | start / stop local Supabase |
| `npm run db:seed` | regenerate the demo data and **reset** the database |
| `npx supabase migration up` | apply new migrations and keep the data |
| `npm run demo:reset` | fresh demo data with current dates on the **hosted** (linked) database; deletes everything there |

## Checks

These run against a running dev server. Each check creates its own test data and removes it afterwards.

```bash
npx nuxi typecheck
node tests/match.check.ts
node tests/ask.check.ts
node tests/forecast.check.ts
node --env-file=.env tests/api.check.ts http://localhost:3000
node --env-file=.env tests/edit.check.ts http://localhost:3000
node --env-file=.env tests/deactivate.check.ts http://localhost:3000
node --env-file=.env tests/telegram.check.ts http://localhost:3000 <secret>
```

The last check needs a server started with `NUXT_TELEGRAM_WEBHOOK_SECRET=<secret>`.

## How it's built

- **Nuxt 4, full stack in one repository:** Vue 3 pages that render in the browser, plus server routes
  (Nuxt's built-in server, Nitro).
- **Supabase Postgres** as the database. Only the server talks to it, using the secret key.
- **Postgres functions for the rules that must hold when people act at the same moment:** first come, first
  served, cancelling, re-offering a freed place and GDPR erasure. These functions lock the shift row, so two
  taps at the same moment can't both win.
- **Telegram Bot API** for staff communication. Locally the server polls Telegram; in production Telegram
  calls a webhook.
- **Rule-based matching:**
  - Hard filters: role, training, availability, overlapping shifts, client block, distance.
  - Then a score from 0 to 100: distance, experience with the client, rating, reliability, fair distribution.
  - Every suggestion can explain itself. There is no AI involved, no cost per request, and the same input
    always gives the same result.
- **Tailwind CSS 4** with a German (de-AT) interface. Three runtime dependencies: `nuxt`, `vue` and `vue-router`.

## Architecture in short

```
Browser (planner / student)  ──HTTP──▶  Nuxt server (server/api)  ──REST──▶  Supabase Postgres
      polls /api/live every 4 s                 │      ▲                     (tables + functions)
                                         sends  ▼      │ button taps
   Telegram app  ◀──────── messages ────  Telegram Bot API
```

| Decision | Why |
|---|---|
| One Nuxt app for front end and API | one codebase, one deploy, shared types and matching code |
| Database access only on the server | the secret key never reaches the browser, and logins can be added in one place |
| Race-critical logic in Postgres functions | correct under load, without an extra queue or lock service |
| Telegram instead of SMS or WhatsApp | free, instant answer buttons, and a bot API without an approval process |
| Polling instead of realtime updates | simple and reliable for a pilot; realtime once logins exist |
| Soft delete first, then anonymising erasure | people can be reactivated, and GDPR erasure keeps the head counts of past shifts |
| Times stored with time zone, shown in Europe/Vienna | correct across the summer and winter time changes |

Data model, flows, security and the path to production are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure

```
app/          pages, components, composables (state), layouts, route middleware
server/       api/ routes, utils/ (database, Telegram), plugins/ (Telegram polling)
shared/       types, matching algorithm, labels, demo data (used by browser and server)
supabase/     migrations/ (schema and functions), seed.sql, local config
scripts/      seed generator, Telegram webhook setup
tests/        end-to-end checks against a running server
docs/         architecture and technical details
```

## Roadmap

Planned features:

1. Company page, with all features
2. Einstellungen page, with all features
3. Login (Only after real implementation, because of architecture decisions)
4. WhatsApp instead or additionally to telegram (only after real implementation, because of meta company data)
5. Invoice for clients and Personal
6. On the list are reminders and check-in buttons on the shift day (point 3). Those need a scheduled job, and the weekly availability prompt (point 8) can use the same job.
7. Weekly availability prompt in the bot
8. Real figures instead of seeded ones: fill rate, how fast people answer, reliability. Best done after 5, when there is real data to count.
9. After a shift, the planner confirms hours per person and downloads a CSV for payroll. No-shows lower a person's reliability.
10. Planners connect their own Telegram and hear about last-minute cancellations, lateness reports, and a shift filling up again after "Platz frei". The "still not full 48 h before" alert needs the scheduled job, so it would

### UX
1. "Event duplizieren" copies an event with all its shifts to a new date (regular clients, weekly gigs). "Schicht duplizieren" copies a shift on the same event, e.g. a second Service shift with different times. Today every shift is typed in one at a time.
2. On the staffing page, show who hasn't answered after X hours. One button sends them a Telegram reminder, another offers the place to the next best suggestions.
3. One search box from anywhere for people, events and clients. Jump straight to a profile or event instead of going through the menu and filters.

## License

Apache 2.0, see [LICENSE](LICENSE).
