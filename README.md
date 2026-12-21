# Gel Abor

Flood reporting for Jonglei State, South Sudan. People report a flood by voice note, text, SMS, USSD or a voice call; the county authority checks the report on a dashboard; the reporter gets an SMS each time the status changes.

This folder is the starting code for the real application: a **React web app (installable PWA)** and a **Node.js / Express API** with a **PostgreSQL** database.

## What is in here

```
client/            React 18 + Vite web app (the screens people use), styled like the latest prototype
  public/img/        Home and sign-in photos (flooded tukuls hero, aerial village, compound)
  public/favicon.svg, icon.png   Gel Abor logo (navy circle); the in-page logo is drawn in styles.css (.wm)
  src/pages/         Home, sign in, register, receipt (QR code + PDF), public receipt check,
                     Help / Privacy / Terms pages, and the dashboards
    reporter/          Reporter: home, new report (voice note), my reports, SMS updates
    county/            County authority: overview, map, trends, situation report, reporters
    state/             State admin: overview, counties, system health, users
    ReportQueue.jsx    Report queue with detail panel (county and state)
  src/components/    Shared pieces: sidebar shell, map (Leaflet), tables, report card
  src/i18n/          English and Arabic text (Dinka and Nuer files are placeholders)
  public/            Icon, PWA manifest and service worker
server/            Express API
  src/routes/        REST endpoints (auth, reports, receipts, stats, map, users, webhooks...)
  src/services/      Report lifecycle, SMS queue and retry worker, audit log
  src/sms/           SMS gateway adapters (console simulator, Africa's Talking)
  db/migrations/     Database schema (SQL), including the real 9 counties and their payams (reference data, not demo content)
  db/seed.js         Development demo content only: 15 users and 12 reports
  tests/             118 unit and integration tests (Jest + Supertest)
design/            Everything from the design work, for reference:
  prototype/index.html   The latest clickable prototype (open it in a browser)
  photos/                All photos, including the cleaned-up versions and originals
  logo/                  All logo files (SVG and PNG) and the scripts that drew them
  map-data/              South Sudan border and Nile rivers used on the map
docker-compose.yml PostgreSQL 16 for development
.env.example       All settings, with comments
```

## What you need

- Node.js 20 or newer (https://nodejs.org)
- Docker Desktop, to run PostgreSQL (or a PostgreSQL 16 you installed yourself)
- VS Code is recommended

## Run it on your computer

```bash
# 1. Install the packages (creates node_modules; takes a few minutes the first time)
npm install

# 2. Create your settings file
cp .env.example .env          # Windows PowerShell: copy .env.example .env

# 3. Start the database
npm run db:up

# 4. Create the tables (this also loads the real 9 Jonglei counties and their payams) and the demo login accounts
npm run db:migrate
npm run db:seed

# 5. Start the API and the web app together
npm run dev
```

Open http://localhost:5173. The API runs on http://localhost:4000 and the web app forwards `/api` calls to it.

On the sign-in page there is a **Demo accounts** box. Tap one to fill it in. The password for all demo accounts is `GelAbor2026`. `npm run db:seed` loads these login accounts but, deliberately, no reports: a fresh install starts with nothing that looks like it already happened, not a queue pre-filled with 12 fabricated flood reports. If you want those sample reports too (useful to see a populated dashboard, or to demo the receipt/SMS flow), run `npm run db:seed:demo` instead.

| Role | Phone | Lands on |
| --- | --- | --- |
| Community reporter | +211920000001 | /reporter |
| County authority (Twic East) | +211920000101 | /county |
| State administrator | shown in the demo box | /state |

SMS messages are not really sent in development. With `SMS_PROVIDER=console` they are printed in the terminal where `npm run dev` runs.

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | API and web app with live reload |
| `npm test` | All server and client tests (needs the database running) |
| `npm run db:seed` | Reset users and reports to just the demo login accounts, no sample reports (counties are untouched) |
| `npm run db:seed:demo` | Same, plus the 12 sample reports from the prototype |
| `npm run db:reset` | Wipe the database, reload real counties and demo login accounts, no reports |
| `npm run db:reset:demo` | Same as `db:reset`, plus the 12 sample reports |
| `npm run build` | Production build of the web app into `client/dist` |
| `npm start` | Run the API only (production) |
| `npm run lint` / `npm run format` | Check and tidy the code |
| `docker compose --profile tools up -d pgadmin` | Database browser at http://localhost:5050 |

## Before going live

- In `.env`, replace every `change-me` value and the all-zero `PHONE_ENCRYPTION_KEY` with long random values (the comments say how), and set `DEMO_ACCOUNTS=false`.
- To send real SMS, set `SMS_PROVIDER=africastalking` and your Africa's Talking username and API key (see the SMS gateway comments in `.env.example`). Until then, `SMS_PROVIDER=console` prints every message to the server log instead of sending it — useful for development, not for a real pilot.
- To turn on "Continue with Google", create an OAuth client ID (see the comments above `GOOGLE_CLIENT_ID` in `.env.example`) and set the same value in both `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`. Until a client ID is set, the button explains that sign-in with a phone number and password still works.
- Run `npm run db:migrate` to load the schema and the real county/payam reference data. Do **not** run `npm run db:seed` or `npm run db:reset` against a production database — they load development demo users and reports and refuse to run in production unless you pass `--force`.
- `HELPLINE_NUMBER` and `VOICE_NUMBER` in `.env.example` are placeholder phone numbers (`+211 920 000 999` / `...888`). They are read out in real SMS and USSD replies (the rejected-report text, the USSD help screen), so set them to the pilot's actual helpline and voice-report numbers before go-live, not just in development.
- `SMS_SHORTCODE` (`8080`) and `DEFAULT_COUNTY` (`Twic East`) likewise need a real decision for the pilot: the short code must be one actually registered with the SMS provider, and the default county is where an unregistered phone's SMS/USSD/voice report lands.
- Read `client/src/content/privacy.md`-equivalent pages at `/privacy` and `/terms`: they are a thorough draft matched to what this app actually does, but are marked **Draft** on the page itself and still need a lawyer's and the county/state partners' review — in particular the two bracketed notes (hosting location, a named contact) before the pilot.
- Never commit `.env` to GitHub. `.gitignore` already leaves it out.

## Status and next steps

- Server: complete for the proposal's scope (web, SMS, USSD and voice reports, lifecycle, receipts, situation reports, health page, audit log, Google sign-in). All 125 tests pass.
- Web app: all three roles work end to end against the API, with the latest prototype's design: new logo, photo hero, How it works, What it does, FAQ, 4-column footer, Help / Privacy / Terms pages, sign-in over the photo, white sidebar dashboards, flood map with rivers, receipts with QR code and PDF download, and a public page where anyone can check a receipt code.
- "Continue with Google" is fully wired up end to end (real Google Identity Services button, server-side token verification, account linking and a signup hand-off for a Google account with no matching phone number yet). It only needs an operator to create a Google OAuth client ID — see "Before going live" above.
- County and payam names and coordinates come from OCHA's South Sudan administrative boundaries (COD-AB dataset `cod-ab-ssd` on data.humdata.org), not from guesses; see the comment at the top of `server/db/seedData.js`. A few places people know by common town or boma names (Lankien, Yuai, Khorfulus, New Fangak) sit inside a differently named official payam — still confirm the exact boundary with each county before go-live.
- Privacy and Terms are a thorough draft matched to this app's real behaviour, marked as a draft on the page itself. They still need review by a lawyer and by county and state partners before the pilot, and two bracketed details (hosting location, a named contact) filled in.
- Arabic covers the home page and menus; other screens fall back to English until translated. Dinka and Nuer are not enabled: the app is honest about this in the language menu rather than shipping machine-translated safety text, since getting flood instructions wrong in translation could put people at risk. They need translation by native speakers from the affected communities, not an automated pass.
- The map uses OpenStreetMap tiles, so it needs an internet connection.
