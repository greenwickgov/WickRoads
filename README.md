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

The site is plain HTML, CSS and JavaScript. All records live in a **Turso (libSQL)** database,
reached through its HTTP API. The pages talk to the database directly through `js/cloud.js`, so
the portal works on any web host that serves files (such as GitHub Pages). `server.js` is a
small optional zero-dependency Node server that serves the same files and API on your computer.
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
Browser (pages + js/cloud.js)  ──/v2/pipeline──>  Turso (libSQL)
Optional: node server.js  ──>  same files + the same API locally
```

- `js/cloud.js` is the browser database layer. It catches the page's `/api/*` requests and runs
the same rules as `server.js` against Turso. It holds the database address and key.
- `server.js` (optional, local) serves the static site and the JSON API under `/api/*`. Static
  serving is limited to the root `*.html` pages and the `css/`, `js/` and `assets/` folders —
  secrets and server files are never served.
- `server/turso.js` is a small hand-written client for the Turso HTTP pipeline API.
- `server/schema.sql` defines the tables: `users`, `sessions`, `vehicles`, `licences`, `fines`,
  `payments`, `applications`, `messages`, `notifications`.
- `server/seed.js` creates the schema and the staff account. It adds no users or records.
- Accounts and staff use PBKDF2 password hashes. Session tokens are kept in `localStorage`
  (`wr_session` and `wr_admin`); the optional Node server uses cookies instead.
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

### Hosting (static hosting such as GitHub Pages works)

The portal runs with no Node server. `js/cloud.js` is loaded on every page. It takes the
`/api/...` calls from the page code and sends them straight to the Turso database over HTTPS.
That works on GitHub Pages and on any web host that serves files.

**Security note.** The Turso database address and access key are written in `js/cloud.js`.
Anyone who opens that file can see them and can read, change or delete all portal data.
This is the trade-off for having no server. The staff sign-in and account passwords are
checked in the browser, so they keep honest users apart but they are not real security.
Keep a backup of the database in Turso (database page → **Backups** or `turso db dump`).

To rotate the key, create a new token in the Turso dashboard and replace the `token:` line at
the top of `js/cloud.js` (or run `node server/seed.js --force` locally to reset the tables and
the staff account after changing `.env`).

**Upload to GitHub Pages:** put the contents of this folder at the repo root (`index.html`,
`js/`, `css/`, `assets/`, ...). Delete old loose copies of `app.js`, `store.js`, `server.js`
and similar files at the repo root if they are there.

**Optional: Node hosting.** To keep the key off the public pages, host the same folder on a
Node host (for example Render, free plan). The included `render.yaml` is a Blueprint: push the
repo, then in Render choose **New → Blueprint**, pick the repo, and enter `TURSO_DATABASE_URL`,
`TURSO_AUTH_TOKEN`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The build runs `npm run init-db`.
`server.js` still reads `HOST` (default `127.0.0.1`) and `PORT` (default `8127`).
Note: the pages always use `js/cloud.js`, so with the current setup the database key is still
in the page files; Node hosting only adds the `server.js` API for other tools.

## Structure

```
index.html, registrations.html, licences.html, fines.html, online-services.html,
help.html, login.html, register.html, dashboard.html, admin.html   web pages
css/styles.css           all styling (palette from the WickRoads logo)
js/data.js               fee tables and road alerts (public, display only)
js/cloud.js              browser database layer: /api/* handled in the page (Turso key inside)
js/store.js              API client (fetch wrapper + helpers)
js/site.js               shared header, footer, search, toast, checkout modal, icons
js/app.js                page logic: registrations (check, renew, new, transfer, cancel),
                         licences, fines, help
js/account.js            sign in, create account, dashboard
js/admin.js              staff sign in and issue-fine page (admin.html)
assets/                  transparent logo set and favicons
server.js                optional Node server: static site + JSON API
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
a transparent background: `logo-horizontal.png` (header), `logo-horizontal-white.png`
(dark footer), `logo-stacked.png` (social card), `w-mark.png` (mark),
`w-mark-256.png`, `w-mark-512.png`, `favicon.png` and `favicon-32.png`.
