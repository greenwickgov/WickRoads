/* Create the WickRoads schema in Turso and seed the sample records.
   Run:  node server/seed.js            (creates tables, adds seed data only if the database is empty)
         node server/seed.js --force    (also re-seeds the sample records) */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { loadEnv } = require("./env");
loadEnv();
const db = require("./turso");

const TODAY = () => new Date().toISOString().slice(0, 10);

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, s, 32).toString("hex");
  return s + ":" + hash;
}

const SEED = {
  vehicles: [
    ["GWX 482", "GWX482", "Wick Motors", "Alder", "Sedan", 2022, "Fern Green", "Private car", "current", "2027-04-30", "Alex Greenwick", "WMW482G22GW00193", "ENG-482-22", 41250],
    ["GWT 017", "GWT017", "Kestrel", "Scout", "Motorcycle", 2021, "Midnight Blue", "Motorcycle", "current", "2026-12-31", "Alex Greenwick", "WK017S21GW00418", "ENG-017-21", 18400],
    ["GWC 754", "GWC754", "Wick Motors", "Alder", "Wagon", 2024, "Silver", "Private car", "current", "2027-02-28", "Alex Greenwick", "WMW754G24GW01127", "ENG-754-24", 9200],
    ["GWV 903", "GWV903", "Larkin", "Haul", "Utility", 2018, "White", "Commercial utility", "expired", "2026-09-30", "Sam Hartley", "WKL903H18GW00772", "ENG-903-18", 118600],
    ["GWN 226", "GWN226", "Orchard", "Meadow", "Hatch", 2020, "Red", "Private car", "cancelled", "2025-06-30", "Priya Nair", "WKO226M20GW00351", "ENG-226-20", 68300]
  ],
  licences: [
    ["GW-582-914", "CW 4821", "Alex Greenwick", "current", "2029-08-14", JSON.stringify(["Car (C)", "Motorcycle (R)"]), 3, "2012"],
    ["GW-117-306", "CW 7790", "Sam Hartley", "current", "2027-01-22", JSON.stringify(["Car (C)", "Light rigid (LR)"]), 0, "2016"],
    ["GW-903-558", "CW 1042", "Priya Nair", "expired", "2026-10-05", JSON.stringify(["Car (C)"]), 0, "2019"]
  ],
  fines: [
    ["GW-84210", "GWX 482", "GWX482", "S-104", "Exceeded the speed limit by 10 km/h or less", "2026-11-18", "08:42", "Elderview Parkway near Civic Square, Elderview", 385, "2027-01-10", 1, "Const. R. Vale", "unpaid"],
    ["GW-77165", "GWT 017", "GWT017", "H-022", "Failed to wear an approved motorcycle helmet", "2026-10-02", "17:15", "Kingsport Road, Northbridge", 320, "2026-11-15", 3, "Const. M. Orton", "unpaid"],
    ["GW-69004", "GWV 903", "GWV903", "U-010", "Driving an unregistered vehicle", "2026-09-21", "11:03", "Northern Ranges Highway near Northbridge", 925, "2027-01-25", 0, "Const. T. Quill", "unpaid"],
    ["GW-51232", "GWX 482", "GWX482", "M-004", "Used a mobile phone while driving", "2026-06-14", "14:20", "Oakridge Road, Clearwater", 560, "2026-07-28", 4, "Const. R. Vale", "paid"]
  ]
};

async function ensureSchema() {
  const sql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  const statements = sql.split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(Boolean);
  await db.batch(statements);
  console.log("Schema ready (" + statements.length + " statements).");
}

async function seed() {
  const count = await db.one("SELECT COUNT(*) AS n FROM users");
  if (count && count.n > 0) {
    console.log("Seed skipped: users table already has " + count.n + " row(s).");
    return;
  }
  const now = TODAY();
  const salt = crypto.randomBytes(16).toString("hex");
  await db.run(
    "INSERT INTO users (first_name, last_name, username, email, password_hash, phone, dob, address, licence_no, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    ["Alex", "Greenwick", "demo", "demo@wickroads.gw", hashPassword("greenwick", salt), "06 4821 0117", "1994-05-14", "14 Civic Rise, Elderview, Eldermoor", "GW-582-914", now]
  );
  const demo = await db.one("SELECT id FROM users WHERE username = ?", ["demo"]);

  for (const v of SEED.vehicles) {
    const ownerId = v[10] === "Alex Greenwick" ? demo.id : null;
    await db.run(
      "INSERT INTO vehicles (rego, rego_key, make, model, variant, year, colour, type, status, expiry, owner_name, owner_user_id, vin, engine_no, odometer, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], ownerId, v[11], v[12], v[13], now]
    );
  }
  for (const l of SEED.licences) {
    await db.run(
      "INSERT INTO licences (licence_no, card_no, name, status, expiry, classes, demerit, licensed_since) VALUES (?,?,?,?,?,?,?,?)", l
    );
  }
  for (const f of SEED.fines) {
    await db.run(
      "INSERT INTO fines (id, rego, rego_key, code, offence, date, time, location, amount, due, demerit, officer, status, paid_date, paid_amount, receipt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      f.concat(f[12] === "paid" ? ["2026-07-02", 560, "WR-2026-100232"] : [null, null, null])
    );
  }
  await db.run(
    "INSERT INTO payments (receipt, user_id, date, description, amount, method, status, ref_type, ref_id) VALUES (?,?,?,?,?,?,?,?,?)",
    ["WR-2026-100232", demo.id, "2026-07-02", "Fine GW-51232 — Used a mobile phone while driving", 560, "Visa •••• 4242", "Paid", "fine", "GW-51232"]
  );
  console.log("Seeded demo user (demo / greenwick), 5 vehicles, 3 licences, 4 fines.");
}

/* Create the staff (admin) account from ADMIN_EMAIL and ADMIN_PASSWORD in .env, if it does not exist yet. */
async function ensureAdmin() {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || "");
  if (!email || !password) {
    console.log("Staff account skipped: set ADMIN_EMAIL and ADMIN_PASSWORD in .env, then run this script again.");
    return;
  }
  const hit = await db.one("SELECT id FROM admins WHERE lower(email) = ?", [email]);
  if (hit) {
    console.log("Staff account already exists (" + email + ").");
    return;
  }
  await db.run("INSERT INTO admins (email, password_hash, created_at) VALUES (?,?,?)", [email, hashPassword(password), TODAY()]);
  console.log("Created staff account: " + email);
}

async function main() {
  const force = process.argv.includes("--force");
  if (force) {
    await db.batch([
      "DROP TABLE IF EXISTS users", "DROP TABLE IF EXISTS sessions", "DROP TABLE IF EXISTS vehicles",
      "DROP TABLE IF EXISTS licences", "DROP TABLE IF EXISTS fines", "DROP TABLE IF EXISTS payments",
      "DROP TABLE IF EXISTS applications", "DROP TABLE IF EXISTS messages", "DROP TABLE IF EXISTS notifications",
      "DROP TABLE IF EXISTS admins", "DROP TABLE IF EXISTS admin_sessions"
    ]);
    console.log("Dropped existing tables.");
  }
  await ensureSchema();
  await seed();
  await ensureAdmin();
}

main().catch(err => { console.error("Seed failed:", err.message); process.exit(1); });
