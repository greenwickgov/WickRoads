# WickRoads — Greenwick road agency online portal

The official online portal of **WickRoads**, the roads and transport agency of the
**Commonwealth of Greenwick**. Every registration task is a full online form: register a new
vehicle, renew, transfer, cancel, check status, manage a licence, pay a fine, set up a payment
plan or nominate another driver.

## About Greenwick (facts used in this portal)

Greenwick is a micronation, not part of Australia. Facts follow the Commonwealth of Greenwick
government portal (<https://greenwickgov.github.io/greenwick-parliament/>) and the Greenwick Wiki:

- Official name: **Commonwealth of Greenwick** (founded 2023 as Veridonia, renamed Greenwick in 2024).
- Territory: described as an island Commonwealth off the coast of Belize.
- Capital: **Elderview** (State of Eldermoor, Central Highlands region).
- States: **Eldermoor** (Central Highlands), **Westmarch** (Western Frontier), **Northwell** (Northern Ranges).
- Provinces: Riverbend, Silverplain, Westerland Coast (Westmarch); Greystone, Moortown, Fernshire
  (Eldermoor); **Northbridge**, Greenpine, Coldwater (Northwell).
- Principal centres used in the portal: **Elderview**, **Clearwater**, **Northbridge**, Oakridge,
  Kingsport, Greystone, Winton Bay and Briarwood.
- Currency: the Greenwick Dollar, symbol **G$** (ISO code GUD), issued by the Central Bank of Greenwick.
- Head of State: His Majesty King Ashton I. Head of Government: Prime Minister Hon Sean Mannix MP.
- Transport: the National Rail Line links all three states; Elderview Civic Airport serves the capital.

Place names in road alerts, service centres and form examples use these real Greenwick places
(Clearwater, Northbridge, Elderview, Oakridge, Kingsport). Fees and fine amounts are portal
settings, not published government figures.

The register starts empty: there are no sample or demo accounts, vehicles, licences or fines.
Users create their own accounts on the Create account page, and staff issue fines from the
staff page (`admin.html`).

The site is plain HTML, CSS and JavaScript served by a small zero-dependency Node server
(`server.js`). All records live in a **Turso (libSQL)** database, reached through its HTTP API.
There are no npm dependencies to install and no build step.

## Pages

| Page | What it does |
| --- | --- |
| `index.html` | Home page with hero tabs, task cards, service sections, road alerts and promos |
| `registrations.html` | Check status, renew (3, 6 or 12 months), **new registration form**, **transfer form**, **cancel form** with refund, fees |
| `licences.html` | Check a licence, renew (5 or 10 years), replace a card, learner and conversion info |
| `fines.html` | Search fines by fine number or rego, pay, set up a payment plan, nominate a driver |
| `online-services.html` | Index of every online service |
| `help.html` | Contact form (saved to the database), service centres, FAQs, privacy and terms |
| `login.html` | Sign in to My WickRoads (username or email) |
| `register.html` | Create a My WickRoads account |
| `dashboard.html` | Account dashboard: overview, vehicles, licence, fines, payments, profile |
| `admin.html` | **Staff page**: sign in with a staff account and issue infringement notices (fines) |

## How it works

```
Browser (HTML/CSS/JS)  ──/api/*──>  server.js (Node)  ──/v2/pipeline──>  Turso (libSQL)
```

- `server.js` serves the static site and the JSON API under `/api/*`. Static serving is limited
  to the root `*.html` pages and the `css/`, `js/` and `assets/` folders — secrets and server
  files are never served.
- `server/turso.js` is a small hand-written client for the Turso HTTP pipeline API.
- `server/schema.sql` defines the tables: `users`, `sessions`, `vehicles`, `licences`, `fines`,
  `payments`, `applications`, `messages`, `notifications`.
- `server/seed.js` creates the schema and the staff account. It adds no users or records.
- Accounts use scrypt password hashes and cookie sessions (`wr_session`, HttpOnly, SameSite=Lax).
- The frontend calls the API with `js/store.js`; `js/app.js` holds the page logic and the full
  application forms; `js/account.js` holds sign in, registration and the dashboard.

### API overview

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Server and database status |
| `POST /api/auth/register`, `/login`, `/logout` | Accounts and sessions |
| `GET /api/me`, `PATCH /api/me`, `POST /api/me/vehicles` | Account profile and linked vehicles |
| `GET /api/registrations/:rego` | Public registration lookup |
| `POST /api/registrations/new` | Submit a new registration (full application + fee) |
| `POST /api/registrations/renew` | Renew a registration (3, 6 or 12 months) |
| `POST /api/registrations/transfer` | Transfer a registration to a new owner |
| `POST /api/registrations/cancel` | Cancel a registration and claim a refund |
| `GET /api/licences/:no`, `POST /api/licences/renew`, `/replace` | Licence lookup, renew, replace |
| `GET /api/fines?q=`, `POST /api/fines/:id/pay`, `/plan`, `/nominate` | Fines: search, pay, payment plan, nominate |
| `POST /api/contact` | Contact message (saved to `messages`) |
| `POST /api/admin/login`, `/logout`, `GET /api/admin/me` | Staff session (separate cookie `wr_admin`) |
| `GET /api/admin/fines`, `POST /api/admin/fines` | Staff: list recent fines and issue a new fine |

## Run it locally

Requirements: Node.js 18 or newer (no `npm install` needed) and a Turso database.

1. Copy `.env.example` to `.env` and fill in your database details:
   - `TURSO_DATABASE_URL` — the database URL, e.g. `libsql://<db>-<org>.aws-ap-southeast-2.turso.io`
   - `TURSO_AUTH_TOKEN` — a read & write token from the Turso dashboard
   - `PORT` — the local port (default `8127`)
2. Create the tables and the staff account: `npm run init-db` (`node server/seed.js`)
3. Start the server: `npm start` (`node server.js`)
4. Open <http://127.0.0.1:8127/>

Other scripts: `npm run reset-db` drops every table (all accounts, vehicles, licences, fines and
payments) and creates the empty schema and staff account again.

### Staff account (issue fines)

The staff page at <http://127.0.0.1:8127/admin.html> issues infringement notices. To create the staff
account, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` and run `npm run init-db`. The password is
stored only as a scrypt hash in the `admins` table; `.env` is gitignored and not in the zip.

On the staff page, enter a registration number that exists in the register, the offence, the amount
and the due date. The server issues the next free `GW-#####` fine number. If the vehicle's owner has
a linked My WickRoads account, the new notice and a notification appear in their dashboard at once.
Anyone can then find the fine on the Fines page by its fine number or registration.

`seed.js` never adds users or records. It creates missing tables and the staff account only,
so it is safe to run on an existing database. Use `--force` only when you want to wipe all records.

The card step accepts a test card such as `4242 4242 4242 4242` (any name, any future
expiry, any 3-digit security code). Card details are not sent to or stored on the server.
The receipt is saved to the database and to the account's notifications.

## Publish

The portal needs a host that runs Node.js for the API; GitHub Pages alone serves static files
only, so `/api/*` will not work there.

**GitHub** (source code):

```
git init
git add .
git commit -m "WickRoads Greenwick portal"
gh repo create wickroads --public --source=. --push
```

`.gitignore` excludes `.env` (your Turso token), `node_modules/` and log files. Never commit
your token.

### Hosting (important: not GitHub Pages)

GitHub Pages only sends files. It cannot run `server.js`. On GitHub Pages every form and sign-in
(`POST /api/...`) answers with HTTP 405 and the page shows "Something went wrong (405)".

Use a Node host for the whole portal (pages plus API). The repository must have **the contents of
this folder at the repo root** (`index.html`, `js/`, `css/`, `assets/`, `server.js`, `server/`,
`package.json`, `render.yaml`). Delete old loose copies of `app.js`, `store.js`, `server.js`
and similar files at the repo root if they are there.

**Render (free plan), with the included `render.yaml`:**

1. Push the repository to GitHub.
2. In Render: **New → Blueprint**, pick the repository. Render reads `render.yaml`.
3. Enter the values for `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ADMIN_EMAIL` and
   `ADMIN_PASSWORD` when Render asks. `HOST=0.0.0.0` is already set in `render.yaml`.
4. Deploy. The build runs `npm run init-db`, which creates missing tables and the staff account
   but adds no users or records. The portal is then at `https://<service>.onrender.com`.

The free plan sleeps after 15 minutes without visitors, so the first load can take about a minute.
For other Node hosts: build command `npm run init-db` (or run it once yourself), start command
`npm start`, and `HOST=0.0.0.0` if the host requires an outside-facing address.
`PORT` is set by the host; the server reads it from the environment. The server listens on
`127.0.0.1` by default locally.

To rotate access, create a new token in the Turso dashboard and update `TURSO_AUTH_TOKEN`, or
use "Invalidate All Tokens" on the database page.

## Structure

```
index.html, registrations.html, licences.html, fines.html, online-services.html,
help.html, login.html, register.html, dashboard.html
css/styles.css           all styling (palette from the WickRoads logo)
js/data.js               fee tables and road alerts (public, display only)
js/store.js              API client (fetch wrapper + helpers)
js/site.js               shared header, footer, search, toast, checkout modal, icons
js/app.js                page logic: registrations (check, renew, new, transfer, cancel),
                         licences, fines, help
js/account.js            sign in, create account, dashboard
js/admin.js              staff sign in and issue-fine page (admin.html)
assets/                  transparent logo set and favicons
server.js                Node server: static site + JSON API
server/turso.js          minimal Turso (libSQL HTTP pipeline) client
server/env.js            .env loader
server/schema.sql        database schema
server/seed.js           schema + staff account (no sample data)
package.json             scripts (start, init-db, reset-db)
render.yaml              Render blueprint (free Node web service)
.env.example             environment variable template
```

## Logos

The supplied WickRoads artwork was trimmed and its white background removed, so every file has
a transparent background: `assets/logo-horizontal.png` (header), `assets/logo-horizontal-white.png`
(dark footer), `assets/logo-stacked.png` (social card), `assets/w-mark.png` (mark),
`assets/w-mark-256.png`, `assets/w-mark-512.png`, `assets/favicon.png` and `assets/favicon-32.png`.
