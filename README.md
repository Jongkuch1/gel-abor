# Gel Abor

Gel Abor is a flood reporting system for Jonglei State, South Sudan. A person who sees flooding can report it from a smartphone, a basic phone or any phone that can make a call. The report goes to their county authority, who checks it on a dashboard and updates its status. Each time the status changes, the reporter gets an SMS. The state office sees every county on one screen.

The pilot county is Twic East.

## Contents

1. [The problem](#the-problem)
2. [How it works](#how-it-works)
3. [Screenshots](#screenshots)
4. [Features by role](#features-by-role)
5. [Reporting without a smartphone](#reporting-without-a-smartphone)
6. [Report lifecycle and SMS updates](#report-lifecycle-and-sms-updates)
7. [Receipts and verification codes](#receipts-and-verification-codes)
8. [Tech stack](#tech-stack)
9. [Architecture](#architecture)
10. [Folder structure](#folder-structure)
11. [Getting started](#getting-started)
12. [Environment variables](#environment-variables)
13. [Demo accounts](#demo-accounts)
14. [API overview](#api-overview)
15. [Database](#database)
16. [Testing](#testing)
17. [Offline use and languages](#offline-use-and-languages)
18. [Security and privacy](#security-and-privacy)
19. [Known limitations](#known-limitations)
20. [Going live](#going-live)
21. [Author](#author)

## The problem

Jonglei floods almost every year, and since 2019 the water has stayed longer and covered more land. When it reaches a village, the people there know first. Getting that information to the county is slow. Most of it moves by word of mouth, phone calls to whoever the caller happens to know, or a walk to the county office. Nothing is written down in one place, so the county cannot see which payams are worst hit, and the people who reported never hear back.

Many people in the area do not have smartphones or mobile data, and many do not read English. A web form on its own would leave most of them out.

Gel Abor lets anyone report by voice note, typed text, SMS, USSD or a voice call. The county gets every report in one queue with a map. The reporter gets a report number, a verification code and an SMS each time something happens to their report.

## How it works

1. A reporter sends a report. On the web app they record a voice note (or type), pick the payam and say how serious it is. From a basic phone they use SMS, USSD or a voice call.
2. The server saves the report as **Awaiting**, issues a receipt with an 8-character verification code, and texts the reporter (SMS T1).
3. The county authority sees the report in their queue and on the flood map. They listen to the voice note, look at nearby reports and verify or reject it.
4. When help is organised the county marks it **Help sent**, and later **Resolved**. Each step sends the reporter an SMS.
5. The state administrator watches all nine counties, acts for counties that do not have a county authority yet, and keeps the system running.

A receipt is a record that the report arrived. It is not a promise of aid, and every SMS says so.

## Screenshots

**Public site and sign-in**

| | |
| --- | --- |
| ![Home page](docs/screenshots/home.png) | ![Sign in](docs/screenshots/login.png) |

The public landing page at `/` opens with the flooded tukuls photo and "Report a flood." with a "Start your report" button, then how it works, what Gel Abor does for reporters and for county and state staff, an FAQ, and a footer with Help, Privacy and Terms. The sign-in page offers "Continue with Google", then phone number and password; a role switch (Reporter, County, State) fills in the matching demo account when demo accounts are turned on.

**Community reporter**

| | |
| --- | --- |
| ![Reporter home](docs/screenshots/reporter.png) | ![New flood report](docs/screenshots/newreport.png) |

The reporter home greets them by name, names their county, and has a large microphone button to start a report straight away, plus counts for my reports, verified, waiting and saved offline. New report is three steps (Record, Details, Sent): record a voice note for up to two minutes (or type instead), then choose the payam, severity and an optional photo.

**County authority**

| | |
| --- | --- |
| ![County dashboard](docs/screenshots/county.png) | ![Report queue](docs/screenshots/queue.png) |
| ![Flood map](docs/screenshots/map.png) | ![Receipt](docs/screenshots/receipt.png) |

The county dashboard shows today's numbers, a small flood map and the newest reports. The report queue lists every report from the county with status tabs and a "Check a receipt" box. The full-size flood map plots pins coloured by severity over OpenStreetMap, the Nile and the county border; clicking a pin opens the report alongside it. Every report also gets a receipt with its verification code, a QR code, and print/PDF buttons.

**State administrator**

| | |
| --- | --- |
| ![State dashboard](docs/screenshots/state.png) | ![System health](docs/screenshots/health.png) |

The state dashboard compares all nine counties side by side with a system health summary. The system health page (state administrator only) checks the database, API, report queue and SMS gateway every 30 seconds, and can retry failed SMS.

## Features by role

There are three roles. Each one lands on its own dashboard after sign-in, and the server checks the role on every request.

### Community reporter (`/reporter`)

- **Home.** A greeting, a large microphone button to start a report, and counts for my reports, verified, waiting and saved offline. If reports were saved while offline, a "Send now" button appears.
- **New report.** Three steps: record, details, sent. Record a voice note in the browser (or type instead), choose the payam, type a nearby place, choose how serious it is and add a photo if there is one. When it is sent, the screen shows the report number and the verification code.
- **My reports.** Every report with its status and a step bar (Awaiting, Verified, Help sent, Resolved). Opening one shows the full history.
- **SMS updates.** A copy of every SMS the system sent to this reporter, with delivery status.
- **Receipt.** Each report has a receipt page with the code, a QR code, a print button and a PDF download.
- **Help.** Short guidance for reporters.

Anyone can sign up as a reporter at `/register` with their name, phone number, county, home payam and a password.

### County authority (`/county`)

A county authority only sees reports from their own county.

- **Overview.** Today's numbers (new reports, awaiting verification, verified, median time to verify), a small flood map, the newest reports, a chart of the last seven days and a tracker for reports still waiting.
- **Report queue.** All reports from the county, filtered by status. The report view has the voice note player, the place on a map, reports close by from the 24 hours either side (to spot duplicates) and the full status history.
- **Changing status.** Verify, reject (a reason is required), mark help sent or mark resolved. If two officers act on the same report at once, the second gets a clear message instead of overwriting the first.
- **Check a receipt.** Type a code from a reporter's receipt to find the report.
- **Flood map.** Every report on a Leaflet map with OpenStreetMap tiles, the South Sudan border and the Nile. Pins are coloured by severity.
- **Trends.** Reports per day for the week, by severity and by channel (voice, SMS, USSD, web).
- **Situation report.** Pick a date range and get a plain-text summary: verified reports by payam and severity, how many are awaiting, how many were rejected, and the median time to verify. It never includes names or phone numbers, so it can be pasted into an email to partners.
- **Reporters.** The county's reporters with phone numbers partly hidden. To see a full number the officer has to type a reason, and that is written to the audit log. Below is a list of SMS messages the system could not read, so an officer can deal with them.
- **CSV export.** The API can export the reports as a CSV file (`/api/exports/reports.csv`). There is no button for it in the web app yet.

A county officer can also send a report on behalf of someone who came to the office or phoned them.

### State administrator (`/state`)

- **Overview.** Reports today, awaiting verification, how many counties are reporting and the median time to verify across the state, with a county table, a health summary and the latest reports.
- **Counties.** All nine Jonglei counties with report counts and whether each one is live, in testing or not set up.
- **All reports.** The same queue as the county, for the whole state. The state administrator can only change a report's status when its county has no live county authority, and that is recorded as a fallback action.
- **System health.** Checks the database, API, report queue and SMS gateway, shows reports held for review and failed messages, and has a button to retry failed SMS.
- **Users.** Create county authority, state administrator and reporter accounts, deactivate accounts, and see what each role can do.

### Public pages

- **Home (`/`).** What Gel Abor is, how it works, what it does for reporters and for staff, an FAQ and a footer with Help, Privacy and Terms.
- **Check a receipt (`/verify/:code`).** Anyone can type or scan a receipt code and see the report's status, county and date without signing in. The reporter's name is masked and the page is rate limited. The QR code on every receipt points here.
- **Help, Privacy policy and Terms of use.**

## Reporting without a smartphone

These channels come in through webhooks from the SMS gateway (Africa's Talking). A phone number that is not registered yet is added as a reporter in `DEFAULT_COUNTY`.

### SMS

```
FLOOD <payam> <severity> <what you see>
STATUS <report number or code>
```

Examples: `FLOOD KONGOR 3 water near homes`, `flood kon high road cut`, `STATUS GA-1043`, `STATUS HS3YZB3V`.

`REPORT` works the same as `FLOOD`. Case does not matter. The payam can be the full name or its first three letters, and severity can be 1 to 4 or the word. A message the parser cannot read gets a reply showing the right format (T7) and goes on the county's review list.

### USSD

A short menu: report a flood, check a report, or help. The reporter picks the payam from a numbered list, picks the severity, types a place (or skips it) and confirms. Nothing is saved until they choose Send on the summary screen. Two invalid choices end the session.

### Voice call

The caller hears prompts, presses a key for the payam and the severity, then records up to two minutes about what they see. They can record again before sending. Prompts are played from recorded Dinka audio when `VOICE_PROMPT_BASE_URL` is set, and read by English text-to-speech when it is not. Pressing 2 at the start plays the status of the caller's last report.

### Severity levels

| Level | Meaning |
| --- | --- |
| 1 Low | Water on roads or fields |
| 2 Moderate | Paths cut, crops at risk |
| 3 High | Water near homes |
| 4 Severe | Homes flooded, people at risk |

## Report lifecycle and SMS updates

```
Awaiting ──► Verified ──► Help sent ──► Resolved
   │             └──────────────────────► Resolved (needs a note)
   └──► Rejected (needs a reason)
```

Resolved and Rejected are final. Nobody can verify or update a report they sent themselves. The reject reasons are duplicate, outside county, not flooding, could not confirm, test or prank, and other.

| Template | Sent when |
| --- | --- |
| T1 | Report received (with report number and code) |
| T2 | Verified |
| T3 | Could not be verified (with the helpline number) |
| T4 | Help is being organised |
| T5 | Resolved |
| T6 | Reply to a STATUS message |
| T7 | Reply to an SMS the system could not read |
| T8 | One-time code for a password reset |
| T9 | Notice from the county |

Every English template fits in one 160-character SMS. A test checks this using the longest possible values.

Outgoing SMS go into a queue in the database. A worker sends them and retries failed ones 2 minutes, 10 minutes, 1 hour, 6 hours and 24 hours after the first try. After the last retry the message is marked undeliverable. A delivered message is never sent again. The worker claims messages with `FOR UPDATE SKIP LOCKED`, so two workers never send the same one.

A phone that sends more than 10 reports in an hour has its new reports held for review, and no SMS goes out for them until an officer looks.

## Receipts and verification codes

Every report gets a receipt with a report number (`GA-1043`) and a verification code shown as `XXXX-XXXX`. Codes are 8 characters from a 31-character alphabet that leaves out 0, 1, I, L and O, so they are hard to mix up when read over the phone. They are generated with Node's `crypto` module without modulo bias.

The receipt page shows the code, a QR code linking to `/verify/<code>`, and buttons to copy the code, print and download a PDF (made in the browser with jsPDF).

## Tech stack

| Part | What it uses |
| --- | --- |
| Web app | React 18, Vite 6, React Router 6 |
| Map | Leaflet with react-leaflet, OpenStreetMap tiles, Natural Earth border and rivers |
| Receipts | `qrcode` for the QR code, jsPDF for the PDF |
| Offline | Service worker for the app shell, IndexedDB for reports saved offline |
| API | Node.js 20+, Express 5 |
| Validation | Zod |
| Auth | JWT (`jsonwebtoken`), passwords hashed with bcrypt, Google sign-in via Google Identity Services + server-side token verification |
| Security headers and limits | Helmet, express-rate-limit |
| File uploads | Multer (voice notes and photos) |
| Database | PostgreSQL 16 with `pg` |
| SMS, USSD and voice | Africa's Talking behind an adapter, plus a console simulator for development |
| Tests | Jest and Supertest (server), Vitest and Testing Library (client) |
| Code quality | ESLint 9, Prettier |
| Local database | Docker Compose (Postgres, and pgAdmin if you want it) |

## Architecture

```
  Smartphone browser              Basic phone
  (React PWA)                     (SMS / USSD / voice call)
        │                                  │
        │ HTTPS JSON + uploads             │ Africa's Talking
        ▼                                  ▼
  ┌──────────────────────────────────────────────────────┐
  │                 Express API  (/api)                  │
  │  auth · reports · receipts · stats/map/trends        │
  │  sitreps · users · reporters · health · webhooks     │
  │                                                      │
  │  reportService ─ lifecycle rules ─ audit log         │
  │  smsQueue ──► smsWorker ──► SMS adapter              │
  └───────────────┬──────────────────────┬───────────────┘
                  │                      │
          PostgreSQL 16           server/uploads
     (reports, users, receipts,  (voice notes, photos)
      SMS queue, audit log)
```

A few design decisions:

- **One path for every channel.** Web, SMS, USSD and voice reports all go through `reportService.createReport`, so they get the same receipt, the same SMS and the same rules.
- **The gateway sits behind an adapter.** `server/src/sms/adapter.js` defines five functions (send SMS, parse inbound SMS, USSD response, voice response, parse delivery report). Africa's Talking implements them, and so does the console simulator. Another provider can be added without touching the rest of the code.
- **Scope is enforced on the server.** A county authority asking for another county's report gets a 404. The UI does not just hide it.
- **The SMS worker can run inside the API** (`SMS_WORKER_INLINE=true`, the default) or as its own process with `npm run worker`.
- **Repeats do nothing.** Each inbound SMS, USSD session or call carries the gateway's ID, so if the gateway sends the same thing twice the second one is ignored. Web reports carry a device reference for the same reason, which matters when an offline report is sent again.

## Folder structure

```
app-source/
├── client/                      React web app
│   ├── public/                  favicon, icon, PWA manifest, service worker, photos (img/)
│   └── src/
│       ├── App.jsx              all routes
│       ├── main.jsx             entry point, registers the service worker
│       ├── styles.css           all styles
│       ├── assets/              South Sudan border and rivers (GeoJSON)
│       ├── components/          Shell (sidebar layout), FloodMap, ReportDetail,
│       │                        ReportTable, WeekChart, CheckReceipt, LanguageMenu, ui.jsx
│       ├── content/             text for Help, Privacy and Terms
│       ├── i18n/                translation provider and locales (en, ar, dinka, nuer)
│       ├── lib/                 API client, auth context, offline queue, receipt PDF, formatting
│       └── pages/
│           ├── Home, Login, Register, Receipt, Verify, PublicPage, NotFound
│           ├── ReportQueue.jsx  queue and report view (county and state)
│           ├── reporter/        reporter pages
│           ├── county/          county pages
│           └── state/           state pages
├── server/                      Express API
│   ├── db/
│   │   ├── migrations/          001_initial_schema.sql, 002_google_sign_in.sql, 003_counties_reference_data.sql
│   │   ├── migrate.js           runs migrations (--reset drops everything first)
│   │   ├── seed.js              loads the demo data
│   │   └── seedData.js          counties, payams, demo users and reports
│   ├── src/
│   │   ├── app.js               builds the Express app and mounts the routes
│   │   ├── index.js             starts the API
│   │   ├── worker.js            starts the SMS worker on its own
│   │   ├── config.js            reads .env
│   │   ├── db/pool.js           Postgres pool and transactions
│   │   ├── lib/                 lifecycle rules, SMS parser, USSD menu, SMS templates,
│   │   │                        severity, verification codes, phone encryption, sitrep text
│   │   ├── middleware/          auth, roles, validation, rate limits, webhook secret, errors
│   │   ├── routes/              one file per area of the API
│   │   ├── services/            reports, users, SMS queue, SMS worker, audit log
│   │   └── sms/                 gateway adapter, Africa's Talking, console simulator
│   ├── tests/                   unit/ and integration/
│   └── uploads/                 voice notes and photos (seed/ has a sample voice note)
├── design/                      prototype, logo files, photos and map data from the design work
├── docker/initdb/               creates the test database on first start
├── docker-compose.yml           Postgres 16 and optional pgAdmin
├── .env.example                 every setting, with comments
├── eslint.config.js
└── package.json                 npm workspaces (server, client) and root scripts
```

## Getting started

### What you need

- Node.js 20 or newer
- Docker Desktop, to run PostgreSQL (or your own PostgreSQL 16)
- Git and a code editor (VS Code works well)

### Run it locally

```bash
# 1. Install packages for the server and the client (npm workspaces)
npm install

# 2. Create your settings file
cp .env.example .env            # Windows PowerShell: copy .env.example .env

# 3. Start PostgreSQL in Docker
npm run db:up

# 4. Create the tables (loads the real counties and payams) and load the demo accounts
npm run db:migrate
npm run db:seed

# 5. Start the API and the web app together
npm run dev
```

Open http://localhost:5173. The API runs on http://localhost:4000 and Vite forwards every `/api` request to it, so there is no CORS setup in development.

With `SMS_PROVIDER=console` (the default) no real SMS is sent. Each message is printed in the terminal where `npm run dev` is running and marked as delivered.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | API and web app with live reload |
| `npm run db:up` / `npm run db:down` | Start or stop the Postgres container |
| `npm run db:migrate` | Create the tables and load the real counties/payams |
| `npm run db:seed` | Load demo login accounts, no sample reports (counties untouched) |
| `npm run db:seed:demo` | Same, plus 12 sample reports from the prototype |
| `npm run db:reset` | Drop everything, migrate and seed again, no reports |
| `npm run db:reset:demo` | Same as `db:reset`, plus the 12 sample reports |
| `npm test` | Server tests, then client tests |
| `npm run test:server` / `npm run test:client` | One side only |
| `npm run build` | Production build of the web app into `client/dist` |
| `npm start` | Run the API only |
| `npm run worker` | Run the SMS worker as its own process |
| `npm run lint` | ESLint |
| `npm run format` / `npm run format:check` | Prettier |
| `docker compose --profile tools up -d pgadmin` | pgAdmin at http://localhost:5050 |

### Trying the SMS and USSD flows locally

The webhooks accept the same form-encoded bodies Africa's Talking sends, so you can test them with curl. The secret must match `WEBHOOK_SECRET` in `.env`.

```bash
# Inbound SMS
curl -X POST "http://localhost:4000/api/webhooks/sms?secret=change-me-webhook-secret" \
  -d "from=+211920000001" -d "to=8080" -d "id=test-1" \
  --data-urlencode "text=FLOOD KONGOR 3 water near homes"

# USSD: first screen, then "1" (report a flood)
curl -X POST "http://localhost:4000/api/webhooks/ussd?secret=change-me-webhook-secret" \
  -d "sessionId=s1" -d "phoneNumber=+211920000001" -d "serviceCode=*384#" -d "text="
curl -X POST "http://localhost:4000/api/webhooks/ussd?secret=change-me-webhook-secret" \
  -d "sessionId=s1" -d "phoneNumber=+211920000001" -d "serviceCode=*384#" -d "text=1"
```

The replies and the T1 receipt SMS show up in the server terminal.

## Environment variables

Every setting is in `.env.example` with a comment. The main ones:

| Variable | Default | What it is for |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `PUBLIC_BASE_URL` | `http://localhost:4000` | Builds voice callback and audio URLs |
| `APP_TIMEZONE` | `Africa/Juba` | Dates in SMS and situation reports |
| `DATABASE_URL` | local Docker database | Main database |
| `DATABASE_URL_TEST` | `gelabor_test` | Database for integration tests (empty skips them) |
| `JWT_SECRET` | `change-me...` | Signs session tokens |
| `JWT_EXPIRES_IN` | `30m` | Idle timeout; each request renews the token |
| `PHONE_ENCRYPTION_KEY` | 64 zeros | AES-256-GCM key for phone numbers (64 hex characters) |
| `PHONE_HASH_KEY` | `change-me...` | Keyed hash used to find a user by phone |
| `WEBHOOK_SECRET` | `change-me...` | Secret the gateway sends on every webhook |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | empty | Google OAuth client ID (server and client must match); unset shows a short message instead of the Google button's real sign-in flow |
| `AUTH_RATE_LIMIT_MAX` | `30` | Sign-in attempts per IP per 15 minutes |
| `CODE_LOOKUP_LIMIT_PER_MIN` | `10` | Receipt code lookups per account per minute |
| `DEMO_ACCOUNTS` | `true` | Shows the demo accounts on the sign-in page |
| `SMS_PROVIDER` | `console` | `console` or `africastalking` |
| `AT_USERNAME`, `AT_API_KEY`, `AT_SENDER_ID` | sandbox | Africa's Talking account |
| `SMS_SHORTCODE` | `8080` | Short code shown on receipts |
| `HELPLINE_NUMBER`, `VOICE_NUMBER` | sample numbers | Shown in SMS and USSD help |
| `DEFAULT_COUNTY` | `Twic East` | County for reports from unregistered numbers |
| `SMS_WORKER_INLINE` | `true` | Run the SMS worker inside the API |
| `SMS_WORKER_INTERVAL_MS` | `15000` | How often the worker checks the queue |
| `SMS_DELIVERY_TIMEOUT_MIN` | `0` | Minutes to wait for a delivery report (0 turns it off) |
| `VOICE_PROMPT_BASE_URL` | empty | Recorded Dinka prompts; empty means English text-to-speech |
| `VOICE_MAX_SECONDS` | `120` | Longest voice recording, enforced on both client and server |
| `UPLOAD_DIR`, `MAX_AUDIO_MB` | `server/uploads`, `10` | Where uploads go and the size limit |
| `VITE_API_PROXY_TARGET` | `http://localhost:4000` | Where Vite forwards `/api` in development |

To make a random secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Demo accounts

After `npm run db:seed` these accounts exist. The password for all of them is `GelAbor2026`. When `DEMO_ACCOUNTS=true` the sign-in page shows a demo box, and tapping an account fills in the form.

| Role | Name | Phone | Opens |
| --- | --- | --- | --- |
| Community reporter (Twic East) | Nyandeng Akech | +211920000001 | `/reporter` |
| County authority (Twic East) | Akol Mading | +211920000101 | `/county` |
| State administrator | Deng Alor | +211920000201 | `/state` |

`npm run db:seed` loads these login accounts but, deliberately, no reports: a fresh install starts with real counties and working demo logins, but nothing that looks like it already happened. Run `npm run db:seed:demo` instead to also load 12 sample reports from the prototype, more reporters, test officers for other counties, and the sample reports' receipts, status history and SMS messages. Every phone number in the seed is made up.

## API overview

All routes are under `/api`. Requests and responses are JSON, except report uploads (multipart) and webhooks (form-encoded). Signed-in routes need `Authorization: Bearer <token>`, and every signed-in response sends a renewed token in the `X-Session-Token` header.

### Auth

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/auth/login` | anyone | Sign in with phone and password |
| POST | `/auth/register` | anyone | Create a reporter account, with a password or a Google signup token |
| POST | `/auth/google` | anyone | Verify a Google ID token; signs in an existing linked account, or returns a signup token for a new one |
| POST | `/auth/logout` | signed in | Ends every session for this user |
| GET | `/auth/me` | signed in | Current user |
| PATCH | `/auth/me` | signed in | Update own details, such as language |
| POST | `/auth/password-reset` | anyone | Without a code, texts a 6-digit code. With the code, sets a new password |
| GET | `/auth/demo-accounts` | anyone | Demo accounts, when turned on |

### Reports and receipts

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/reports` | reporter, county | New report (multipart: severity, payam, place, description, audio, photo, deviceRef) |
| GET | `/reports/mine` | reporter, county | Reports I sent |
| GET | `/reports` | county, state | Report queue with filters (only their county for county users) |
| GET | `/reports/:id` | owner or staff | One report |
| GET | `/reports/:id/history` | owner or staff | Status changes |
| POST | `/reports/:id/status` | county, state (fallback) | Change status |
| GET | `/reports/:id/media/:kind` | owner or staff | Short-lived signed link to the audio or photo |
| GET | `/reports/:id/nearby` | county, state | Reports close by, to spot duplicates |
| GET | `/media/:kind/:id?token=` | link holder | Streams the audio or photo |
| GET | `/receipts/:reportId` | owner or staff | Receipt details |
| POST | `/receipts/check` | county, state | Find a report by its code |
| GET | `/receipts/verify/:code` | anyone | Public check, masked name, rate limited |

### Dashboards and admin

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/counties` | anyone | Counties and payams |
| GET | `/stats` | county, state | Dashboard numbers |
| GET | `/map` | county, state | Map pins |
| GET | `/trends` | county, state | Per day, severity and channel |
| POST | `/sitreps` | county, state | Situation report text for a date range |
| GET | `/reporters` | county, state | Reporters, with phone numbers partly hidden |
| POST | `/reporters/:id/reveal` | county | Show one full number, with a reason (logged) |
| GET, POST | `/users` | state | List or create accounts |
| PATCH | `/users/:id` | state | Change or deactivate an account |
| GET | `/sms/mine` | signed in | My SMS updates |
| GET | `/sms/review` | county, state | Inbound SMS that could not be read |
| POST | `/sms/retry` | state | Retry failed SMS now |
| GET | `/exports/reports.csv` | county, state | CSV export |
| GET | `/audit` | state | Audit log |
| GET | `/health` | state | Service checks |
| GET | `/health/live` | anyone | Liveness check for hosting |

### Webhooks

Mounted at both `/api/webhooks` and `/webhooks`. Every call needs `?secret=<WEBHOOK_SECRET>`.

| Method | Path | What it does |
| --- | --- | --- |
| POST | `/webhooks/sms` | Inbound SMS (FLOOD or STATUS) |
| POST | `/webhooks/ussd` | One USSD step |
| POST | `/webhooks/voice` | One voice call step |
| POST | `/webhooks/delivery` | SMS delivery report |

Errors come back as JSON with a plain message the UI can show as it is, for example "Choose a reason for rejecting this report."

## Database

The schema is in `server/db/migrations/` (`001_initial_schema.sql`, plus `002_google_sign_in.sql` and `003_counties_reference_data.sql`).

| Table | What it holds |
| --- | --- |
| `roles` | reporter, county_authority, state_admin |
| `counties` | The nine Jonglei counties, their payams and payam coordinates, centre point and status (live, test, not set up) |
| `users` | Role, county, home payam, encrypted phone, phone hash, password hash, Google account ID/email, language, lockout fields, token version |
| `reports` | ID (`GA-1043`), reporter, county, payam, place, coordinates, severity, channel, text, audio, photo, status, held flag, gateway and device references |
| `status_changes` | Every status change, who made it, the reason and the note |
| `receipts` | One per report: verification code, issue time, lookup count |
| `flood_events` | Groups reports into a named flood event |
| `sms_messages` | Inbound and outbound SMS, delivery status, attempts and retry times |
| `audit_log` | Staff actions such as status changes, user changes and exports |
| `one_time_codes` | Hashed password reset codes |
| `voice_sessions` | Where each voice call is between gateway callbacks |

County and payam names and coordinates come from OCHA's South Sudan administrative boundaries (COD-AB dataset `cod-ab-ssd` on data.humdata.org), not from guesses; see the comment at the top of `server/db/seedData.js`. A few places people know by common town or boma names (Lankien, Yuai, Khorfulus, New Fangak) sit inside a differently named official payam — still worth confirming the exact boundary with each county before the pilot.

## Testing

```bash
npm run db:up        # the integration tests need Postgres
npm test             # server (Jest), then client (Vitest)
```

The server has 125 tests. Unit tests cover the lifecycle rules, the SMS parser, the USSD menu, SMS template lengths, verification codes, phone encryption and the retry schedule. Integration tests run the real Express app against the `gelabor_test` database with Supertest, covering sign-in and lockout, Google sign-in, role and county scope, creating reports, receipts, staff actions, the SMS worker and the webhooks. If `DATABASE_URL_TEST` is empty, the integration tests are skipped.

The client tests check that the main pages render and that each role is sent to the right dashboard.

For a coverage report, run `npm run test:coverage -w server`.

## Offline use and languages

### Offline

The web app is an installable PWA. The service worker caches the app shell, so the site still opens without signal. API calls always go to the network.

If a reporter sends a report while offline, it is saved on the phone in IndexedDB, voice note included. The home screen shows how many are waiting and a "Send now" button. Each saved report has a device reference, so if it gets sent twice the server only keeps one.

### Languages

Interface text lives in `client/src/i18n/locales/`. English is complete. Arabic covers the home page and menus and turns the page right to left. Dinka and Nuer files exist but stay switched off until the translations are ready: the app is honest about this in the language menu rather than shipping machine-translated safety text, since getting flood instructions wrong in translation could put people at risk. The chosen language is kept in the browser, and each user also has a language on their account.

## Security and privacy

- Phone numbers are encrypted at rest with AES-256-GCM. A keyed hash is stored beside each one so a user can be found by phone without decrypting every row.
- Passwords are hashed with bcrypt. Five wrong passwords lock the account for 15 minutes.
- Sessions are JWTs that end after 30 idle minutes. Logging out or deactivating an account ends every session at once, because each token carries a version number that is checked on every request.
- Roles and county scope are checked on the server for every request.
- Sign-in, receipt lookups and the public verify page are rate limited.
- Webhooks need a shared secret.
- Links to voice notes and photos are signed and expire quickly.
- Staff see reporters' phone numbers partly hidden. Seeing a full number needs a reason, and it is logged.
- Staff actions are written to an audit log.
- Situation reports and the public verify page never show phone numbers, and the public page masks the reporter's name.
- Helmet sets the standard security headers.

## Known limitations

- Arabic covers the home page and menus only. Other screens fall back to English. Dinka and Nuer are planned, but need translation by native speakers from the affected communities rather than an automated pass, since getting flood instructions wrong in translation could put people at risk.
- Voice notes are not transcribed. Officers listen to them.
- The map uses OpenStreetMap tiles, so it needs internet. County and payam coordinates are real (OCHA COD-AB), but area-weighted centroids rather than exact village locations, and the newest payam (Pawuoi, created August 2025, after the OCHA snapshot this data is built from) uses a stand-in coordinate until the county confirms one for its new headquarters.
- The Privacy policy and Terms of use are a thorough draft matched to how the app actually works, marked **Draft** on the page itself, but still need review by a lawyer and the county/state partners before the pilot, plus two bracketed details (hosting location, a named contact) filled in.
- Uploads are stored on the server's disk. Running more than one server would need object storage.
- The Dinka voice prompts are not recorded yet, so calls use English text-to-speech for now.
- "Continue with Google" needs an operator to create a Google OAuth client ID (`GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` in `.env.example`) before it is live; until then the button explains that signing in with a phone number and password still works.

## Going live

- Replace every `change-me` value and the all-zero `PHONE_ENCRYPTION_KEY` in `.env` with long random values.
- Set `NODE_ENV=production` and `DEMO_ACCOUNTS=false`.
- Set `SMS_PROVIDER=africastalking` with the username, API key and sender ID, and point the gateway's SMS, USSD, voice and delivery report callbacks at `https://<your-domain>/api/webhooks/...?secret=<WEBHOOK_SECRET>`.
- Set `PUBLIC_BASE_URL` to the public address of the API so voice callbacks work.
- Create a Google OAuth client ID and set it in both `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` to turn on "Continue with Google".
- `HELPLINE_NUMBER` and `VOICE_NUMBER` are placeholder phone numbers read out in real SMS and USSD replies — set them to the pilot's actual numbers. `SMS_SHORTCODE` must be one actually registered with the SMS provider.
- Run `npm run db:migrate` to load the schema and the real county/payam reference data. Never run `npm run db:seed` or `npm run db:reset` against production — they load development demo users and reports and refuse to run in production unless you pass `--force`.
- Build the client with `npm run build` and serve `client/dist` on the same domain as the API, or set `CORS_ORIGIN`.
- Never commit `.env`. `.gitignore` already leaves it out.

## Author

Jongkuch Isaac Chol Anyar<br>
Supervisor: Mr. Emmanuel Annor

Capstone project, 2027.
